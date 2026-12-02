// Patients: created by booking roles (quick add) or managed by coordinator/admin.
const express = require("express");
const prisma = require("../db");
const { requireRole } = require("../middleware/auth");
const { fail, wrap } = require("../http");
const { text, isoDate } = require("../utils/validate");
const { writeAudit } = require("../utils/audit");

const router = express.Router();
const canManage = requireRole("admin", "coordinator");
// Anyone who can book needs the patient names for the picker. Read-only, limited fields.
const canBook = requireRole("admin", "coordinator", "doctor", "assistant");

const patientSelect = { id: true, name: true, lastName: true, protocolNo: true, createdAt: true };

/** Optional protocol number: trimmed, or null. Must be unique across patients. */
function protocolInput(value) {
  const clean = String(value ?? "").trim();
  if (clean.length > 50) fail(400, "FIELD_TOO_LONG", "Protocol number is too long", { field: "protocolNo" });
  return clean || null;
}

async function assertProtocolFree(protocolNo, exceptId) {
  if (!protocolNo) return;
  const clash = await prisma.patient.findFirst({ where: { protocolNo } });
  if (clash && clash.id !== exceptId) {
    fail(409, "PROTOCOL_TAKEN", "Another patient already has this protocol number", { field: "protocolNo" });
  }
}

/** Every word in the search must match the name, surname or protocol number. */
function patientSearchWhere(text) {
  const words = String(text ?? "").trim().split(/\s+/).filter(Boolean);
  return words.map((w) => ({
    OR: [
      { name: { contains: w, mode: "insensitive" } },
      { lastName: { contains: w, mode: "insensitive" } },
      { protocolNo: { contains: w, mode: "insensitive" } },
    ],
  }));
}

router.get("/patients/options", canBook, wrap(async (req, res) => {
  const patients = await prisma.patient.findMany({
    orderBy: [{ name: "asc" }, { lastName: "asc" }],
    select: { id: true, name: true, lastName: true, protocolNo: true },
  });
  res.json({ patients });
}));

router.get("/patients", canManage, wrap(async (req, res) => {
  const words = patientSearchWhere(req.query.q);
  const patients = await prisma.patient.findMany({
    where: words.length ? { AND: words } : {},
    orderBy: [{ name: "asc" }, { lastName: "asc" }],
    select: patientSelect,
  });
  res.json({ patients });
}));

router.post("/patients", canBook, wrap(async (req, res) => {
  const name = text(req.body?.name, "name");
  const lastName = text(req.body?.lastName, "lastName");
  const protocolNo = protocolInput(req.body?.protocolNo);
  await assertProtocolFree(protocolNo);
  const patient = await prisma.patient.create({ data: { name, lastName, protocolNo }, select: patientSelect });
  await writeAudit(req.user.id, "create", "Patient", patient.id, { name: `${name} ${lastName}`, protocolNo });
  res.status(201).json({ patient });
}));

router.put("/patients/:id", canManage, wrap(async (req, res) => {
  const existing = await prisma.patient.findUnique({ where: { id: req.params.id } });
  if (!existing) fail(404, "NOT_FOUND", "Patient not found");
  const name = text(req.body?.name, "name");
  const lastName = text(req.body?.lastName, "lastName");
  const protocolNo = protocolInput(req.body?.protocolNo);
  await assertProtocolFree(protocolNo, existing.id);
  const patient = await prisma.patient.update({
    where: { id: existing.id },
    data: { name, lastName, protocolNo },
    select: patientSelect,
  });
  await writeAudit(req.user.id, "update", "Patient", patient.id, {
    name: `${existing.name} ${existing.lastName || ""}→${name} ${lastName}`.trim(),
    protocolNo: existing.protocolNo === protocolNo ? undefined : `${existing.protocolNo || ""}→${protocolNo || ""}`,
  });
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
    select: patientSelect,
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
