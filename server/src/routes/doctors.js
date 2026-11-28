// Doctors list. Any signed-in user can read the active list (needed for the
// schedule and the appointment form). Only admin can add, rename or deactivate.
const express = require("express");
const prisma = require("../db");
const { requireAuth, requireRole } = require("../middleware/auth");
const { fail, wrap } = require("../http");
const { text } = require("../utils/validate");
const { writeAudit } = require("../utils/audit");

const router = express.Router();

const select = { id: true, firstName: true, lastName: true, isActive: true };

router.get("/doctors", requireAuth, wrap(async (req, res) => {
  const showAll = req.query.all === "1" && req.user.role === "admin";
  const doctors = await prisma.doctor.findMany({
    where: showAll ? {} : { isActive: true },
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
    select,
  });
  res.json({ doctors });
}));

router.post("/doctors", requireRole("admin"), wrap(async (req, res) => {
  const doctor = await prisma.doctor.create({
    data: {
      firstName: text(req.body?.firstName, "firstName"),
      lastName: text(req.body?.lastName, "lastName"),
    },
    select,
  });
  await writeAudit(req.user.id, "create", "Doctor", doctor.id, { name: `${doctor.firstName} ${doctor.lastName}` });
  res.status(201).json({ doctor });
}));

router.put("/doctors/:id", requireRole("admin"), wrap(async (req, res) => {
  const existing = await prisma.doctor.findUnique({ where: { id: req.params.id } });
  if (!existing) fail(404, "NOT_FOUND", "Doctor not found");
  const doctor = await prisma.doctor.update({
    where: { id: existing.id },
    data: {
      firstName: text(req.body?.firstName, "firstName"),
      lastName: text(req.body?.lastName, "lastName"),
      isActive: typeof req.body?.isActive === "boolean" ? req.body.isActive : existing.isActive,
    },
    select,
  });
  await writeAudit(req.user.id, "update", "Doctor", doctor.id, {
    name: `${existing.firstName} ${existing.lastName}→${doctor.firstName} ${doctor.lastName}`,
    isActive: `${existing.isActive}→${doctor.isActive}`,
  });
  res.json({ doctor });
}));

module.exports = router;
