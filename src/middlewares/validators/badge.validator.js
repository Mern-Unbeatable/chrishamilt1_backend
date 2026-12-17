const { body, param } = require("express-validator");

const createBadgeValidator = [
  body("name").trim().notEmpty().withMessage("Badge name is required"),
];

const updateBadgeValidator = [
  param("id").isUUID().withMessage("Invalid badge id"),
  body("name").optional().trim().notEmpty().withMessage("Badge name cannot be empty"),
];

const badgeIdValidator = [param("id").isUUID().withMessage("Invalid badge id")];

const addBadgesValidator = [
  body("badgeIds").isArray({ min: 1 }).withMessage("badgeIds must be a non-empty array"),
  body("badgeIds.*").isUUID().withMessage("Each badge id must be a valid UUID"),
];

module.exports = {
  createBadgeValidator,
  updateBadgeValidator,
  badgeIdValidator,
  addBadgesValidator,
};
