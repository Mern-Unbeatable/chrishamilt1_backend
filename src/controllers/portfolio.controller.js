const asyncHandler = require("../utils/asyncHandler");
const { success } = require("../utils/apiResponse");
const portfolioService = require("../services/portfolio.service");

const listPublic = asyncHandler(async (req, res) => {
  const photos = await portfolioService.listByTradesman(req.params.tradesmanId);
  return success(res, { message: "Portfolio fetched", data: photos });
});

const listMine = asyncHandler(async (req, res) => {
  const photos = await portfolioService.listByTradesman(req.user.id);
  return success(res, { message: "Portfolio fetched", data: photos });
});

const uploadPhotos = asyncHandler(async (req, res) => {
  const photos = await portfolioService.addPhotos(req.user.id, req.body.images);
  return success(res, {
    statusCode: 201,
    message: "Portfolio photos uploaded",
    data: photos,
  });
});

const deletePhoto = asyncHandler(async (req, res) => {
  const photos = await portfolioService.removePhoto(req.user.id, req.params.id);
  return success(res, { message: "Portfolio photo deleted", data: photos });
});

module.exports = { listPublic, listMine, uploadPhotos, deletePhoto };
