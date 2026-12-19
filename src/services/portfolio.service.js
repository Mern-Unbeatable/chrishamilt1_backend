const { randomUUID } = require("crypto");
const prisma = require("../config/prisma");
const ApiError = require("../utils/apiError");

const MAX_PORTFOLIO_IMAGES = 12;

const serializePhoto = (photo) => {
  if (!photo) return null;
  return {
    id: photo.id,
    url: photo.image,
    alt: "Portfolio photo",
    createdAt: photo.createdAt,
  };
};

const ensureTradesman = async (tradesmanId) => {
  const user = await prisma.user.findUnique({
    where: { id: tradesmanId },
    select: { id: true, role: true },
  });
  if (!user || user.role !== "TRADESMAN") {
    throw new ApiError(404, "Tradesman not found");
  }
  return user;
};

const listRows = async (tradesmanId) => {
  if (prisma.tradesmanPortfolio) {
    return prisma.tradesmanPortfolio.findMany({
      where: { tradesmanId },
      orderBy: { createdAt: "desc" },
    });
  }

  return prisma.$queryRaw`
    SELECT id, image, "createdAt"
    FROM tradesman_portfolio
    WHERE "tradesmanId" = ${tradesmanId}
    ORDER BY "createdAt" DESC
  `;
};

const countRows = async (tradesmanId) => {
  if (prisma.tradesmanPortfolio) {
    return prisma.tradesmanPortfolio.count({ where: { tradesmanId } });
  }

  const rows = await prisma.$queryRaw`
    SELECT COUNT(*)::int AS count
    FROM tradesman_portfolio
    WHERE "tradesmanId" = ${tradesmanId}
  `;
  return Number(rows?.[0]?.count || 0);
};

const insertRows = async (tradesmanId, urls) => {
  if (prisma.tradesmanPortfolio) {
    await prisma.tradesmanPortfolio.createMany({
      data: urls.map((image) => ({ tradesmanId, image })),
    });
    return;
  }

  for (const image of urls) {
    const id = randomUUID();
    await prisma.$executeRaw`
      INSERT INTO tradesman_portfolio (id, "tradesmanId", image, "createdAt")
      VALUES (${id}, ${tradesmanId}, ${image}, NOW())
    `;
  }
};

const findRow = async (photoId) => {
  if (prisma.tradesmanPortfolio) {
    return prisma.tradesmanPortfolio.findUnique({ where: { id: photoId } });
  }

  const rows = await prisma.$queryRaw`
    SELECT id, "tradesmanId", image, "createdAt"
    FROM tradesman_portfolio
    WHERE id = ${photoId}
    LIMIT 1
  `;
  return rows?.[0] || null;
};

const deleteRow = async (photoId) => {
  if (prisma.tradesmanPortfolio) {
    await prisma.tradesmanPortfolio.delete({ where: { id: photoId } });
    return;
  }

  await prisma.$executeRaw`
    DELETE FROM tradesman_portfolio WHERE id = ${photoId}
  `;
};

const listByTradesman = async (tradesmanId) => {
  await ensureTradesman(tradesmanId);
  const photos = await listRows(tradesmanId);
  return photos.map(serializePhoto);
};

const addPhotos = async (tradesmanId, imageUrls = []) => {
  const urls = [...new Set((imageUrls || []).filter(Boolean))];
  if (!urls.length) {
    throw new ApiError(400, "Please upload at least one image");
  }

  const existing = await countRows(tradesmanId);
  if (existing + urls.length > MAX_PORTFOLIO_IMAGES) {
    throw new ApiError(
      400,
      `You can upload up to ${MAX_PORTFOLIO_IMAGES} portfolio photos`
    );
  }

  await insertRows(tradesmanId, urls);
  return listByTradesman(tradesmanId);
};

const removePhoto = async (tradesmanId, photoId) => {
  const photo = await findRow(photoId);
  if (!photo || photo.tradesmanId !== tradesmanId) {
    throw new ApiError(404, "Portfolio photo not found");
  }

  await deleteRow(photoId);
  return listByTradesman(tradesmanId);
};

module.exports = {
  MAX_PORTFOLIO_IMAGES,
  serializePhoto,
  listByTradesman,
  addPhotos,
  removePhoto,
};
