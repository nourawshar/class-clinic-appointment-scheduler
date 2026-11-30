// POST /api/login, POST /api/logout, GET /api/me
const express = require("express");
const bcrypt = require("bcryptjs");
const prisma = require("../db");
const { requireAuth } = require("../middleware/auth");
const { fail, wrap } = require("../http");
const { writeAudit } = require("../utils/audit");

const router = express.Router();

// Simple throttle: after 10 failed logins from one IP, wait 15 minutes.
// It is kept in memory, which is enough for a single clinic server.
const MAX_FAILS = 10;
const WINDOW_MS = 15 * 60 * 1000;
const fails = new Map();

function tooMany(ip) {
  const entry = fails.get(ip);
  if (!entry) return false;
  if (Date.now() - entry.first > WINDOW_MS) {
    fails.delete(ip);
    return false;
  }
  return entry.count >= MAX_FAILS;
}

function noteFail(ip) {
  const entry = fails.get(ip);
  if (!entry || Date.now() - entry.first > WINDOW_MS) fails.set(ip, { count: 1, first: Date.now() });
  else entry.count += 1;
}

function publicUser(u) {
  return {
    id: u.id,
    username: u.username,
    firstName: u.firstName,
    lastName: u.lastName,
    role: u.role,
    doctorId: u.doctorId,
  };
}

router.post("/login", wrap(async (req, res) => {
  if (tooMany(req.ip)) fail(429, "TOO_MANY_ATTEMPTS", "Too many attempts, try again later");

  const username = String(req.body?.username ?? "").trim().toLowerCase();
  const password = String(req.body?.password ?? "");
  if (!username || !password) fail(400, "REQUIRED_FIELD", "Username and password are required");

  const user = await prisma.user.findUnique({ where: { username } });
  const ok = user ? await bcrypt.compare(password, user.passwordHash) : false;
  if (!ok) {
    noteFail(req.ip);
    fail(401, "INVALID_CREDENTIALS", "Invalid username or password");
  }
  if (!user.isActive) fail(403, "ACCOUNT_DISABLED", "This account is disabled");

  await new Promise((resolve, reject) =>
    req.session.regenerate((err) => (err ? reject(err) : resolve()))
  );
  fails.delete(req.ip);
  req.session.userId = user.id;
  await writeAudit(user.id, "login", "User", user.id, {});
  res.json({ user: publicUser(user) });
}));

router.post("/logout", (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("connect.sid");
    res.json({ ok: true });
  });
});

router.get("/me", requireAuth, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

module.exports = router;
