// Input validation and normalisation shared by the routes.
const { fail } = require("../http");

const ROLES = ["admin", "coordinator", "doctor", "assistant", "translator", "viewer"];
const APPOINTMENT_TYPES = ["randevu", "muayene", "tedavi", "cerrahi", "prova", "implant"];
const APPOINTMENT_STATUSES = [
  "pending", "canceled", "confirmed", "arrived", "completed",
  "notAttended", "inTreatment", "postponed", "notReached",
];
const ROLES_NEEDING_DOCTOR = ["doctor", "assistant"];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Trim, collapse spaces, and require a non-empty string of bounded length. */
function text(value, field, max = 100) {
  const clean = String(value ?? "").trim().replace(/\s+/g, " ");
  if (!clean) fail(400, "REQUIRED_FIELD", `${field} is required`, { field });
  if (clean.length > max) fail(400, "FIELD_TOO_LONG", `${field} is too long`, { field });
  return clean;
}

function optionalText(value, field, max = 500) {
  const clean = String(value ?? "").trim();
  if (clean.length > max) fail(400, "FIELD_TOO_LONG", `${field} is too long`, { field });
  return clean || null;
}

function oneOf(value, allowed, field, code) {
  if (!allowed.includes(value)) fail(400, code, `Invalid ${field}`, { field });
  return value;
}

function isoDate(value) {
  const v = String(value ?? "");
  if (!DATE_RE.test(v)) fail(400, "INVALID_DATE", "Date must be YYYY-MM-DD", { field: "date" });
  const [y, m, d] = v.split("-").map(Number);
  const check = new Date(Date.UTC(y, m - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) {
    fail(400, "INVALID_DATE", "Date does not exist", { field: "date" });
  }
  return v;
}

/** Returns minutes since midnight for "HH:MM". */
function clockMinutes(value) {
  const v = String(value ?? "");
  const m = TIME_RE.exec(v);
  if (!m) fail(400, "INVALID_TIME", "Start time must be HH:MM", { field: "startTime" });
  return Number(m[1]) * 60 + Number(m[2]);
}

function duration(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 5 || n > 480) {
    fail(400, "INVALID_DURATION", "Duration must be between 5 and 480 minutes", { field: "durationMinutes" });
  }
  return n;
}

/** Validate a full appointment payload (used by create and edit). */
function appointmentInput(body) {
  const date = isoDate(body.date);
  const startTime = String(body.startTime ?? "");
  const startMinutes = clockMinutes(startTime);
  return {
    doctorId: text(body.doctorId, "doctorId", 60),
    patientId: text(body.patientId, "patientId", 60),
    date,
    startTime,
    startMinutes,
    durationMinutes: duration(body.durationMinutes),
    type: oneOf(body.type, APPOINTMENT_TYPES, "type", "INVALID_TYPE"),
    status: oneOf(body.status, APPOINTMENT_STATUSES, "status", "INVALID_STATUS"),
    note: optionalText(body.note, "note", 1000),
  };
}

module.exports = {
  ROLES,
  APPOINTMENT_TYPES,
  APPOINTMENT_STATUSES,
  ROLES_NEEDING_DOCTOR,
  text,
  optionalText,
  oneOf,
  isoDate,
  clockMinutes,
  duration,
  appointmentInput,
};
