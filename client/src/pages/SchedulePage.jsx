// Daily schedule: a timeline with one row per doctor, plus filters.
// With both "From" and "To" dates set, the page switches to a search-results list.
import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../api.js";
import { useI18n, errorMessage } from "../i18n.jsx";
import { useAuth } from "../auth.jsx";
import { useToast, Spinner, ErrorBanner } from "../ui.jsx";
import { can } from "../permissions.js";
import { todayISO, addDaysISO, formatDay, dateLocaleOf } from "../format.js";
import { hhmm, computeRange } from "../timeline.js";
import AppointmentModal from "../components/AppointmentModal.jsx";
import FilterBar from "../components/FilterBar.jsx";
import DayTimeline from "../components/DayTimeline.jsx";
import AppointmentList from "../components/AppointmentList.jsx";

const initialFilters = () => ({
  date: todayISO(), from: "", to: "", doctorId: "", patient: "", protocol: "", type: "", status: "", timeFrom: "", timeTo: "",
});

function useDebounced(value, ms) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

export default function SchedulePage() {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const { toast } = useToast();
  const dateLocale = dateLocaleOf(locale);

  const [filters, setFilters] = useState(initialFilters);
  const debouncedPatient = useDebounced(filters.patient, 300);
  const debouncedProtocol = useDebounced(filters.protocol, 300);
  const [appointments, setAppointments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState(null);
  const [reloadTick, setReloadTick] = useState(0);

  const rangeMode = Boolean(filters.from && filters.to);
  const scoped = can.scopedToOwnDoctor(user.role);

  const queryKey = useMemo(() => {
    const base = {
      doctorId: filters.doctorId,
      patient: debouncedPatient.trim(),
      protocol: debouncedProtocol.trim(),
      type: filters.type,
      status: filters.status,
      timeFrom: filters.timeFrom,
      timeTo: filters.timeTo,
    };
    return JSON.stringify(rangeMode ? { ...base, from: filters.from, to: filters.to } : { ...base, date: filters.date });
  }, [filters, debouncedPatient, debouncedProtocol, rangeMode]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");
    api
      .appointments(JSON.parse(queryKey))
      .then((r) => alive && setAppointments(r.appointments))
      .catch((err) => alive && setError(errorMessage(err, t)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [queryKey, reloadTick, t]);

  useEffect(() => {
    api.doctors().then((r) => setDoctors(r.doctors)).catch(() => setDoctors([]));
  }, [reloadTick]);

  const reload = useCallback(() => setReloadTick((n) => n + 1), []);

  const setFilter = (name, value) => setFilters((f) => ({ ...f, [name]: value }));
  const clearFilters = () => setFilters({ ...initialFilters(), date: filters.date });

  // Doctor rows for the timeline: active doctors, plus any doctor who has appointments.
  const rows = useMemo(() => {
    let visible = scoped ? doctors.filter((d) => d.id === user.doctorId) : doctors;
    if (filters.doctorId) visible = visible.filter((d) => d.id === filters.doctorId);
    const map = new Map(visible.map((d) => [d.id, { doctor: d, items: [] }]));
    for (const a of appointments) {
      if (!map.has(a.doctorId)) {
        if (scoped || (filters.doctorId && filters.doctorId !== a.doctorId)) continue;
        map.set(a.doctorId, { doctor: a.doctor, items: [] });
      }
      map.get(a.doctorId).items.push(a);
    }
    return [...map.values()];
  }, [appointments, doctors, user, scoped, filters.doctorId]);

  const range = useMemo(
    () => computeRange(appointments, filters.timeFrom, filters.timeTo),
    [appointments, filters.timeFrom, filters.timeTo]
  );

  const canManage = can.manageAppointments(user.role);
  const canStatus = can.changeStatus(user.role);

  const openAppointment = (appt) => setDialog({ mode: canManage ? "edit" : "view", appointment: appt });

  const book = (doctorId, minutes) =>
    setDialog({ mode: "new", prefill: { doctorId, startTime: hhmm(minutes), date: filters.date } });

  const title = rangeMode ? t("list.title") : formatDay(filters.date, dateLocale);
  const count = t(rangeMode ? "list.count" : "schedule.count", { n: appointments.length });

  return (
    <section className="page">
      <div className="page__head">
        <div>
          <h1>{title}</h1>
          <p className="muted">{count}</p>
        </div>
        <div className="page__actions">
          {!rangeMode && (
            <div className="daybar">
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setFilter("date", addDaysISO(filters.date, -1))}>‹ {t("day.prev")}</button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setFilter("date", todayISO())}>{t("day.today")}</button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setFilter("date", addDaysISO(filters.date, 1))}>{t("day.next")} ›</button>
            </div>
          )}
          {canManage && (
            <button type="button" className="btn btn--primary" onClick={() => setDialog({ mode: "new", prefill: { date: filters.date } })}>
              + {t("schedule.new")}
            </button>
          )}
        </div>
      </div>

      <FilterBar filters={filters} onChange={setFilter} onClear={clearFilters} doctors={doctors} showDoctor={!scoped} />

      <ErrorBanner message={error} />

      {loading && appointments.length === 0 ? (
        <div className="center"><Spinner /></div>
      ) : rangeMode ? (
        <AppointmentList appointments={appointments} onOpen={openAppointment} dateLocale={dateLocale} />
      ) : (
        <DayTimeline
          rows={rows}
          range={range}
          date={filters.date}
          canBook={canManage}
          onOpen={openAppointment}
          onBook={book}
        />
      )}

      {dialog && (
        <AppointmentModal
          mode={dialog.mode}
          appointment={dialog.appointment}
          prefill={dialog.prefill}
          doctors={doctors}
          date={filters.date}
          onClose={() => setDialog(null)}
          onChanged={reload}
        />
      )}
    </section>
  );
}
