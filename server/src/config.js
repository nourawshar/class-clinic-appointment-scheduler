// Runtime configuration, read from server/.env (never committed).
require("dotenv").config();

function required(name) {
  const value = process.env[name];
  if (!value || !String(value).trim()) {
    throw new Error(`Missing required environment variable: ${name} (set it in server/.env)`);
  }
  return String(value).trim();
}

module.exports = {
  databaseUrl: required("DATABASE_URL"),
  sessionSecret: required("SESSION_SECRET"),
  port: Number(process.env.PORT) || 4000,
  cookieSecure: process.env.COOKIE_SECURE === "true",
};
