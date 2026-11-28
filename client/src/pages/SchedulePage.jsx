// Daily schedule: one card per doctor, with that day's appointments.
import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../api.js";
import { useI18n, errorMessage } from "../i18n.jsx";
import { useAuth } from "../auth.jsx";
import { useToast, Spinner, ErrorBanner, Empty } from "../ui.jsx";
import { can, APPOINTMENT_STATUSES } from "../permissions.js";
import { todayISO, addDaysISO, formatDay, addMinutes, fullName, initials, dateLocaleOf } from "../format.js";
import AppointmentModal from "../components/AppointmentModal.jsx";

export default function SchedulePage() {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const { toast } = useToast();
  const dateLocale = dateLocaleOf(locale);

  const [date, setDate] = useState(todayISO());
  const [appointments, setAppointments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [a, d] = await Promise.all([api.appointments(date), api.doctors()]);
      setAppointments(a.appointments);
      setDoctors(d.doctors);
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setLoading(false);
    }
  }, [date, t]);

  useEffect(() => {
    load();
  }, [load]);

  const groups = useMemo(() => {
    const scoped = can.scopedToOwnDoctor(user.role);
    const visible = scoped ? doctors.filter((d) => d.id === user.doctorId) : doctors;
    const map = new Map();
    for (const d of visible) map.set(d.id, { doctor: d, items: [] });
    for (const a of appointments) {
      if (!map.has(a.doctorId)) map.set(a.doctorId, { doctor: a.doctor, items: [] });
      map.get(a.doctorId).items.push(a);
    }
    return [...map.values()];
  }, [appointments, doctors, user]);

  const changeStatus = async (appt, status) => {
    try {
      const r = await api.setAppointmentStatus(appt.id, status);
      setAppointments((list) => list.map((x) => (x.id === appt.id ? r.appointment : x)));
      toast(t("appt.statusSaved"), "success");
    } catch (err) {
      toast(errorMessage(err, t), "error");
    }
  };

  const canStatus = can.changeStatus(user.role);
  const canCreate = can.manageAppointments(user.role);

  return (
    <section className="page">
      <div className="page__head">
        <div>
          <h1>{formatDay(date, dateLocale)}</h1>
          <p className="muted">{t("schedule.count", { n: appointments.length })}</p>
        </div>
        {canCreate && (
          <button type="button" className="btn btn--primary" onClick={() => setDialog({ mode: "new" })}>
            + {t("schedule.new")}
          </button>
        )}
      </div>

      <div className="daybar">
        <button type="button" className="btn btn--ghost" onClick={() => setDate((d) => addDaysISO(d, -1))}>
          ‹ {t("day.prev")}
        </button>
        <input
          className="input input--date"
          type="date"
          value={date}
          aria-label={t("day.pick")}
          onChange={(e) => e.target.value && setDate(e.target.value)}
        />
        <button type="button" className="btn btn--ghost" onClick={() => setDate((d) => addDaysISO(d, 1))}>
          {t("day.next")} ›
        </button>
        <button type="button" className="btn btn--ghost" onClick={() => setDate(todayISO())}>
          {t("day.today")}
        </button>
      </div>

      <ErrorBanner message={error} />

      {loading ? (
        <div className="center"><Spinner /></div>
      ) : groups.length === 0 ? (
        <Empty>{t("schedule.noDoctors")}</Empty>
      ) : (
        <div className="doctor-grid">
          {groups.map((g) => (
            <article key={g.doctor.id} className="doctor-card">
              <header className="doctor-card__head">
                <span className="avatar" aria-hidden="true">{initials(g.doctor)}</span>
                <div>
                  <h2>{fullName(g.doctor)}</h2>
                  <p className="muted">{g.items.length ? t("schedule.count", { n: g.items.length }) : t("schedule.none")}</p>
                </div>
              </header>
              {g.items.length > 0 && (
                <ul className="appt-list">
                  {g.items.map((a) => (
                    <li key={a.id} className="appt">
                      <button type="button" className="appt__main" onClick={() => setDialog({ mode: canCreate ? "edit" : "view", appointment: a })}>
                        <span className="appt__time">
                          {a.startTime}–{addMinutes(a.startTime, a.durationMinutes)}
                        </span>
                        <span className="appt__patient">{a.patient.name}</span>
                        <span className="appt__meta">
                          <span className={`tag tag--${a.type}`}>{t(`type.${a.type}`)}</span>
                          <span className="muted">{a.durationMinutes} {t("common.min")}</span>
                        </span>
                        {a.note && <span className="appt__note">{a.note}</span>}
                      </button>
                      <div className="appt__status">
                        {canStatus ? (
                          <select
                            className={`status status--${a.status}`}
                            value={a.status}
                            aria-label={t("schedule.statusLabel")}
                            onChange={(e) => changeStatus(a, e.target.value)}
                          >
                            {APPOINTMENT_STATUSES.map((s) => (
                              <option key={s} value={s}>{t(`status.${s}`)}</option>
                            ))}
                          </select>
                        ) : (
                          <span className={`status status--${a.status}`}>{t(`status.${a.status}`)}</span>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </article>
          ))}
        </div>
      )}

      {dialog && (
        <AppointmentModal
          mode={dialog.mode}
          appointment={dialog.appointment}
          doctors={doctors}
          date={date}
          onClose={() => setDialog(null)}
          onChanged={load}
        />
      )}
    </section>
  );
}
