const asyncHandler = require("../utils/asyncHandler");
const { success } = require("../utils/apiResponse");
const badgeService = require("../services/badge.service");

const listBadges = asyncHandler(async (req, res) => {
  const badges = await badgeService.listBadges();
  return success(res, { message: "Badges fetched", data: badges });
});

const createBadge = asyncHandler(async (req, res) => {
  const badge = await badgeService.createBadge(req.body);
  return success(res, { statusCode: 201, message: "Badge created", data: badge });
});

const updateBadge = asyncHandler(async (req, res) => {
  const badge = await badgeService.updateBadge(req.params.id, req.body);
  return success(res, { message: "Badge updated", data: badge });
});

const deleteBadge = asyncHandler(async (req, res) => {
  const result = await badgeService.deleteBadge(req.params.id);
  return success(res, { message: "Badge deleted", data: result });
});

const listMyBadges = asyncHandler(async (req, res) => {
  const badges = await badgeService.listForTradesman(req.user.id);
  return success(res, { message: "Profile badges fetched", data: badges });
});

const addBadge = asyncHandler(async (req, res) => {
  const badges = await badgeService.addBadges(req.user.id, req.body.badgeIds);
  return success(res, { message: "Badges added to profile", data: badges });
});

const removeBadge = asyncHandler(async (req, res) => {
  const badges = await badgeService.removeBadge(req.user.id, req.params.id);
  return success(res, { message: "Badge removed from profile", data: badges });
});

module.exports = {
  listBadges,
  createBadge,
  updateBadge,
  deleteBadge,
  listMyBadges,
  addBadge,
  removeBadge,
};
