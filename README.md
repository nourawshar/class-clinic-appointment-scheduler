# Class Clinic — Appointment Scheduler

Daily appointment schedule for the clinic: one card per doctor, appointments
with patient, time, expected duration, type and status. Role-based access,
English / Turkish switch, works on phones and PCs.

Stack: **Node.js + Express + Prisma + PostgreSQL** (server), **React + Vite** (client).

## Roles

| Role | Schedule | Add appointments | Edit appointments | Delete appointments | Change status | Patients | Users & doctors | Activity log |
|---|---|---|---|---|---|---|---|---|
| admin | all doctors | yes | yes | yes | yes | yes | yes | yes |
| coordinator | all doctors | yes | yes | yes | yes | yes | no | no |
| doctor | own schedule | yes (own) | yes (own, no doctor change) | no | yes (own) | no | no | no |
| assistant | own doctor's schedule | yes (own doctor) | yes (own doctor, no doctor change) | no | yes (own doctor) | no | no | no |
| translator | all doctors | no | no | no | no | no | no | no |
| viewer | all doctors | no | no | no | no | no | no | no |

Every create, edit, delete, status change and sign-in is written to the activity log,
including who did it and which fields changed.

Doctor and assistant accounts are linked to the doctor they work with.
Doctors, assistants, coordinators and admins can create a patient from the booking
form with **+ New patient** (name, surname, optional protocol number). The
Patients page itself stays admin/coordinator only.
Accounts are disabled, not deleted, so the activity log stays readable.

## Set up on Windows

You need Node.js 20+ and PostgreSQL 14+ running locally.

1. In **pgAdmin** (or `psql`), create an empty database named `classcalender`.
2. Copy `server/.env.example` to `server/.env` and set `DATABASE_URL` and `SESSION_SECRET`:
   ```
   DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/classcalender?schema=public
   SESSION_SECRET=any-long-random-text
   PORT=4000
   ```
   Keep this line without spaces around `=`. The file is git-ignored; never commit it.
3. In a terminal inside `server`:
   ```
   npm install
   npx prisma db push
   npm run seed
   npm run dev
   ```
   `seed` creates the first admin: username `admin`, password `admin123`
   (or `SEED_ADMIN_PASSWORD` if you set it). Change it after the first sign-in.
4. In a second terminal inside `client`:
   ```
   npm install
   npm run dev
   ```
5. Open http://localhost:3000 and sign in as `admin`.

Then, as admin: add doctors (Users & doctors → Doctors), create the coordinator
account, create doctor and assistant accounts (each linked to a doctor), and
add patients (Patients). The coordinator can then book appointments.

## Tests

With the server running (`npm run dev` in `server`), in a third terminal:

```
cd server
npm test
```

The tests sign in as admin, use records marked `ZZ-TEST`, and clean them up at
the end. Run them against a development database, not live clinic data.

## Project layout

```
server/
  prisma/schema.prisma      database tables
  src/index.js              Express app, session, error handling
  src/routes/               one file per area (auth, doctors, patients, users, appointments, audit)
  src/middleware/auth.js    sign-in check and role checks
  src/utils/validate.js     input rules (dates, times, durations, enums)
  src/seed.js               creates the first admin account
  test/api.test.js          API tests for the role and business rules
client/
  src/pages/                Schedule, Patients, Users & doctors, Activity log, Login
  src/components/           appointment dialog, top bar, language switch
  src/i18n.jsx              all English and Turkish text
  src/index.css             styles (mobile first)
```

## Notes

- Sessions are kept in memory: restarting the server signs everyone out.
  Fine for one clinic PC; for a server deployment, add a persistent session store.
- Appointment conflicts: a doctor cannot have two overlapping appointments on the
  same day. Canceled appointments do not block a time slot.
- Patient data: only the patient's name is stored. Keep the database on a machine
  you control and follow KVKK rules for health data.
