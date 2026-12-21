const ApiError = require("./apiError");

const KYC = {
  NOT_REQUIRED: "NOT_REQUIRED",
  PENDING: "PENDING",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
};

const isTradesman = (user) => user?.role === "TRADESMAN";

const normalizeKycStatus = (user) => {
  const status = String(user?.kycStatus || "").toUpperCase();
  if (Object.values(KYC).includes(status)) return status;
  return isTradesman(user) ? KYC.APPROVED : KYC.NOT_REQUIRED;
};

const isKycApproved = (user) => {
  if (!isTradesman(user)) return true;
  const status = normalizeKycStatus(user);
  return status === KYC.APPROVED || status === KYC.NOT_REQUIRED;
};

const assertKycApproved = (user) => {
  if (isKycApproved(user)) return;
  const status = normalizeKycStatus(user);
  if (status === KYC.REJECTED) {
    throw new ApiError(
      403,
      "Identity verification was not approved. Complete verification again before continuing."
    );
  }
  throw new ApiError(
    403,
    "Complete identity verification before buying jobs or sending quotes."
  );
};

const attachKycFields = async (prisma, user) => {
  if (!user?.id) return user;
  if (user.kycStatus != null) return user;

  try {
    const rows = await prisma.$queryRaw`
      SELECT "kycStatus", "sumsubApplicantId", "kycReviewedAt"
      FROM users
      WHERE id = ${user.id}
      LIMIT 1
    `;
    const extra = rows?.[0] || {};
    return {
      ...user,
      kycStatus: extra.kycStatus || (isTradesman(user) ? KYC.APPROVED : KYC.NOT_REQUIRED),
      sumsubApplicantId: extra.sumsubApplicantId ?? null,
      kycReviewedAt: extra.kycReviewedAt ?? null,
    };
  } catch {
    return {
      ...user,
      kycStatus: isTradesman(user) ? KYC.APPROVED : KYC.NOT_REQUIRED,
      sumsubApplicantId: user.sumsubApplicantId ?? null,
      kycReviewedAt: user.kycReviewedAt ?? null,
    };
  }
};

const setUserKyc = async (prisma, userId, data) => {
  try {
    return await prisma.user.update({
      where: { id: userId },
      data,
      include: { tradesmanProfile: true },
    });
  } catch {
    const kycStatus = data.kycStatus ?? null;
    const applicantId = data.sumsubApplicantId ?? null;
    const reviewedAt = data.kycReviewedAt ?? null;
    await prisma.$executeRaw`
      UPDATE users
      SET "kycStatus" = CAST(${kycStatus} AS "KycStatus"),
          "sumsubApplicantId" = COALESCE(${applicantId}, "sumsubApplicantId"),
          "kycReviewedAt" = COALESCE(${reviewedAt}, "kycReviewedAt")
      WHERE id = ${userId}
    `;
    if (data.kycStatus === KYC.APPROVED) {
      await prisma.tradesmanProfile.updateMany({
        where: { userId },
        data: { isVerified: true },
      });
    }
    return prisma.user.findUnique({
      where: { id: userId },
      include: { tradesmanProfile: true },
    });
  }
};

module.exports = {
  KYC,
  isTradesman,
  normalizeKycStatus,
  isKycApproved,
  assertKycApproved,
  attachKycFields,
  setUserKyc,
};
