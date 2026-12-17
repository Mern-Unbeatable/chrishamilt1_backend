const prisma = require("../config/prisma");
const ApiError = require("../utils/apiError");

const serializeBadge = (badge) => {
  if (!badge) return null;
  return {
    id: badge.id,
    name: badge.name,
    image: badge.image,
    createdAt: badge.createdAt,
    updatedAt: badge.updatedAt,
  };
};

const listForTradesman = async (tradesmanId) => {
  const rows = await prisma.tradesmanBadge.findMany({
    where: { tradesmanId },
    orderBy: { createdAt: "desc" },
    include: { badge: true },
  });
  return rows.map((row) => serializeBadge(row.badge));
};

const listBadges = async () => {
  const badges = await prisma.badge.findMany({
    orderBy: { createdAt: "desc" },
  });
  return badges.map(serializeBadge);
};

const createBadge = async ({ name, image }) => {
  const trimmed = String(name || "").trim();
  if (!trimmed) {
    throw new ApiError(400, "Badge name is required");
  }
  if (!image) {
    throw new ApiError(400, "Badge image is required");
  }

  const taken = await prisma.badge.findFirst({
    where: { name: { equals: trimmed, mode: "insensitive" } },
  });
  if (taken) {
    throw new ApiError(409, "A badge with this name already exists");
  }

  const created = await prisma.badge.create({
    data: { name: trimmed, image },
  });
  return serializeBadge(created);
};

const updateBadge = async (id, { name, image }) => {
  const existing = await prisma.badge.findUnique({ where: { id } });
  if (!existing) {
    throw new ApiError(404, "Badge not found");
  }

  const data = {};
  const hasName = name !== undefined && name !== null && String(name).trim() !== "";
  const hasImage = Boolean(image);

  if (!hasName && !hasImage) {
    throw new ApiError(400, "Provide a name or image to update");
  }

  if (name !== undefined && name !== null) {
    const trimmed = String(name).trim();
    if (!trimmed) {
      throw new ApiError(400, "Badge name cannot be empty");
    }
    const taken = await prisma.badge.findFirst({
      where: { name: { equals: trimmed, mode: "insensitive" }, NOT: { id } },
    });
    if (taken) {
      throw new ApiError(409, "A badge with this name already exists");
    }
    data.name = trimmed;
  }

  if (hasImage) {
    data.image = image;
  }

  const updated = await prisma.badge.update({ where: { id }, data });
  return serializeBadge(updated);
};

const deleteBadge = async (id) => {
  const existing = await prisma.badge.findUnique({ where: { id } });
  if (!existing) {
    throw new ApiError(404, "Badge not found");
  }
  await prisma.badge.delete({ where: { id } });
  return { id };
};

const addBadges = async (tradesmanId, badgeIds = []) => {
  const ids = [...new Set((badgeIds || []).filter(Boolean))];
  if (!ids.length) {
    throw new ApiError(400, "badgeIds is required");
  }

  const badges = await prisma.badge.findMany({ where: { id: { in: ids } } });
  if (badges.length !== ids.length) {
    throw new ApiError(404, "One or more badges were not found");
  }

  await prisma.tradesmanBadge.createMany({
    data: ids.map((badgeId) => ({ tradesmanId, badgeId })),
    skipDuplicates: true,
  });
  return listForTradesman(tradesmanId);
};

const removeBadge = async (tradesmanId, badgeId) => {
  const existing = await prisma.tradesmanBadge.findUnique({
    where: { tradesmanId_badgeId: { tradesmanId, badgeId } },
  });
  if (!existing) {
    throw new ApiError(404, "Badge is not on your profile");
  }
  await prisma.tradesmanBadge.delete({ where: { id: existing.id } });
  return listForTradesman(tradesmanId);
};

module.exports = {
  serializeBadge,
  listBadges,
  listForTradesman,
  createBadge,
  updateBadge,
  deleteBadge,
  addBadges,
  removeBadge,
};
