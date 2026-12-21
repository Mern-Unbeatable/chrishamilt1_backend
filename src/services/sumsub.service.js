const crypto = require("crypto");
const prisma = require("../config/prisma");
const env = require("../config/env");
const ApiError = require("../utils/apiError");
const { KYC, normalizeKycStatus, setUserKyc, attachKycFields } = require("../utils/kyc");

const TOKEN_TTL_SECS = 1200;

const requireConfig = () => {
  if (!env.sumsubAppToken || !env.sumsubSecretKey) {
    throw new ApiError(503, "Identity verification is not configured");
  }
};

const signedRequest = async (method, path, body) => {
  requireConfig();

  const payload = body === undefined || body === null ? "" : JSON.stringify(body);
  const ts = Math.floor(Date.now() / 1000).toString();
  const signature = crypto
    .createHmac("sha256", env.sumsubSecretKey)
    .update(ts + method.toUpperCase() + path + payload)
    .digest("hex");

  const response = await fetch(`${env.sumsubBaseUrl}${path}`, {
    method,
    headers: {
      Accept: "application/json",
      ...(payload ? { "Content-Type": "application/json" } : {}),
      "X-App-Token": env.sumsubAppToken,
      "X-App-Access-Ts": ts,
      "X-App-Access-Sig": signature,
    },
    body: payload || undefined,
  });

  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }

  if (!response.ok) {
    const message =
      data?.description ||
      data?.errorName ||
      data?.message ||
      `Sumsub request failed (${response.status})`;
    throw new ApiError(response.status === 401 ? 502 : 502, message);
  }

  return data;
};

const createApplicant = async (user) => {
  const levelName = encodeURIComponent(env.sumsubLevelName);
  const body = {
    externalUserId: user.id,
    email: user.email,
    phone: user.phoneNumber || undefined,
    fixedInfo: {
      firstName: user.firstName || user.fullName?.split(" ")[0] || undefined,
      lastName: user.lastName || undefined,
    },
  };

  return signedRequest("POST", `/resources/applicants?levelName=${levelName}`, body);
};

const requestAccessToken = async (user) => {
  const payload = {
    userId: user.id,
    levelName: env.sumsubLevelName,
    ttlInSecs: TOKEN_TTL_SECS,
  };

  try {
    return await signedRequest("POST", "/resources/accessTokens/sdk", payload);
  } catch {
    const query = new URLSearchParams({
      userId: user.id,
      levelName: env.sumsubLevelName,
      ttlInSecs: String(TOKEN_TTL_SECS),
    });
    return signedRequest("POST", `/resources/accessTokens?${query.toString()}`);
  }
};

const getAccessToken = async (user) => {
  if (user.role !== "TRADESMAN") {
    throw new ApiError(403, "Only tradesmen need identity verification");
  }

  requireConfig();

  let current = await attachKycFields(prisma, user);

  if (!current.sumsubApplicantId) {
    try {
      const applicant = await createApplicant(current);
      const applicantId = applicant?.id || applicant?.applicantId || null;
      if (applicantId) {
        current = await setUserKyc(prisma, current.id, {
          sumsubApplicantId: applicantId,
          kycStatus:
            normalizeKycStatus(current) === KYC.APPROVED ? KYC.APPROVED : KYC.PENDING,
        });
      }
    } catch {
      // Access token can still create the applicant on first SDK launch.
    }
  }

  if (normalizeKycStatus(current) === KYC.REJECTED) {
    current = await setUserKyc(prisma, current.id, { kycStatus: KYC.PENDING });
  } else if (normalizeKycStatus(current) === KYC.NOT_REQUIRED) {
    current = await setUserKyc(prisma, current.id, { kycStatus: KYC.PENDING });
  }

  const tokenPayload = await requestAccessToken(current);
  const token = tokenPayload?.token || tokenPayload?.accessToken;
  if (!token) {
    throw new ApiError(502, "Could not start identity verification");
  }

  return {
    token,
    userId: current.id,
    kycStatus: normalizeKycStatus(current),
    levelName: env.sumsubLevelName,
  };
};

const fetchApplicant = async ({ applicantId, externalUserId }) => {
  if (applicantId) {
    try {
      return await signedRequest("GET", `/resources/applicants/${applicantId}/one`);
    } catch {
      // Fall through to external user lookup.
    }
  }
  if (externalUserId) {
    return signedRequest(
      "GET",
      `/resources/applicants/-;externalUserId=${encodeURIComponent(externalUserId)}/one`
    );
  }
  return null;
};

const mapApplicantToStatus = (applicant) => {
  if (!applicant) return null;
  const answer = String(
    applicant.review?.reviewResult?.reviewAnswer ||
      applicant.reviewResult?.reviewAnswer ||
      ""
  ).toUpperCase();
  if (answer === "GREEN") return KYC.APPROVED;
  if (answer === "RED") return KYC.REJECTED;
  return null;
};

const applyKycStatus = async (user, nextStatus, applicantId) => {
  if (!user || user.role !== "TRADESMAN" || !nextStatus) return user;

  await setUserKyc(prisma, user.id, {
    kycStatus: nextStatus,
    sumsubApplicantId: applicantId || user.sumsubApplicantId || undefined,
    kycReviewedAt: nextStatus === KYC.PENDING ? undefined : new Date(),
  });

  if (nextStatus === KYC.APPROVED || nextStatus === KYC.REJECTED) {
    await prisma.tradesmanProfile.updateMany({
      where: { userId: user.id },
      data: { isVerified: nextStatus === KYC.APPROVED },
    });
  }

  return attachKycFields(
    prisma,
    await prisma.user.findUnique({
      where: { id: user.id },
      include: { tradesmanProfile: true },
    })
  );
};

const syncKycFromSumsub = async (user) => {
  const current = await attachKycFields(prisma, user);
  if (!current || current.role !== "TRADESMAN") return current;
  if (normalizeKycStatus(current) === KYC.APPROVED) return current;

  try {
    const applicant = await fetchApplicant({
      applicantId: current.sumsubApplicantId,
      externalUserId: current.id,
    });
    const nextStatus = mapApplicantToStatus(applicant);
    const applicantId = applicant?.id || applicant?.applicantId || current.sumsubApplicantId;
    if (!nextStatus) return current;
    return applyKycStatus(current, nextStatus, applicantId);
  } catch {
    return current;
  }
};

const getStatus = async (user) => {
  const current = await syncKycFromSumsub(user);
  return {
    kycStatus: normalizeKycStatus(current),
    applicantId: current.sumsubApplicantId || null,
    reviewedAt: current.kycReviewedAt || null,
    isVerified: Boolean(current.tradesmanProfile?.isVerified),
  };
};

const digestEquals = (headerDigest, expectedHex) => {
  const a = Buffer.from(String(headerDigest).toLowerCase());
  const b = Buffer.from(String(expectedHex).toLowerCase());
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
};

const digestMatches = (rawBody, headerDigest, algorithm) => {
  if (!headerDigest || !rawBody) return false;

  const secrets = [env.sumsubWebhookSecret, env.sumsubSecretKey].filter(Boolean);
  if (!secrets.length) return false;

  const algo = String(algorithm || "").toUpperCase();
  const hashes = algo.includes("SHA512")
    ? ["sha512"]
    : algo.includes("SHA1")
      ? ["sha1"]
      : algo.includes("SHA256")
        ? ["sha256"]
        : ["sha256", "sha1", "sha512"];

  return secrets.some((secret) =>
    hashes.some((hash) => {
      const expected = crypto.createHmac(hash, secret).update(rawBody).digest("hex");
      return digestEquals(headerDigest, expected);
    })
  );
};

const mapReviewToStatus = (payload) => {
  const type = String(payload?.type || "");
  const answer = String(
    payload?.reviewResult?.reviewAnswer || payload?.reviewAnswer || ""
  ).toUpperCase();

  if (answer === "GREEN") return KYC.APPROVED;
  if (answer === "RED") return KYC.REJECTED;
  if (type === "applicantPending" || type === "applicantOnHold") return KYC.PENDING;
  if (type === "applicantCreated") return KYC.PENDING;
  return null;
};

const findTradesmanForWebhook = async (externalUserId, applicantId) => {
  if (externalUserId) {
    const user = await prisma.user.findUnique({
      where: { id: externalUserId },
      include: { tradesmanProfile: true },
    });
    if (user) return user;
  }
  if (!applicantId) return null;
  try {
    return await prisma.user.findFirst({
      where: { sumsubApplicantId: applicantId },
      include: { tradesmanProfile: true },
    });
  } catch {
    const rows = await prisma.$queryRaw`
      SELECT id FROM users WHERE "sumsubApplicantId" = ${applicantId} LIMIT 1
    `;
    if (!rows?.[0]?.id) return null;
    return prisma.user.findUnique({
      where: { id: rows[0].id },
      include: { tradesmanProfile: true },
    });
  }
};

const handleWebhook = async (payload, headers, rawBody) => {
  requireConfig();

  const digest = headers["x-payload-digest"] || headers["X-Payload-Digest"];
  const algorithm = headers["x-payload-digest-alg"] || headers["X-Payload-Digest-Alg"];
  const signed = digestMatches(rawBody, digest, algorithm);

  const applicantId = payload?.applicantId || payload?.applicant?.id || null;
  const externalUserId = payload?.externalUserId || payload?.applicant?.externalUserId || null;

  let nextStatus = signed ? mapReviewToStatus(payload) : null;

  if (!nextStatus) {
    try {
      const applicant = await fetchApplicant({ applicantId, externalUserId });
      nextStatus = mapApplicantToStatus(applicant) || mapReviewToStatus(payload);
    } catch {
      nextStatus = signed ? mapReviewToStatus(payload) : null;
    }
  }

  if (!nextStatus) {
    return { ignored: true };
  }

  const user = await findTradesmanForWebhook(externalUserId, applicantId);
  if (!user || user.role !== "TRADESMAN") {
    return { ignored: true };
  }

  await applyKycStatus(user, nextStatus, applicantId);
  return { userId: user.id, kycStatus: nextStatus };
};

module.exports = {
  getAccessToken,
  getStatus,
  handleWebhook,
  syncKycFromSumsub,
};
