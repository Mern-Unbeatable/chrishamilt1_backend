const dotenv = require("dotenv");

dotenv.config();

const required = ["DATABASE_URL", "JWT_SECRET"];

for (const key of required) {
  if (!process.env[key]) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
}

const allowedCorsOrigins = String(
  process.env.CORS_ORIGIN ||
    "https://tradersinloop.co.uk,https://www.tradersinloop.co.uk,http://localhost:5173"
)
  .split(",")
  .map((origin) => origin.trim().replace(/\/$/, ""))
  .filter(Boolean);

const corsOrigin = (origin, callback) => {
  if (!origin) return callback(null, true);
  const normalized = origin.replace(/\/$/, "");
  if (allowedCorsOrigins.includes("*") || allowedCorsOrigins.includes(normalized)) {
    return callback(null, true);
  }
  return callback(null, false);
};

module.exports = {
  port: Number(process.env.PORT) || 3000,
  nodeEnv: process.env.NODE_ENV || "development",
  databaseUrl: process.env.DATABASE_URL,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "200d",
  jwtRememberExpiresIn: process.env.JWT_REMEMBER_EXPIRES_IN || "200d",
  bcryptSaltRounds: Number(process.env.BCRYPT_SALT_ROUNDS) || 10,
  corsOrigin,
  allowedCorsOrigins,
  publicBaseUrl:
    process.env.PUBLIC_BASE_URL || "https://api.tradersinloop.co.uk",
  frontendUrl: process.env.FRONTEND_URL || "https://tradersinloop.co.uk",
  stripeSecretKey: process.env.STRIPE_SECRET_KEY || "",
  stripePublishableKey: process.env.STRIPE_PUBLISHABLE_KEY || "",
  stripeSuccessUrl:
    process.env.STRIPE_SUCCESS_URL ||
    "https://tradersinloop.co.uk/wallet?status=success",
  stripeCancelUrl:
    process.env.STRIPE_CANCEL_URL ||
    "https://tradersinloop.co.uk/wallet?status=cancelled",
  smtpHost: process.env.SMTP_HOST || "smtp.hostinger.com",
  smtpPort: Number(process.env.SMTP_PORT) || 465,
  smtpSecure: process.env.SMTP_SECURE !== "false",
  smtpUser: process.env.SMTP_USER || "",
  smtpPass: process.env.SMTP_PASS || "",
  smtpFrom:
    process.env.SMTP_FROM ||
    process.env.SMTP_USER ||
    "Traders In Loop <admin@tradersinloop.co.uk>",
  primaryAdminEmail: (
    process.env.PRIMARY_ADMIN_EMAIL || "admin@tradersinloop.co.uk"
  )
    .trim()
    .toLowerCase(),
  sumsubAppToken: process.env.SUMSUB_APP_TOKEN || "",
  sumsubSecretKey: process.env.SUMSUB_SECRET_KEY || "",
  sumsubLevelName: process.env.SUMSUB_LEVEL_NAME || "id-and-liveness",
  sumsubBaseUrl: process.env.SUMSUB_BASE_URL || "https://api.sumsub.com",
  sumsubWebhookSecret: process.env.SUMSUB_WEBHOOK_SECRET || "",
};
