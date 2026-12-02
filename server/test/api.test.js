// API tests for the role rules and business rules.
// Run the server first (npm run dev), then: npm test
// Uses the admin account (TEST_ADMIN_PASSWORD, default admin123).
// Every record the tests create is named with the marker "ZZ-TEST" and is
// removed at the end (appointments and patients deleted, accounts and doctors
// disabled). Still, point this at a development database, not live clinic data.
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");

const BASE = process.env.API_URL || "http://localhost:4000/api";
const ADMIN_PASSWORD = process.env.TEST_ADMIN_PASSWORD || "admin123";
const RUN = `${Date.now().toString(36)}`;
const MARK = "ZZ-TEST";

/** Minimal cookie-aware client: one per signed-in user. */
function client() {
  let cookie = "";
  const call = async (method, path, body) => {
    const res = await fetch(BASE + path, {
      method,
      headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    let data = null;
    try { data = await res.json(); } catch { /* empty body */ }
    return { status: res.status, data };
  };
  return {
    get: (p) => call("GET", p),
    post: (p, b) => call("POST", p, b ?? {}),
    put: (p, b) => call("PUT", p, b ?? {}),
    patch: (p, b) => call("PATCH", p, b ?? {}),
    del: (p) => call("DELETE", p),
    login: (username, password) => call("POST", "/login", { username, password }),
  };
}

const admin = client();
const ctx = {};
const DAY = "2031-03-10";

before(async () => {
  const r = await admin.login("admin", ADMIN_PASSWORD);
  assert.equal(r.status, 200, "admin must be able to sign in (run npm run seed first)");

  ctx.docA = (await admin.post("/doctors", { firstName: "Test", lastName: `DocA ${MARK}${RUN}` })).data.doctor;
  ctx.docB = (await admin.post("/doctors", { firstName: "Test", lastName: `DocB ${MARK}${RUN}` })).data.doctor;

  const mk = async (username, role, doctorId) =>
    admin.post("/users", { username, password: "secret123", firstName: "T", lastName: role, role, doctorId });
  ctx.users = {
    coordinator: `zzcoord${RUN}`,
    doctor: `zzdra${RUN}`,
    assistant: `zzasa${RUN}`,
    translator: `zztr${RUN}`,
    viewer: `zzvw${RUN}`,
  };
  assert.equal((await mk(ctx.users.coordinator, "coordinator")).status, 201);
  assert.equal((await mk(ctx.users.doctor, "doctor", ctx.docA.id)).status, 201);
  assert.equal((await mk(ctx.users.assistant, "assistant", ctx.docA.id)).status, 201);
  assert.equal((await mk(ctx.users.translator, "translator")).status, 201);
  assert.equal((await mk(ctx.users.viewer, "viewer")).status, 201);

  ctx.coord = client(); assert.equal((await ctx.coord.login(ctx.users.coordinator, "secret123")).status, 200);
  ctx.doctor = client(); assert.equal((await ctx.doctor.login(ctx.users.doctor, "secret123")).status, 200);
  ctx.assistant = client(); assert.equal((await ctx.assistant.login(ctx.users.assistant, "secret123")).status, 200);
  ctx.translator = client(); assert.equal((await ctx.translator.login(ctx.users.translator, "secret123")).status, 200);
  ctx.viewer = client(); assert.equal((await ctx.viewer.login(ctx.users.viewer, "secret123")).status, 200);

  ctx.patient = (await ctx.coord.post("/patients", { name: `${MARK} Patient ${RUN}`, lastName: "Tester" })).data.patient;
});

test("health reports the database as connected", async () => {
  const r = await client().get("/health");
  assert.equal(r.status, 200);
  assert.equal(r.data.database, "connected");
});

test("wrong password is rejected with a code", async () => {
  const r = await client().login("admin", "definitely-wrong");
  assert.equal(r.status, 401);
  assert.equal(r.data.code, "INVALID_CREDENTIALS");
});

test("protected routes need a session", async () => {
  const r = await client().get(`/appointments?date=${DAY}`);
  assert.equal(r.status, 401);
  assert.equal(r.data.code, "UNAUTHENTICATED");
});

test("patients: coordinator can add and list; doctor cannot list but can quick-add", async () => {
  assert.equal((await ctx.coord.post("/patients", { name: `  ${MARK}   New   Person ${RUN} `, lastName: "Tester" })).status, 201);
  const list = await ctx.coord.get(`/patients?q=${encodeURIComponent(MARK + " ")}`);
  assert.equal(list.status, 200);
  assert.ok(list.data.patients.some((p) => p.name.includes(MARK)));
  // doctors cannot list patients, but may quick-add one while booking
  assert.equal((await ctx.doctor.get("/patients")).status, 403);
  assert.equal((await ctx.doctor.post("/patients", { name: `${MARK} QuickDoc ${RUN}`, lastName: "Add" })).status, 201);
});

test("appointments: coordinator creates; overlap on same doctor is a conflict", async () => {
  const first = await ctx.coord.post("/appointments", {
    doctorId: ctx.docA.id, patientId: ctx.patient.id, date: DAY, startTime: "09:00",
    durationMinutes: 60, type: "tedavi", status: "confirmed", note: "",
  });
  assert.equal(first.status, 201);
  assert.equal(first.data.appointment.startMinutes, 540);

  const clash = await ctx.coord.post("/appointments", {
    doctorId: ctx.docA.id, patientId: ctx.patient.id, date: DAY, startTime: "09:30",
    durationMinutes: 30, type: "muayene", status: "pending", note: "",
  });
  assert.equal(clash.status, 409);
  assert.equal(clash.data.code, "TIME_CONFLICT");
});

test("appointments: same time with another doctor is allowed", async () => {
  const r = await ctx.coord.post("/appointments", {
    doctorId: ctx.docB.id, patientId: ctx.patient.id, date: DAY, startTime: "09:00",
    durationMinutes: 30, type: "randevu", status: "pending", note: "",
  });
  assert.equal(r.status, 201);
});

test("appointments: invalid input gives specific codes", async () => {
  const base = { doctorId: ctx.docA.id, patientId: ctx.patient.id, date: DAY, startTime: "11:00", durationMinutes: 30, type: "randevu", status: "pending" };
  assert.equal((await ctx.coord.post("/appointments", { ...base, type: "bogus" })).data.code, "INVALID_TYPE");
  assert.equal((await ctx.coord.post("/appointments", { ...base, status: "bogus" })).data.code, "INVALID_STATUS");
  assert.equal((await ctx.coord.post("/appointments", { ...base, startTime: "25:00" })).data.code, "INVALID_TIME");
  assert.equal((await ctx.coord.post("/appointments", { ...base, date: "2031-02-30" })).data.code, "INVALID_DATE");
  assert.equal((await ctx.coord.post("/appointments", { ...base, durationMinutes: 2 })).data.code, "INVALID_DURATION");
  assert.equal((await ctx.coord.post("/appointments", { ...base, patientId: "" })).data.code, "REQUIRED_FIELD");
});

test("appointments: a nonexistent patient is rejected", async () => {
  const r = await ctx.coord.post("/appointments", {
    doctorId: ctx.docA.id, patientId: "does-not-exist", date: DAY, startTime: "13:00",
    durationMinutes: 30, type: "randevu", status: "pending",
  });
  assert.equal(r.status, 400);
  assert.equal(r.data.code, "PATIENT_INVALID");
});

test("schedule: doctor and assistant see only their own doctor", async () => {
  const doc = await ctx.doctor.get(`/appointments?date=${DAY}`);
  assert.equal(doc.status, 200);
  assert.ok(doc.data.appointments.length >= 1);
  assert.ok(doc.data.appointments.every((a) => a.doctorId === ctx.docA.id));
  const asst = await ctx.assistant.get(`/appointments?date=${DAY}`);
  assert.ok(asst.data.appointments.every((a) => a.doctorId === ctx.docA.id));
});

test("schedule: translator and coordinator see all doctors", async () => {
  const t = await ctx.translator.get(`/appointments?date=${DAY}`);
  assert.ok(new Set(t.data.appointments.map((a) => a.doctorId)).size >= 2);
  const c = await ctx.coord.get(`/appointments?date=${DAY}`);
  assert.ok(c.data.appointments.length >= 2);
});

test("status: doctor changes own appointment, not another doctor's", async () => {
  const own = (await ctx.doctor.get(`/appointments?date=${DAY}`)).data.appointments[0];
  const ok = await ctx.doctor.patch(`/appointments/${own.id}/status`, { status: "arrived" });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.appointment.status, "arrived");

  const other = (await ctx.coord.get(`/appointments?date=${DAY}`)).data.appointments.find((a) => a.doctorId === ctx.docB.id);
  const denied = await ctx.doctor.patch(`/appointments/${other.id}/status`, { status: "completed" });
  assert.equal(denied.status, 403);
});

test("status: translator is read-only", async () => {
  const any = (await ctx.coord.get(`/appointments?date=${DAY}`)).data.appointments[0];
  assert.equal((await ctx.translator.patch(`/appointments/${any.id}/status`, { status: "completed" })).status, 403);
  assert.equal((await ctx.translator.post("/appointments", {})).status, 403);
  assert.equal((await ctx.translator.del(`/appointments/${any.id}`)).status, 403);
});

test("status: every status value is accepted", async () => {
  const any = (await ctx.coord.get(`/appointments?date=${DAY}`)).data.appointments.find((a) => a.doctorId === ctx.docB.id);
  for (const s of ["pending", "canceled", "confirmed", "arrived", "completed", "notAttended", "inTreatment", "postponed", "notReached"]) {
    const r = await ctx.coord.patch(`/appointments/${any.id}/status`, { status: s });
    assert.equal(r.status, 200, `status ${s}`);
  }
});

test("appointments: edit keeps the conflict rule", async () => {
  const list = (await ctx.coord.get(`/appointments?date=${DAY}`)).data.appointments;
  const a = list.find((x) => x.doctorId === ctx.docA.id);
  const r = await ctx.coord.put(`/appointments/${a.id}`, {
    doctorId: ctx.docA.id, patientId: ctx.patient.id, date: DAY, startTime: a.startTime,
    durationMinutes: 45, type: a.type, status: a.status, note: "edited",
  });
  assert.equal(r.status, 200);
  assert.equal(r.data.appointment.note, "edited");
});

test("users: admin creates; duplicate username is rejected; doctor role needs a doctor", async () => {
  const dup = await admin.post("/users", { username: ctx.users.coordinator, password: "secret123", firstName: "A", lastName: "B", role: "coordinator" });
  assert.equal(dup.status, 409);
  assert.equal(dup.data.code, "USERNAME_TAKEN");
  const noDoc = await admin.post("/users", { username: `zznodoc${RUN}`, password: "secret123", firstName: "A", lastName: "B", role: "doctor" });
  assert.equal(noDoc.data.code, "DOCTOR_REQUIRED");
  const short = await admin.post("/users", { username: `zzshort${RUN}`, password: "123", firstName: "A", lastName: "B", role: "translator" });
  assert.equal(short.data.code, "PASSWORD_TOO_SHORT");
});

test("users: non-admin cannot manage users", async () => {
  assert.equal((await ctx.coord.get("/users")).status, 403);
  assert.equal((await ctx.doctor.post("/users", {})).status, 403);
});

test("users: deactivating a user revokes their session immediately", async () => {
  const users = (await admin.get("/users")).data.users;
  const target = users.find((u) => u.username === ctx.users.translator);
  const off = await admin.put(`/users/${target.id}`, { isActive: false });
  assert.equal(off.status, 200);
  assert.equal((await ctx.translator.get(`/appointments?date=${DAY}`)).status, 401);
  assert.equal((await ctx.translator.login(ctx.users.translator, "secret123")).status, 403);
  await admin.put(`/users/${target.id}`, { isActive: true });
});

test("doctors: only admin can add or deactivate", async () => {
  assert.equal((await ctx.coord.post("/doctors", { firstName: "X", lastName: "Y" })).status, 403);
  const off = await admin.put(`/doctors/${ctx.docB.id}`, { firstName: "Test", lastName: `DocB ${MARK}${RUN}`, isActive: false });
  assert.equal(off.data.doctor.isActive, false);
  const r = await ctx.coord.post("/appointments", {
    doctorId: ctx.docB.id, patientId: ctx.patient.id, date: DAY, startTime: "16:00",
    durationMinutes: 30, type: "randevu", status: "pending",
  });
  assert.equal(r.data.code, "DOCTOR_INVALID");
  await admin.put(`/doctors/${ctx.docB.id}`, { firstName: "Test", lastName: `DocB ${MARK}${RUN}`, isActive: true });
});

test("patients: cannot delete a patient who has appointments", async () => {
  const r = await ctx.coord.del(`/patients/${ctx.patient.id}`);
  assert.equal(r.status, 409);
  assert.equal(r.data.code, "PATIENT_HAS_APPOINTMENTS");
});

test("delete: coordinator removes an appointment", async () => {
  const list = (await ctx.coord.get(`/appointments?date=${DAY}`)).data.appointments;
  const r = await ctx.coord.del(`/appointments/${list[0].id}`);
  assert.equal(r.status, 200);
});

test("audit: admin sees the trail; others cannot", async () => {
  const r = await admin.get("/audit?limit=50");
  assert.equal(r.status, 200);
  const types = new Set(r.data.logs.map((l) => `${l.action}:${l.entityType}`));
  assert.ok(types.has("create:Appointment"));
  assert.ok(types.has("statusChange:Appointment"));
  assert.equal((await ctx.coord.get("/audit")).status, 403);
});

test("search: a date range returns the same day when from equals to", async () => {
  const byDay = (await ctx.coord.get(`/appointments?date=${DAY}`)).data.appointments.length;
  const byRange = (await ctx.coord.get(`/appointments?from=${DAY}&to=${DAY}`)).data.appointments.length;
  assert.equal(byRange, byDay);
});

test("search: from after to, and ranges over a year, are rejected", async () => {
  assert.equal((await ctx.coord.get("/appointments?from=2031-03-12&to=2031-03-10")).data.code, "INVALID_RANGE");
  assert.equal((await ctx.coord.get("/appointments?from=2030-01-01&to=2032-01-01")).data.code, "RANGE_TOO_LARGE");
});

test("search: patient name filter is case-insensitive and partial", async () => {
  const hit = await ctx.coord.get(`/appointments?date=${DAY}&patient=${encodeURIComponent(MARK.toLowerCase())}`);
  assert.equal(hit.status, 200);
  assert.ok(hit.data.appointments.length >= 1);
  assert.ok(hit.data.appointments.every((a) => a.patient.name.includes(MARK)));
  const miss = await ctx.coord.get(`/appointments?date=${DAY}&patient=no-such-person-xyz`);
  assert.equal(miss.data.appointments.length, 0);
});

test("search: status and type filters return only matching rows", async () => {
  const pending = await ctx.coord.get(`/appointments?date=${DAY}&status=pending`);
  assert.ok(pending.data.appointments.every((a) => a.status === "pending"));
  const trial = await ctx.coord.get(`/appointments?date=${DAY}&type=prova`);
  assert.ok(trial.data.appointments.every((a) => a.type === "prova"));
  assert.equal((await ctx.coord.get(`/appointments?date=${DAY}&type=nope`)).data.code, "INVALID_TYPE");
});

test("search: time window keeps only appointments that overlap it", async () => {
  const from = 9 * 60 + 30; // 09:30
  const to = 10 * 60;       // 10:00
  const r = await ctx.coord.get(`/appointments?date=${DAY}&timeFrom=09:30&timeTo=10:00`);
  assert.equal(r.status, 200);
  for (const a of r.data.appointments) {
    assert.ok(a.startMinutes + a.durationMinutes > from, "ends after window start");
    assert.ok(a.startMinutes < to, "starts before window end");
  }
});

test("search: a doctor filter cannot widen what a doctor account sees", async () => {
  const r = await ctx.doctor.get(`/appointments?date=${DAY}&doctorId=${ctx.docB.id}`);
  assert.equal(r.status, 200);
  assert.equal(r.data.appointments.length, 0);
});

test("history: summary matches the visits, and no-shows are counted", async () => {
  const list = (await ctx.coord.get(`/appointments?date=${DAY}`)).data.appointments;
  const mine = list.find((a) => a.patient.id === ctx.patient.id);
  assert.ok(mine, "test patient has a visit on the test day");
  const set = await ctx.coord.patch(`/appointments/${mine.id}/status`, { status: "notAttended" });
  assert.equal(set.status, 200);

  const r = await ctx.coord.get(`/patients/${ctx.patient.id}/history?today=2031-01-01`);
  assert.equal(r.status, 200);
  assert.equal(r.data.patient.id, ctx.patient.id);
  const { summary, appointments } = r.data;
  assert.equal(summary.total, appointments.length);
  assert.equal(summary.upcoming + summary.past, summary.total - summary.canceled);
  assert.ok(summary.noShow >= 1);
  assert.ok(appointments.every((a) => a.patientId === ctx.patient.id));
  // today is 2031-01-01, so the 2031-03-10 visit is upcoming
  assert.ok(summary.upcoming >= 1);
});

test("history: unknown patient is 404; doctor accounts cannot read history", async () => {
  assert.equal((await ctx.coord.get("/patients/does-not-exist/history")).status, 404);
  assert.equal((await ctx.doctor.get(`/patients/${ctx.patient.id}/history`)).status, 403);
});

test("patients: surname is required when adding a patient", async () => {
  const r = await ctx.coord.post("/patients", { name: `${MARK} NoSurname ${RUN}` });
  assert.equal(r.status, 400);
  assert.equal(r.data.code, "REQUIRED_FIELD");
  assert.equal(r.data.field, "lastName");
});

test("patients: protocol number is unique and optional", async () => {
  const proto = `PRT-${RUN}`;
  const first = await ctx.coord.post("/patients", { name: `${MARK} Proto A ${RUN}`, lastName: "One", protocolNo: ` ${proto} ` });
  assert.equal(first.status, 201);
  assert.equal(first.data.patient.protocolNo, proto);
  const dup = await ctx.coord.post("/patients", { name: `${MARK} Proto B ${RUN}`, lastName: "Two", protocolNo: proto });
  assert.equal(dup.status, 409);
  assert.equal(dup.data.code, "PROTOCOL_TAKEN");
  const noProto = await ctx.coord.post("/patients", { name: `${MARK} NoProto ${RUN}`, lastName: "Three" });
  assert.equal(noProto.status, 201);
  assert.equal(noProto.data.patient.protocolNo, null);
  // editing a patient to keep their own protocol is fine
  const keep = await ctx.coord.put(`/patients/${first.data.patient.id}`, { name: `${MARK} Proto A ${RUN}`, lastName: "One", protocolNo: proto });
  assert.equal(keep.status, 200);
});

test("patients: search matches name, surname and protocol; every word must match", async () => {
  const proto = `SRCH-${RUN}`;
  await ctx.coord.post("/patients", { name: `${MARK} Layla ${RUN}`, lastName: "Kaya", protocolNo: proto });
  const bySurname = await ctx.coord.get(`/patients?q=${encodeURIComponent("kaya " + MARK)}`);
  assert.ok(bySurname.data.patients.some((p) => p.protocolNo === proto));
  const byProtocol = await ctx.coord.get(`/patients?q=${encodeURIComponent(proto)}`);
  assert.equal(byProtocol.data.patients.length, 1);
  const mismatch = await ctx.coord.get(`/patients?q=${encodeURIComponent("kaya zzz-nomatch")}`);
  assert.equal(mismatch.data.patients.length, 0);
});

test("schedule: filters by surname words and by protocol number", async () => {
  const proto = `FLT-${RUN}`;
  const made = await ctx.coord.post("/patients", { name: `${MARK} Omar ${RUN}`, lastName: "Hadid", protocolNo: proto });
  const booked = await ctx.coord.post("/appointments", {
    doctorId: ctx.docA.id, patientId: made.data.patient.id, date: DAY, startTime: "15:00",
    durationMinutes: 30, type: "randevu", status: "pending",
  });
  assert.equal(booked.status, 201);
  const bySurname = await ctx.coord.get(`/appointments?date=${DAY}&patient=${encodeURIComponent("omar hadid")}`);
  assert.ok(bySurname.data.appointments.some((a) => a.id === booked.data.appointment.id));
  const byProto = await ctx.coord.get(`/appointments?date=${DAY}&protocol=${encodeURIComponent(proto)}`);
  assert.equal(byProto.data.appointments.length, 1);
  assert.equal(byProto.data.appointments[0].patient.protocolNo, proto);
});

test("viewer: reads the schedule, cannot change anything", async () => {
  const booked = await ctx.coord.post("/appointments", {
    doctorId: ctx.docA.id, patientId: ctx.patient.id, date: DAY, startTime: "12:00",
    durationMinutes: 30, type: "randevu", status: "pending",
  });
  assert.equal(booked.status, 201);
  const id = booked.data.appointment.id;

  const list = await ctx.viewer.get(`/appointments?date=${DAY}`);
  assert.equal(list.status, 200);
  assert.ok(list.data.appointments.length > 0);

  const body = {
    doctorId: ctx.docA.id, patientId: ctx.patient.id, date: DAY, startTime: "13:00",
    durationMinutes: 30, type: "randevu", status: "pending",
  };
  const create = await ctx.viewer.post("/appointments", body);
  assert.equal(create.status, 403);
  assert.equal(create.data.code, "FORBIDDEN");
  assert.equal((await ctx.viewer.put(`/appointments/${id}`, body)).status, 403);
  assert.equal((await ctx.viewer.patch(`/appointments/${id}/status`, { status: "confirmed" })).status, 403);
  assert.equal((await ctx.viewer.del(`/appointments/${id}`)).status, 403);
  assert.equal((await ctx.viewer.get("/patients")).status, 403);
  assert.equal((await ctx.viewer.get("/users")).status, 403);
  assert.equal((await ctx.viewer.get("/audit")).status, 403);
});

test("assistant: books and reschedules for their own doctor; cannot delete or change doctor", async () => {
  const body = {
    doctorId: ctx.docA.id, patientId: ctx.patient.id, date: DAY, startTime: "17:00",
    durationMinutes: 30, type: "randevu", status: "pending", note: "assistant booking",
  };
  const created = await ctx.assistant.post("/appointments", body);
  assert.equal(created.status, 201);
  const id = created.data.appointment.id;

  // another doctor is out of scope
  const other = await ctx.assistant.post("/appointments", { ...body, doctorId: ctx.docB.id });
  assert.equal(other.status, 403);
  assert.equal(other.data.code, "DOCTOR_SCOPE");

  // reschedule: time and date are editable
  const moved = await ctx.assistant.put(`/appointments/${id}`, { ...body, startTime: "18:00" });
  assert.equal(moved.status, 200);
  assert.equal(moved.data.appointment.startTime, "18:00");

  // but not to another doctor
  const movedDoctor = await ctx.assistant.put(`/appointments/${id}`, { ...body, startTime: "18:00", doctorId: ctx.docB.id });
  assert.equal(movedDoctor.status, 403);
  assert.equal(movedDoctor.data.code, "DOCTOR_SCOPE");

  // delete is not allowed
  assert.equal((await ctx.assistant.del(`/appointments/${id}`)).status, 403);

  // the audit log shows who did what
  const logs = (await admin.get("/audit?limit=100")).data.logs;
  const mine = logs.filter((l) => l.user && l.user.username === ctx.users.assistant);
  assert.ok(mine.some((l) => l.action === "create" && l.entityId === id), "create is logged");
  const edit = mine.find((l) => l.action === "update" && l.entityId === id);
  assert.ok(edit, "edit is logged");
  assert.match(JSON.stringify(edit.details), /18:00/);
});

test("doctor: books and reschedules for their own doctor; cannot delete or change doctor", async () => {
  const body = {
    doctorId: ctx.docA.id, patientId: ctx.patient.id, date: DAY, startTime: "19:00",
    durationMinutes: 30, type: "muayene", status: "pending", note: "doctor booking",
  };
  const created = await ctx.doctor.post("/appointments", body);
  assert.equal(created.status, 201);
  const id = created.data.appointment.id;

  const other = await ctx.doctor.post("/appointments", { ...body, doctorId: ctx.docB.id });
  assert.equal(other.status, 403);
  assert.equal(other.data.code, "DOCTOR_SCOPE");

  const moved = await ctx.doctor.put(`/appointments/${id}`, { ...body, startTime: "19:30" });
  assert.equal(moved.status, 200);
  assert.equal(moved.data.appointment.startTime, "19:30");

  assert.equal((await ctx.doctor.put(`/appointments/${id}`, { ...body, doctorId: ctx.docB.id })).status, 403);
  assert.equal((await ctx.doctor.del(`/appointments/${id}`)).status, 403);
});

test("patients: booking roles can read the picker list, not the full patient list", async () => {
  const opts = await ctx.doctor.get("/patients/options");
  assert.equal(opts.status, 200);
  assert.ok(opts.data.patients.some((p) => p.id === ctx.patient.id));
  assert.deepEqual(Object.keys(opts.data.patients[0]).sort(), ["id", "lastName", "name", "protocolNo"]);
  assert.equal((await ctx.doctor.get("/patients")).status, 403);
  assert.equal((await ctx.assistant.get("/patients/options")).status, 200);
  assert.equal((await ctx.viewer.get("/patients/options")).status, 403);
});

test("patients: booking roles can quick-add a patient, viewers cannot", async () => {
  const byDoctor = await ctx.doctor.post("/patients", { name: `${MARK} Quick`, lastName: "Add", protocolNo: `QA-${RUN}` });
  assert.equal(byDoctor.status, 201);
  assert.equal(byDoctor.data.patient.protocolNo, `QA-${RUN}`);
  const byAssistant = await ctx.assistant.post("/patients", { name: `${MARK} QuickB`, lastName: "Add" });
  assert.equal(byAssistant.status, 201);
  const dup = await ctx.doctor.post("/patients", { name: `${MARK} Dup`, lastName: "Add", protocolNo: `QA-${RUN}` });
  assert.equal(dup.status, 409);
  assert.equal(dup.data.code, "PROTOCOL_TAKEN");
  assert.equal((await ctx.viewer.post("/patients", { name: `${MARK} NoViewer ${RUN}`, lastName: "Add" })).status, 403);
  await ctx.translator.login(ctx.users.translator, "secret123");
  assert.equal((await ctx.translator.post("/patients", { name: `${MARK} NoTrans ${RUN}`, lastName: "Add" })).status, 403);
});

after(async () => {
  // 1. appointments created on the test day that involve test data
  const day = (await admin.get(`/appointments?date=${DAY}`)).data?.appointments || [];
  for (const a of day) {
    if (a.patient.name.includes(MARK) || a.doctor.lastName.includes(MARK)) {
      await admin.del(`/appointments/${a.id}`);
    }
  }
  // 2. test patients (allowed once their appointments are gone)
  const patients = (await admin.get("/patients")).data?.patients || [];
  for (const p of patients.filter((x) => x.name.includes(MARK))) {
    await admin.del(`/patients/${p.id}`);
  }
  // 3. test accounts and doctors are disabled (they cannot be hard-deleted)
  const users = (await admin.get("/users")).data?.users || [];
  for (const u of users.filter((x) => x.username.startsWith("zz") && x.isActive)) {
    await admin.put(`/users/${u.id}`, { isActive: false });
  }
  for (const d of [ctx.docA, ctx.docB].filter(Boolean)) {
    await admin.put(`/doctors/${d.id}`, { firstName: d.firstName, lastName: d.lastName, isActive: false });
  }
});
