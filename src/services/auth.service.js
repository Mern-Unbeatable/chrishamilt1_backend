const crypto = require("crypto");
const prisma = require("../config/prisma");
const ApiError = require("../utils/apiError");
const { hashPassword, comparePassword } = require("../utils/password");
const { signToken } = require("../utils/jwt");
const { splitFullName, sanitizeUser } = require("../utils/user");
const {
  normalizeAddressFields,
  composeAddress,
  attachAddressParts,
} = require("../utils/address");
const { sendPasswordResetOtp } = require("./mail.service");
const { listForTradesman } = require("./badge.service");
const { listByTradesman } = require("./portfolio.service");
const { KYC, attachKycFields, setUserKyc, normalizeKycStatus } = require("../utils/kyc");
const { syncKycFromSumsub } = require("./sumsub.service");

const RESET_OTP_MINUTES = 10;

const hashOtp = (otp) => crypto.createHash("sha256").update(String(otp)).digest("hex");

const verifiedResetKey = (userId) => hashOtp(`verified:${userId}`);

const createOtp = () => String(crypto.randomInt(10000, 100000));

const register = async (payload) => {
  const { fullName, email, phoneNumber, password, role = "USER" } = payload;
  const addressFields = normalizeAddressFields(payload);

  if (!addressFields.address) {
    throw new ApiError(400, "Address is required");
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new ApiError(409, "An account with this email already exists");
  }

  const { firstName, lastName } = splitFullName(fullName);
  const hashed = await hashPassword(password);
  const location =
    composeAddress(addressFields) || addressFields.address;

  const baseData = {
    fullName,
    firstName,
    lastName,
    email,
    phoneNumber,
    city: addressFields.city,
    region: addressFields.region,
    zipCode: addressFields.zipCode,
    address: addressFields.address,
    password: hashed,
    role,
    tokenBalance: 0,
    ...(role === "TRADESMAN"
      ? {
          tradesmanProfile: {
            create: {
              businessName: fullName,
              location,
            },
          },
        }
      : {}),
  };

  let user;
  try {
    user = await prisma.user.create({
      data: {
        ...baseData,
        houseNumber: addressFields.houseNumber,
        streetName: addressFields.streetName,
      },
      include: { tradesmanProfile: true },
    });
  } catch {
    user = await prisma.user.create({
      data: baseData,
      include: { tradesmanProfile: true },
    });
    await prisma.$executeRaw`
      UPDATE users
      SET "houseNumber" = ${addressFields.houseNumber},
          "streetName" = ${addressFields.streetName}
      WHERE id = ${user.id}
    `;
  }

  user = await attachAddressParts(prisma, user);

  if (role === "TRADESMAN") {
    user = await setUserKyc(prisma, user.id, { kycStatus: KYC.PENDING });
    user = await attachAddressParts(prisma, user);
  }

  user = await attachKycFields(prisma, user);

  const token = signToken({ id: user.id, role: user.role });
  return { user: sanitizeUser(user), token };
};

// login user by email and password
const login = async ({ email, password, rememberMe = false }) => {
  const user = await prisma.user.findUnique({
    where: { email },
    include: { tradesmanProfile: true },
  });

  if (!user) {
    throw new ApiError(401, "Invalid email or password");
  }

  const matches = await comparePassword(password, user.password);
  if (!matches) {
    throw new ApiError(401, "Invalid email or password");
  }

  if (user.status === "SUSPENDED") {
    throw new ApiError(403, "Account is suspended");
  }

  const token = signToken({ id: user.id, role: user.role }, { rememberMe });
  const withAddress = await attachAddressParts(prisma, user);
  const withKyc = await attachKycFields(prisma, withAddress);
  return { user: sanitizeUser(withKyc), token };
};

const forgotPassword = async ({ email }) => {
  const user = await prisma.user.findUnique({ where: { email } });
  const message = "If that email is registered, a reset code has been sent";

  if (!user || user.status === "SUSPENDED") {
    return { message };
  }

  const otp = createOtp();
  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordResetToken: hashOtp(otp),
      passwordResetExpires: new Date(Date.now() + RESET_OTP_MINUTES * 60 * 1000),
    },
  });

  await sendPasswordResetOtp({
    to: user.email,
    fullName: user.fullName,
    otp,
  });

  return { message };
};

const verifyOtp = async ({ email, otp }) => {
  const user = await prisma.user.findFirst({
    where: {
      email,
      passwordResetToken: hashOtp(otp),
      passwordResetExpires: { gt: new Date() },
    },
  });

  if (!user) {
    throw new ApiError(400, "OTP is invalid or has expired");
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordResetToken: verifiedResetKey(user.id),
    },
  });

  return { message: "OTP verified", email: user.email };
};

const resetPassword = async ({ email, newPassword }) => {
  const user = await prisma.user.findUnique({ where: { email } });
  const verified =
    user &&
    user.passwordResetToken === verifiedResetKey(user.id) &&
    user.passwordResetExpires &&
    user.passwordResetExpires > new Date();

  if (!verified) {
    throw new ApiError(400, "Verify the OTP before resetting the password");
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      password: await hashPassword(newPassword),
      passwordResetToken: null,
      passwordResetExpires: null,
    },
  });

  return { message: "Password reset successfully" };
};

const getMe = async (userId) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { tradesmanProfile: true, warehouses: true },
  });

  if (!user) {
    throw new ApiError(404, "Account not found");
  }

  const withAddress = await attachAddressParts(prisma, user);
  let withKyc = await attachKycFields(prisma, withAddress);
  if (withKyc.role === "TRADESMAN" && normalizeKycStatus(withKyc) === KYC.PENDING) {
    withKyc = await syncKycFromSumsub(withKyc);
  }
  const safe = sanitizeUser(withKyc);
  if (user.role === "TRADESMAN") {
    safe.badges = await listForTradesman(user.id);
    safe.portfolio = await listByTradesman(user.id);
  }
  return safe;
};

module.exports = { register, login, forgotPassword, verifyOtp, resetPassword, getMe };
