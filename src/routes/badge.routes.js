const express = require("express");
const badgeController = require("../controllers/badge.controller");

const router = express.Router();

router.get("/", badgeController.listBadges);

module.exports = router;
