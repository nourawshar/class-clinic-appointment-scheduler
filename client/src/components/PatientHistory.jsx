// Patient history: every visit, past and upcoming, with no-show and cancel counts.
import { useEffect, useState } from "react";
import { api } from "../api.js";
import { useI18n, errorMessage } from "../i18n.jsx";
import { Modal, Spinner, ErrorBanner } from "../ui.jsx";
import { todayISO, fullName, addMinutes, dateLocaleOf, patientLabel } from "../format.js";

export default function PatientHistory({ patient, locale, onClose }) {
  const { t, locale: currentLocale } = useI18n();
  const dateLocale = dateLocaleOf(currentLocale);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    api
      .patientHistory(patient.id, todayISO())
      .then((r) => alive && setData(r))
      .catch((err) => alive && setError(errorMessage(err, t)));
    return () => {
      alive = false;
    };
  }, [patient.id, t]);

  const fmt = (iso) =>
    new Date(`${iso}T00:00:00`).toLocaleDateString(dateLocale, { weekday: "short", day: "numeric", month: "short", year: "numeric" });

  const upcoming = data ? data.appointments.filter((a) => a.date >= data.today && a.status !== "canceled").reverse() : [];
  const past = data ? data.appointments.filter((a) => a.date < data.today) : [];

  const Visit = ({ a }) => (
    <li className="row">
      <div className="row__main">
        <strong>{fmt(a.date)} · {a.startTime}–{addMinutes(a.startTime, a.durationMinutes)}</strong>
        <span className="muted">
          {fullName(a.doctor)} · <span className={`tag tag--${a.type}`}>{t(`type.${a.type}`)}</span>
        </span>
        {a.note && <span className="audit-details">{a.note}</span>}
      </div>
      <div className="row__actions">
        <span className={`status status--${a.status}`}>{t(`status.${a.status}`)}</span>
      </div>
    </li>
  );

  return (
    <Modal title={`${t("history.title")}: ${patientLabel(patient)}`} onClose={onClose}>
      <ErrorBanner message={error} />
      {!data && !error && <div className="center"><Spinner /></div>}
      {data && (
        <>
          <div className="stats">
            <Stat label={t("history.total")} value={data.summary.total} />
            <Stat label={t("history.upcoming")} value={data.summary.upcoming} />
            <Stat label={t("history.past")} value={data.summary.past} />
            <Stat label={t("history.noShow")} value={data.summary.noShow} warn={data.summary.noShow > 0} />
            <Stat label={t("history.canceled")} value={data.summary.canceled} />
            <Stat label={t("history.completed")} value={data.summary.completed} />
          </div>

          {data.summary.total === 0 && <p className="empty">{t("history.empty")}</p>}

          {upcoming.length > 0 && (
            <>
              <h3 className="section-title">{t("history.sectionUpcoming")}</h3>
              <ul className="rows">{upcoming.map((a) => <Visit key={a.id} a={a} />)}</ul>
            </>
          )}
          {past.length > 0 && (
            <>
              <h3 className="section-title">{t("history.sectionPast")}</h3>
              <ul className="rows">{past.map((a) => <Visit key={a.id} a={a} />)}</ul>
            </>
          )}
        </>
      )}
    </Modal>
  );
}

function Stat({ label, value, warn }) {
  return (
    <div className={`stat${warn ? " stat--warn" : ""}`}>
      <span className="stat__value">{value}</span>
      <span className="stat__label">{label}</span>
    </div>
  );
}
