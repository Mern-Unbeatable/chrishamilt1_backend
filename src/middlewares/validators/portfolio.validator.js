const { param } = require("express-validator");

const tradesmanIdValidator = [
  param("tradesmanId").isUUID().withMessage("Invalid tradesman id"),
];

const photoIdValidator = [param("id").isUUID().withMessage("Invalid photo id")];

module.exports = { tradesmanIdValidator, photoIdValidator };
