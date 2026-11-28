// Role rules, mirrored from the server. The server is the real enforcement;
// these only decide what the screen shows.
const MANAGE = ["admin", "coordinator"];
const STATUS_CHANGERS = ["admin", "coordinator", "doctor", "assistant"];

export const canSee = {
  schedule: (role) => ["admin", "coordinator", "doctor", "assistant", "translator"].includes(role),
  patients: (role) => MANAGE.includes(role),
  staff: (role) => role === "admin",
  audit: (role) => role === "admin",
};

export const can = {
  manageAppointments: (role) => MANAGE.includes(role),
  changeStatus: (role) => STATUS_CHANGERS.includes(role),
  managePatients: (role) => MANAGE.includes(role),
  scopedToOwnDoctor: (role) => role === "doctor" || role === "assistant",
};

export const ROLES = ["admin", "coordinator", "doctor", "assistant", "translator"];
export const ROLES_NEEDING_DOCTOR = ["doctor", "assistant"];
export const APPOINTMENT_TYPES = ["randevu", "muayene", "tedavi", "cerrahi", "prova", "implant"];
export const APPOINTMENT_STATUSES = [
  "pending", "canceled", "confirmed", "arrived", "completed",
  "notAttended", "inTreatment", "postponed", "notReached",
];
