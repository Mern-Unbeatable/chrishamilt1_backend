const express = require("express");
const tradesmanController = require("../controllers/tradesman.controller");
const packageController = require("../controllers/package.controller");
const badgeController = require("../controllers/badge.controller");
const { authenticate } = require("../middlewares/auth.middleware");
const { authorize } = require("../middlewares/role.middleware");
const { validate } = require("../middlewares/validate.middleware");
const {
  updateJobStatusValidator,
  listBookingsValidator,
} = require("../middlewares/validators/booking.validator");
const {
  badgeIdValidator,
  addBadgesValidator,
} = require("../middlewares/validators/badge.validator");

const router = express.Router();

router.use(authenticate, authorize("TRADESMAN"));

router.get("/dashboard", tradesmanController.getDashboard);
router.get("/wallet", tradesmanController.getWallet);
router.get(
  "/earnings",
  listBookingsValidator,
  validate,
  tradesmanController.getEarnings
);
router.get("/jobs", tradesmanController.getMyAssignedJobs);
router.get("/purchases", packageController.listMyPurchases);
router.get("/badges", badgeController.listMyBadges);
router.post(
  "/badges",
  addBadgesValidator,
  validate,
  badgeController.addBadge
);
router.delete(
  "/badges/:id",
  badgeIdValidator,
  validate,
  badgeController.removeBadge
);
router.patch(
  "/jobs/:id/status",
  updateJobStatusValidator,
  validate,
  tradesmanController.updateAssignedJobStatus
);

module.exports = router;
