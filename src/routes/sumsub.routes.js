const express = require("express");
const sumsubController = require("../controllers/sumsub.controller");
const { authenticate } = require("../middlewares/auth.middleware");
const { authorize } = require("../middlewares/role.middleware");

const router = express.Router();

router.post("/webhook", sumsubController.webhook);
router.get("/status", authenticate, authorize("TRADESMAN"), sumsubController.status);
router.post(
  "/access-token",
  authenticate,
  authorize("TRADESMAN"),
  sumsubController.accessToken
);

module.exports = router;
