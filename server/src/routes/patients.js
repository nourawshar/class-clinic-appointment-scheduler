// Patients: coordinator and admin only. A patient has a name.
const express = require("express");
const prisma = require("../db");
const { requireRole } = require("../middleware/auth");
const { fail, wrap } = require("../http");
const { text, isoDate } = require("../utils/validate");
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

// Patient history: every visit (past and upcoming), with counts.
// `today` is sent by the browser so "past" and "upcoming" follow the clinic's clock.
router.get("/patients/:id/history", canManage, wrap(async (req, res) => {
  const patient = await prisma.patient.findUnique({
    where: { id: req.params.id },
    select: { id: true, name: true, createdAt: true },
  });
  if (!patient) fail(404, "NOT_FOUND", "Patient not found");

  const today = req.query.today ? isoDate(req.query.today) : new Date().toISOString().slice(0, 10);
  const appointments = await prisma.appointment.findMany({
    where: { patientId: patient.id },
    include: { doctor: { select: { id: true, firstName: true, lastName: true } } },
    orderBy: [{ date: "desc" }, { startMinutes: "desc" }],
  });

  const count = (fn) => appointments.filter(fn).length;
  const summary = {
    total: appointments.length,
    upcoming: count((a) => a.date >= today && a.status !== "canceled"),
    past: count((a) => a.date < today),
    noShow: count((a) => a.status === "notAttended"),
    canceled: count((a) => a.status === "canceled"),
    completed: count((a) => a.status === "completed"),
  };
  res.json({ patient, today, summary, appointments });
}));

module.exports = router;
