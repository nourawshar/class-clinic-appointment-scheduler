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
const { fail, wrap } = require("../http");
const { isoDate, oneOf, APPOINTMENT_STATUSES, appointmentInput } = require("../utils/validate");
const { writeAudit } = require("../utils/audit");

const router = express.Router();

const include = {
  doctor: { select: { id: true, firstName: true, lastName: true } },
  patient: { select: { id: true, name: true } },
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

router.get("/appointments", requireAuth, wrap(async (req, res) => {
  const date = isoDate(req.query.date);
  const where = { date };
  if (["doctor", "assistant"].includes(req.user.role)) {
    if (!req.user.doctorId) return res.json({ appointments: [] });
    where.doctorId = req.user.doctorId;
  }
  const appointments = await prisma.appointment.findMany({
    where,
    include,
    orderBy: [{ startMinutes: "asc" }],
  });
  res.json({ appointments });
}));

router.post("/appointments", requireRole("admin", "coordinator"), wrap(async (req, res) => {
  const input = appointmentInput(req.body || {});
  await ensureDoctorAndPatient(input.doctorId, input.patientId);
  await assertNoConflict(input);

  const appointment = await prisma.appointment.create({
    data: { ...input, createdById: req.user.id },
    include,
  });
  await writeAudit(req.user.id, "create", "Appointment", appointment.id, {
    patient: appointment.patient.name,
    doctor: `${appointment.doctor.firstName} ${appointment.doctor.lastName}`,
    date: appointment.date,
    startTime: appointment.startTime,
    durationMinutes: appointment.durationMinutes,
    type: appointment.type,
    status: appointment.status,
  });
  res.status(201).json({ appointment });
}));

router.put("/appointments/:id", requireRole("admin", "coordinator"), wrap(async (req, res) => {
  const existing = await prisma.appointment.findUnique({ where: { id: req.params.id }, include });
  if (!existing) fail(404, "NOT_FOUND", "Appointment not found");

  const input = appointmentInput(req.body || {});
  await ensureDoctorAndPatient(input.doctorId, input.patientId);
  await assertNoConflict({ ...input, excludeId: existing.id });

  const updated = await prisma.appointment.update({ where: { id: existing.id }, data: input, include });
  await writeAudit(req.user.id, "update", "Appointment", updated.id, {
    patient: existing.patient.name === updated.patient.name ? undefined : `${existing.patient.name}→${updated.patient.name}`,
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
    patient: existing.patient.name,
    date: existing.date,
    startTime: existing.startTime,
  });
  res.json({ ok: true });
}));

module.exports = router;
