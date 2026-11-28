// Patients: coordinator and admin only. A patient has a name.
const express = require("express");
const prisma = require("../db");
const { requireRole } = require("../middleware/auth");
const { fail, wrap } = require("../http");
const { text } = require("../utils/validate");
const { writeAudit } = require("../utils/audit");

const router = express.Router();
const canManage = requireRole("admin", "coordinator");

router.get("/patients", canManage, wrap(async (req, res) => {
  const q = String(req.query.q ?? "").trim();
  const patients = await prisma.patient.findMany({
    where: q ? { name: { contains: q, mode: "insensitive" } } : {},
    orderBy: { name: "asc" },
    select: { id: true, name: true, createdAt: true },
  });
  res.json({ patients });
}));

router.post("/patients", canManage, wrap(async (req, res) => {
  const name = text(req.body?.name, "name");
  const patient = await prisma.patient.create({ data: { name }, select: { id: true, name: true, createdAt: true } });
  await writeAudit(req.user.id, "create", "Patient", patient.id, { name });
  res.status(201).json({ patient });
}));

router.put("/patients/:id", canManage, wrap(async (req, res) => {
  const existing = await prisma.patient.findUnique({ where: { id: req.params.id } });
  if (!existing) fail(404, "NOT_FOUND", "Patient not found");
  const name = text(req.body?.name, "name");
  const patient = await prisma.patient.update({
    where: { id: existing.id },
    data: { name },
    select: { id: true, name: true, createdAt: true },
  });
  await writeAudit(req.user.id, "update", "Patient", patient.id, { name: `${existing.name}→${name}` });
  res.json({ patient });
}));

router.delete("/patients/:id", canManage, wrap(async (req, res) => {
  const existing = await prisma.patient.findUnique({
    where: { id: req.params.id },
    include: { _count: { select: { appointments: true } } },
  });
  if (!existing) fail(404, "NOT_FOUND", "Patient not found");
  if (existing._count.appointments > 0) {
    fail(409, "PATIENT_HAS_APPOINTMENTS", "This patient has appointments and cannot be deleted");
  }
  await prisma.patient.delete({ where: { id: existing.id } });
  await writeAudit(req.user.id, "delete", "Patient", existing.id, { name: existing.name });
  res.json({ ok: true });
}));

module.exports = router;
