// POST /api/login, POST /api/logout, GET /api/me
const express = require("express");
const bcrypt = require("bcryptjs");
const prisma = require("../db");
const { requireAuth } = require("../middleware/auth");
const { fail, wrap } = require("../http");
const { writeAudit } = require("../utils/audit");

const router = express.Router();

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
  const username = String(req.body?.username ?? "").trim().toLowerCase();
  const password = String(req.body?.password ?? "");
  if (!username || !password) fail(400, "REQUIRED_FIELD", "Username and password are required");

  const user = await prisma.user.findUnique({ where: { username } });
  const ok = user ? await bcrypt.compare(password, user.passwordHash) : false;
  if (!ok) fail(401, "INVALID_CREDENTIALS", "Invalid username or password");
  if (!user.isActive) fail(403, "ACCOUNT_DISABLED", "This account is disabled");

  await new Promise((resolve, reject) =>
    req.session.regenerate((err) => (err ? reject(err) : resolve()))
  );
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
