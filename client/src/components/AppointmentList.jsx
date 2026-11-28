// Search results across days, as a plain list sorted by date and time.
import { useI18n } from "../i18n.jsx";
import { addMinutes, fullName, patientLabel } from "../format.js";

export default function AppointmentList({ appointments, onOpen, dateLocale }) {
  const { t } = useI18n();
  if (appointments.length === 0) return <p className="empty">{t("list.empty")}</p>;

  return (
    <ul className="rows">
      {appointments.map((a) => (
        <li key={a.id} className="row row--click" onClick={() => onOpen(a)}>
          <div className="row__main">
            <strong>{patientLabel(a.patient)}</strong>
            <span className="muted">
              {new Date(`${a.date}T00:00:00`).toLocaleDateString(dateLocale, { weekday: "short", day: "numeric", month: "short" })}
              {" · "}
              {a.startTime}–{addMinutes(a.startTime, a.durationMinutes)} · {fullName(a.doctor)}{a.patient.protocolNo ? ` · #${a.patient.protocolNo}` : ""}
            </span>
            {a.note && <span className="audit-details">{a.note}</span>}
          </div>
          <div className="row__actions">
            <span className={`tag tag--${a.type}`}>{t(`type.${a.type}`)}</span>
            <span className={`status status--${a.status}`}>{t(`status.${a.status}`)}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}
