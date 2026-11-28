// User accounts: admin only. Users are deactivated, never hard-deleted,
// so their audit history stays readable.
const express = require("express");
const bcrypt = require("bcryptjs");
const prisma = require("../db");
const { requireRole } = require("../middleware/auth");
const { fail, wrap } = require("../http");
const { text, oneOf, ROLES, ROLES_NEEDING_DOCTOR } = require("../utils/validate");
const { writeAudit } = require("../utils/audit");

const router = express.Router();
const adminOnly = requireRole("admin");

const select = {
  id: true, username: true, firstName: true, lastName: true,
  role: true, doctorId: true, isActive: true, createdAt: true,
  doctor: { select: { id: true, firstName: true, lastName: true } },
};

async function resolveDoctorId(role, doctorId) {
  if (!ROLES_NEEDING_DOCTOR.includes(role)) return null;
  if (!doctorId) fail(400, "DOCTOR_REQUIRED", "Doctor or assistant accounts must be linked to a doctor", { field: "doctorId" });
  const doctor = await prisma.doctor.findUnique({ where: { id: String(doctorId) } });
  if (!doctor) fail(400, "NOT_FOUND", "Selected doctor does not exist", { field: "doctorId" });
  return doctor.id;
}

router.get("/users", adminOnly, wrap(async (req, res) => {
  const users = await prisma.user.findMany({
    orderBy: [{ isActive: "desc" }, { firstName: "asc" }],
    select,
  });
  res.json({ users });
}));

router.post("/users", adminOnly, wrap(async (req, res) => {
  const b = req.body || {};
  const username = text(b.username, "username", 50).toLowerCase();
  const password = String(b.password ?? "");
  if (password.length < 6) fail(400, "PASSWORD_TOO_SHORT", "Password must be at least 6 characters", { field: "password" });
  const role = oneOf(b.role, ROLES, "role", "INVALID_ROLE");
  const doctorId = await resolveDoctorId(role, b.doctorId);

  const exists = await prisma.user.findUnique({ where: { username } });
  if (exists) fail(409, "USERNAME_TAKEN", "Username is already in use", { field: "username" });

  const user = await prisma.user.create({
    data: {
      username,
      passwordHash: await bcrypt.hash(password, 10),
      firstName: text(b.firstName, "firstName"),
      lastName: text(b.lastName, "lastName"),
      role,
      doctorId,
    },
    select,
  });
  await writeAudit(req.user.id, "create", "User", user.id, { username, role });
  res.status(201).json({ user });
}));

router.put("/users/:id", adminOnly, wrap(async (req, res) => {
  const b = req.body || {};
  const existing = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!existing) fail(404, "NOT_FOUND", "User not found");

  const role = b.role === undefined ? existing.role : oneOf(b.role, ROLES, "role", "INVALID_ROLE");
  const doctorId = await resolveDoctorId(role, b.doctorId === undefined ? existing.doctorId : b.doctorId);
  const isActive = typeof b.isActive === "boolean" ? b.isActive : existing.isActive;

  if (existing.id === req.user.id && !isActive) {
    fail(400, "CANNOT_DEACTIVATE_SELF", "You cannot deactivate your own account");
  }

  const data = {
    firstName: b.firstName === undefined ? existing.firstName : text(b.firstName, "firstName"),
    lastName: b.lastName === undefined ? existing.lastName : text(b.lastName, "lastName"),
    role,
    doctorId,
    isActive,
  };
  if (b.password) {
    if (String(b.password).length < 6) fail(400, "PASSWORD_TOO_SHORT", "Password must be at least 6 characters", { field: "password" });
    data.passwordHash = await bcrypt.hash(String(b.password), 10);
  }

  const user = await prisma.user.update({ where: { id: existing.id }, data, select });
  await writeAudit(req.user.id, "update", "User", user.id, {
    role: `${existing.role}→${user.role}`,
    isActive: `${existing.isActive}→${user.isActive}`,
    passwordChanged: Boolean(b.password),
  });
  res.json({ user });
}));

module.exports = router;
