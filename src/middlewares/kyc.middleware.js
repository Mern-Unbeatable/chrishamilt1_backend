const { assertKycApproved } = require("../utils/kyc");

const requireKyc = (req, res, next) => {
  try {
    assertKycApproved(req.user);
    next();
  } catch (error) {
    next(error);
  }
};

module.exports = { requireKyc };
