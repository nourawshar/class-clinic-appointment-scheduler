// Appointments.
//   GET    /api/appointments?date=YYYY-MM-DD   all signed-in roles (doctor/assistant: own doctor only)
//   POST   /api/appointments                   admin, coordinator
//   PUT    /api/appointments/:id               admin, coordinator
//   DELETE /api/appointments/:id               admin, coordinator
//   PATCH  /api/appointments/:id/status        admin, coordinator, doctor, assistant (doctor/assistant: own doctor only)
// Translators can view everything but change nothing.
const express = require("express");
const prisma = require("../db");
const { requireAuth, requireRole } = require("../middleware/auth");

/** Roles that may only touch their own doctor's appointments. */
const SCOPED_ROLES = ["doctor", "assistant"];
const { fail, wrap } = require("../http");
const {
  isoDate,
  oneOf,
  clockMinutes,
  APPOINTMENT_TYPES,
  APPOINTMENT_STATUSES,
  appointmentInput,
} = require("../utils/validate");
const { writeAudit } = require("../utils/audit");

const router = express.Router();

const include = {
  doctor: { select: { id: true, firstName: true, lastName: true } },
  patient: { select: { id: true, name: true, lastName: true, protocolNo: true } },
};

/** Two appointments clash when they share a doctor and day and their time ranges overlap. */
async function assertNoConflict({ doctorId, date, startMinutes, durationMinutes, excludeId }) {
  const others = await prisma.appointment.findMany({
    where: {
      doctorId,
      date,
      status: { not: "canceled" },
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { id: true, startMinutes: true, durationMinutes: true },
  });
  const end = startMinutes + durationMinutes;
  const clash = others.find((o) => startMinutes < o.startMinutes + o.durationMinutes && end > o.startMinutes);
  if (clash) {
    fail(409, "TIME_CONFLICT", "This doctor already has an appointment that overlaps this time", {
      conflictingAppointmentId: clash.id,
    });
  }
}

async function ensureDoctorAndPatient(doctorId, patientId) {
  const doctor = await prisma.doctor.findUnique({ where: { id: doctorId } });
  if (!doctor || !doctor.isActive) fail(400, "DOCTOR_INVALID", "Selected doctor is not available", { field: "doctorId" });
  const patient = await prisma.patient.findUnique({ where: { id: patientId } });
  if (!patient) fail(400, "PATIENT_INVALID", "Selected patient does not exist", { field: "patientId" });
}

// Search and filter. Either `date` (one day) or `from` + `to` (a range) is required.
// Optional: doctorId, patient (name contains), type, status, timeFrom, timeTo.
// timeFrom/timeTo keep appointments that overlap that clock window.
router.get("/appointments", requireAuth, wrap(async (req, res) => {
  const q = req.query;
  const where = {};

  if (q.from !== undefined || q.to !== undefined) {
    const from = isoDate(q.from);
    const to = isoDate(q.to);
    if (from > to) fail(400, "INVALID_RANGE", "The start date is after the end date", { field: "to" });
    const days = (Date.parse(to) - Date.parse(from)) / 86400000;
    if (days > 366) fail(400, "RANGE_TOO_LARGE", "Search up to one year at a time", { field: "to" });
    where.date = { gte: from, lte: to };
  } else {
    where.date = isoDate(q.date);
  }

  if (q.doctorId) where.doctorId = String(q.doctorId);
  if (q.type) where.type = oneOf(String(q.type), APPOINTMENT_TYPES, "type", "INVALID_TYPE");
  if (q.status) where.status = oneOf(String(q.status), APPOINTMENT_STATUSES, "status", "INVALID_STATUS");
  // Patient filters: every word must match the name or surname; protocol is matched on its own.
  const words = String(q.patient ?? "").trim().split(/\s+/).filter(Boolean);
  const patientAnd = words.map((w) => ({
    OR: [
      { name: { contains: w, mode: "insensitive" } },
      { lastName: { contains: w, mode: "insensitive" } },
    ],
  }));
  const protocol = String(q.protocol ?? "").trim();
  if (protocol) patientAnd.push({ protocolNo: { contains: protocol, mode: "insensitive" } });
  if (patientAnd.length) where.patient = { AND: patientAnd };

  // Doctor and assistant accounts only ever see their own doctor.
  if (["doctor", "assistant"].includes(req.user.role)) {
    if (!req.user.doctorId) return res.json({ appointments: [] });
    if (where.doctorId && where.doctorId !== req.user.doctorId) return res.json({ appointments: [] });
    where.doctorId = req.user.doctorId;
  }

  let rows = await prisma.appointment.findMany({
    where,
    include,
    orderBy: [{ date: "asc" }, { startMinutes: "asc" }],
    take: 1000,
  });

  const windowStart = q.timeFrom ? clockMinutes(q.timeFrom) : null;
  const windowEnd = q.timeTo ? clockMinutes(q.timeTo) : null;
  if (windowStart !== null) rows = rows.filter((r) => r.startMinutes + r.durationMinutes > windowStart);
  if (windowEnd !== null) rows = rows.filter((r) => r.startMinutes < windowEnd);

  res.json({ appointments: rows });
}));

router.post("/appointments", requireRole("admin", "coordinator", "doctor", "assistant"), wrap(async (req, res) => {
  const input = appointmentInput(req.body || {});
  // Doctors and assistants book only for their own doctor.
  if (SCOPED_ROLES.includes(req.user.role) && input.doctorId !== req.user.doctorId) {
    fail(403, "DOCTOR_SCOPE", "You can only book appointments for your own doctor", { field: "doctorId" });
  }
  await ensureDoctorAndPatient(input.doctorId, input.patientId);
  await assertNoConflict(input);

  const appointment = await prisma.appointment.create({
    data: { ...input, createdById: req.user.id },
    include,
  });
  await writeAudit(req.user.id, "create", "Appointment", appointment.id, {
    patient: [appointment.patient.name, appointment.patient.lastName].filter(Boolean).join(" "),
    doctor: `${appointment.doctor.firstName} ${appointment.doctor.lastName}`,
    date: appointment.date,
    startTime: appointment.startTime,
    durationMinutes: appointment.durationMinutes,
    type: appointment.type,
    status: appointment.status,
  });
  res.status(201).json({ appointment });
}));

router.put("/appointments/:id", requireRole("admin", "coordinator", "doctor", "assistant"), wrap(async (req, res) => {
  const existing = await prisma.appointment.findUnique({ where: { id: req.params.id }, include });
  if (!existing) fail(404, "NOT_FOUND", "Appointment not found");

  // Doctors and assistants edit only their own doctor's appointments and cannot
  // move one to a different doctor. Deleting is not allowed (see DELETE below).
  if (SCOPED_ROLES.includes(req.user.role)) {
    if (existing.doctorId !== req.user.doctorId) {
      fail(403, "DOCTOR_SCOPE", "You can only edit appointments of your own doctor");
    }
    if (String(req.body?.doctorId ?? existing.doctorId) !== existing.doctorId) {
      fail(403, "DOCTOR_SCOPE", "You cannot move an appointment to another doctor", { field: "doctorId" });
    }
  }

  const input = appointmentInput(req.body || {});
  await ensureDoctorAndPatient(input.doctorId, input.patientId);
  await assertNoConflict({ ...input, excludeId: existing.id });

  const updated = await prisma.appointment.update({ where: { id: existing.id }, data: input, include });
  await writeAudit(req.user.id, "update", "Appointment", updated.id, {
    patient:
      existing.patient.name === updated.patient.name && existing.patient.lastName === updated.patient.lastName
        ? undefined
        : `${[existing.patient.name, existing.patient.lastName].filter(Boolean).join(" ")}→${[updated.patient.name, updated.patient.lastName].filter(Boolean).join(" ")}`,
    date: existing.date === updated.date ? undefined : `${existing.date}→${updated.date}`,
    startTime: existing.startTime === updated.startTime ? undefined : `${existing.startTime}→${updated.startTime}`,
    durationMinutes: existing.durationMinutes === updated.durationMinutes ? undefined : `${existing.durationMinutes}→${updated.durationMinutes}`,
    type: existing.type === updated.type ? undefined : `${existing.type}→${updated.type}`,
    status: existing.status === updated.status ? undefined : `${existing.status}→${updated.status}`,
    doctor: existing.doctorId === updated.doctorId ? undefined : `${existing.doctorId}→${updated.doctorId}`,
  });
  res.json({ appointment: updated });
}));

router.patch("/appointments/:id/status", requireRole("admin", "coordinator", "doctor", "assistant"), wrap(async (req, res) => {
  const status = oneOf(req.body?.status, APPOINTMENT_STATUSES, "status", "INVALID_STATUS");
  const existing = await prisma.appointment.findUnique({ where: { id: req.params.id } });
  if (!existing) fail(404, "NOT_FOUND", "Appointment not found");

  if (["doctor", "assistant"].includes(req.user.role) && existing.doctorId !== req.user.doctorId) {
    fail(403, "FORBIDDEN", "You can only change appointments of your doctor");
  }

  const updated = await prisma.appointment.update({ where: { id: existing.id }, data: { status }, include });
  await writeAudit(req.user.id, "statusChange", "Appointment", updated.id, {
    status: `${existing.status}→${status}`,
  });
  res.json({ appointment: updated });
}));

router.delete("/appointments/:id", requireRole("admin", "coordinator"), wrap(async (req, res) => {
  const existing = await prisma.appointment.findUnique({ where: { id: req.params.id }, include });
  if (!existing) fail(404, "NOT_FOUND", "Appointment not found");
  await prisma.appointment.delete({ where: { id: existing.id } });
  await writeAudit(req.user.id, "delete", "Appointment", existing.id, {
    patient: [existing.patient.name, existing.patient.lastName].filter(Boolean).join(" "),
    date: existing.date,
    startTime: existing.startTime,
  });
  res.json({ ok: true });
}));

module.exports = router;
