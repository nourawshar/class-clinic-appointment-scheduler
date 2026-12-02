// Role rules, mirrored from the server. The server is the real enforcement;
// these only decide what the screen shows.
const MANAGE = ["admin", "coordinator"];
const CAN_CREATE_EDIT_APPT = ["admin", "coordinator", "doctor", "assistant"];
const CAN_DELETE_APPT = ["admin", "coordinator"];
const STATUS_CHANGERS = ["admin", "coordinator", "doctor", "assistant"];
const ALL_ROLES = ["admin", "coordinator", "doctor", "assistant", "translator", "viewer"];

export const canSee = {
  schedule: (role) => ALL_ROLES.includes(role),
  patients: (role) => MANAGE.includes(role),
  staff: (role) => role === "admin",
  audit: (role) => role === "admin",
};

export const can = {
  // Create or edit an appointment (assistants: own doctor only, no delete).
  manageAppointments: (role) => CAN_CREATE_EDIT_APPT.includes(role),
  deleteAppointments: (role) => CAN_DELETE_APPT.includes(role),
  changeStatus: (role) => STATUS_CHANGERS.includes(role),
  managePatients: (role) => MANAGE.includes(role),
  // Create a patient from the booking form: everyone who can book.
  quickAddPatient: (role) => ["admin", "coordinator", "doctor", "assistant"].includes(role),
  scopedToOwnDoctor: (role) => role === "doctor" || role === "assistant",
};

export const ROLES = ALL_ROLES;
export const ROLES_NEEDING_DOCTOR = ["doctor", "assistant"];
export const APPOINTMENT_TYPES = ["randevu", "muayene", "tedavi", "cerrahi", "prova", "implant"];
export const APPOINTMENT_STATUSES = [
  "pending", "canceled", "confirmed", "arrived", "completed",
  "notAttended", "inTreatment", "postponed", "notReached",
];
