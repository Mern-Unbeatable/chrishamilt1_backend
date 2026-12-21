const asyncHandler = require("../utils/asyncHandler");
const { success } = require("../utils/apiResponse");
const sumsubService = require("../services/sumsub.service");

const accessToken = asyncHandler(async (req, res) => {
  const data = await sumsubService.getAccessToken(req.user);
  return success(res, {
    message: "Verification session created",
    data,
  });
});

const status = asyncHandler(async (req, res) => {
  const data = await sumsubService.getStatus(req.user);
  return success(res, {
    message: "Verification status",
    data,
  });
});

const webhook = asyncHandler(async (req, res) => {
  const rawBody = req.rawBody || (req.body ? Buffer.from(JSON.stringify(req.body)) : null);
  await sumsubService.handleWebhook(req.body, req.headers, rawBody);
  return success(res, { message: "Webhook received" });
});

module.exports = { accessToken, status, webhook };
