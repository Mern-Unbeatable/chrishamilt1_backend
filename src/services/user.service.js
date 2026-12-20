const prisma = require("../config/prisma");
const ApiError = require("../utils/apiError");
const { hashPassword, comparePassword } = require("../utils/password");
const { splitFullName, sanitizeUser, toNumber, isPrimaryAdmin } = require("../utils/user");
const { serializeProfile } = require("../utils/serialize");
const {
  normalizeAddressFields,
  composeAddress,
  attachAddressParts,
} = require("../utils/address");
const { listForTradesman } = require("./badge.service");
const { listByTradesman } = require("./portfolio.service");

const PROFILE_FIELDS = [
  "fullName",
  "firstName",
  "lastName",
  "phoneNumber",
  "houseNumber",
  "streetName",
  "address",
  "region",
  "city",
  "zipCode",
  "profileImage",
  "email",
];

const updateProfile = async (userId, payload) => {
  const data = {};
  PROFILE_FIELDS.forEach((key) => {
    if (payload[key] !== undefined) data[key] = payload[key];
  });

  const addressTouched = [
    "houseNumber",
    "streetName",
    "city",
    "county",
    "region",
    "postcode",
    "zipCode",
    "address",
  ].some((key) => payload[key] !== undefined);

  if (addressTouched) {
    const current = await prisma.user.findUnique({ where: { id: userId } });
    const merged = normalizeAddressFields({
      houseNumber: payload.houseNumber ?? current.houseNumber,
      streetName: payload.streetName ?? current.streetName,
      city: payload.city ?? current.city,
      county: payload.county ?? payload.region ?? current.region,
      postcode: payload.postcode ?? payload.zipCode ?? current.zipCode,
      address: payload.address ?? current.address,
    });
    Object.assign(data, merged);
    if (!data.address) {
      data.address = composeAddress(merged) || current.address;
    }
  }

  if (data.email) {
    const taken = await prisma.user.findFirst({
      where: { email: data.email, NOT: { id: userId } },
    });
    if (taken) {
      throw new ApiError(409, "An account with this email already exists");
    }
  }

  if (data.fullName && !data.firstName && !data.lastName) {
    Object.assign(data, splitFullName(data.fullName));
  }

  if ((data.firstName || data.lastName) && !data.fullName) {
    const current = await prisma.user.findUnique({ where: { id: userId } });
    const firstName = data.firstName ?? current.firstName ?? "";
    const lastName = data.lastName ?? current.lastName ?? "";
    data.fullName = `${firstName} ${lastName}`.trim();
  }

  const houseNumber = data.houseNumber;
  const streetName = data.streetName;
  const updateData = { ...data };
  delete updateData.county;
  delete updateData.postcode;

  let user;
  try {
    user = await prisma.user.update({
      where: { id: userId },
      data: updateData,
      include: { tradesmanProfile: true, warehouses: true },
    });
  } catch {
    delete updateData.houseNumber;
    delete updateData.streetName;
    user = await prisma.user.update({
      where: { id: userId },
      data: updateData,
      include: { tradesmanProfile: true, warehouses: true },
    });
    await prisma.$executeRaw`
      UPDATE users
      SET "houseNumber" = ${houseNumber ?? null},
          "streetName" = ${streetName ?? null}
      WHERE id = ${userId}
    `;
  }

  user = await attachAddressParts(prisma, user);
  return sanitizeUser(user);
};

const changePassword = async (userId, { currentPassword, newPassword }) => {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  const matches = await comparePassword(currentPassword, user.password);

  if (!matches) {
    throw new ApiError(400, "Current password is incorrect");
  }

  const hashed = await hashPassword(newPassword);
  await prisma.user.update({
    where: { id: userId },
    data: { password: hashed },
  });
};

const listUsers = async ({ role, status, page = 1, limit = 10, search, excludeId }) => {
  const skip = (page - 1) * limit;
  const where = {
    ...(role ? { role } : {}),
    ...(status ? { status } : {}),
    ...(excludeId ? { id: { not: excludeId } } : {}),
    ...(search
      ? {
          OR: [
            { fullName: { contains: search, mode: "insensitive" } },
            { email: { contains: search, mode: "insensitive" } },
            { phoneNumber: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      include: {
        tradesmanProfile: true,
        _count: { select: { postedJobs: true, assignedJobs: true } },
      },
    }),
    prisma.user.count({ where }),
  ]);

  return {
    users: users.map(sanitizeUser),
    total,
    page,
    limit,
  };
};

const listAdmins = async (actor, query = {}) => {
  if (!isPrimaryAdmin(actor)) {
    throw new ApiError(403, "Only the primary admin can view admins");
  }

  return listUsers({
    role: "ADMIN",
    status: query.status,
    search: query.search,
    page: Number(query.page) || 1,
    limit: Number(query.limit) || 10,
    excludeId: actor.id,
  });
};

const getCustomerById = async (id) => {
  const user = await prisma.user.findUnique({
    where: { id },
    include: { warehouses: true },
  });

  if (!user || user.role !== "USER") {
    throw new ApiError(404, "Customer not found");
  }

  const [openJobs, acceptedJobs, inProgressJobs, completedJobs, cancelledJobs, activeBookings, completedBookings, reviewsWritten] =
    await Promise.all([
      prisma.job.count({ where: { customerId: id, status: "OPEN" } }),
      prisma.job.count({ where: { customerId: id, status: "ACCEPTED" } }),
      prisma.job.count({ where: { customerId: id, status: "IN_PROGRESS" } }),
      prisma.job.count({ where: { customerId: id, status: "COMPLETED" } }),
      prisma.job.count({ where: { customerId: id, status: "CANCELLED" } }),
      prisma.booking.count({
        where: { customerId: id, status: { in: ["ACCEPTED", "IN_PROGRESS"] } },
      }),
      prisma.booking.count({ where: { customerId: id, status: "COMPLETED" } }),
      prisma.review.count({ where: { reviewerId: id } }),
    ]);

  const postedJobs = openJobs + acceptedJobs + inProgressJobs + completedJobs + cancelledJobs;

  return {
    ...sanitizeUser(user),
    stats: {
      postedJobs,
      openJobs,
      acceptedJobs,
      inProgressJobs,
      completedJobs,
      cancelledJobs,
      activeBookings,
      completedBookings,
      reviewsWritten,
    },
  };
};

const getTradesmanById = async (id) => {
  const user = await prisma.user.findUnique({
    where: { id },
    include: { tradesmanProfile: true, warehouses: true },
  });

  if (!user || user.role !== "TRADESMAN") {
    throw new ApiError(404, "Tradesman not found");
  }

  const [
    pendingQuotes,
    acceptedQuotes,
    activeJobs,
    completedJobs,
    tokensUsed,
    tokensPurchased,
    totalEarnings,
    completedPurchases,
  ] = await Promise.all([
    prisma.quote.count({ where: { tradesmanId: id, status: "SUBMITTED" } }),
    prisma.quote.count({ where: { tradesmanId: id, status: "ACCEPTED" } }),
    prisma.booking.count({
      where: { tradesmanId: id, status: { in: ["ACCEPTED", "IN_PROGRESS"] } },
    }),
    prisma.booking.count({ where: { tradesmanId: id, status: "COMPLETED" } }),
    prisma.tokenUsage.aggregate({
      where: { tradesmanId: id },
      _sum: { tokens: true },
    }),
    prisma.tokenPurchase.aggregate({
      where: { tradesmanId: id, status: "COMPLETED" },
      _sum: { tokens: true, amount: true },
    }),
    prisma.earning.aggregate({
      where: { tradesmanId: id },
      _sum: { amount: true },
    }),
    prisma.tokenPurchase.count({
      where: { tradesmanId: id, status: "COMPLETED" },
    }),
  ]);

  const safe = sanitizeUser(user);
  const [badges, portfolio] = await Promise.all([
    listForTradesman(id),
    listByTradesman(id),
  ]);

  return {
    ...safe,
    badges,
    portfolio,
    tradesmanProfile: serializeProfile(safe.tradesmanProfile),
    stats: {
      tokenBalance: safe.tokenBalance || 0,
      tokensUsed: tokensUsed._sum.tokens || 0,
      tokensPurchased: tokensPurchased._sum.tokens || 0,
      amountSpent: toNumber(tokensPurchased._sum.amount) || 0,
      paidPurchases: completedPurchases,
      pendingQuotes,
      acceptedQuotes,
      activeJobs,
      completedJobs,
      totalEarnings: toNumber(totalEarnings._sum.amount) || 0,
      averageRating: toNumber(user.tradesmanProfile?.averageRating) || 0,
      totalReviews: user.tradesmanProfile?.totalReviews || 0,
    },
  };
};

const setAccountStatus = async (userId, status) => {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new ApiError(404, "User not found");
  }

  const updated = await prisma.user.update({
    where: { id: userId },
    data: { status },
    include: { tradesmanProfile: true },
  });

  return sanitizeUser(updated);
};

const deleteUser = async (userId, actorId) => {
  const [user, actor] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId } }),
    prisma.user.findUnique({ where: { id: actorId } }),
  ]);
  if (!user) {
    throw new ApiError(404, "User not found");
  }
  if (userId === actorId) {
    throw new ApiError(400, "You cannot delete your own account");
  }
  if (isPrimaryAdmin(user)) {
    throw new ApiError(403, "The primary admin cannot be deleted");
  }
  if (user.role === "ADMIN" && !isPrimaryAdmin(actor)) {
    throw new ApiError(403, "Only the primary admin can delete other admins");
  }

  await prisma.$transaction(async (tx) => {
    await tx.message.deleteMany({ where: { senderId: userId } });
    await tx.conversation.deleteMany({
      where: { OR: [{ customerId: userId }, { tradesmanId: userId }] },
    });
    await tx.review.deleteMany({
      where: { OR: [{ reviewerId: userId }, { tradesmanId: userId }] },
    });
    await tx.booking.deleteMany({
      where: { OR: [{ customerId: userId }, { tradesmanId: userId }] },
    });
    await tx.earning.deleteMany({
      where: { OR: [{ tradesmanId: userId }, { job: { customerId: userId } }] },
    });
    await tx.tokenUsage.deleteMany({
      where: { OR: [{ tradesmanId: userId }, { job: { customerId: userId } }] },
    });
    await tx.tokenPurchase.deleteMany({ where: { tradesmanId: userId } });
    await tx.quote.deleteMany({ where: { tradesmanId: userId } });
    await tx.job.updateMany({
      where: { tradesmanId: userId },
      data: { tradesmanId: null },
    });
    await tx.job.deleteMany({ where: { customerId: userId } });
    await tx.user.delete({ where: { id: userId } });
  });
};

const grantTokens = async (userId, amount) => {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new ApiError(404, "User not found");
  }
  if (user.role !== "TRADESMAN") {
    throw new ApiError(400, "Tokens can only be granted to tradesmen");
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new ApiError(400, "Token amount must be a positive number");
  }

  const updated = await prisma.user.update({
    where: { id: userId },
    data: { tokenBalance: { increment: Math.round(amount) } },
    include: { tradesmanProfile: true },
  });

  return sanitizeUser(updated);
};

module.exports = {
  updateProfile,
  changePassword,
  listUsers,
  listAdmins,
  getCustomerById,
  getTradesmanById,
  setAccountStatus,
  deleteUser,
  grantTokens,
};
