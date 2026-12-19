const express = require("express");
const portfolioController = require("../controllers/portfolio.controller");
const { validate } = require("../middlewares/validate.middleware");
const { tradesmanIdValidator } = require("../middlewares/validators/portfolio.validator");

const router = express.Router();

router.get(
  "/:tradesmanId",
  tradesmanIdValidator,
  validate,
  portfolioController.listPublic
);

module.exports = router;
