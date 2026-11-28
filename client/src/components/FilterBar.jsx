// Search and filter controls for the schedule.
import { useI18n } from "../i18n.jsx";
import { APPOINTMENT_TYPES, APPOINTMENT_STATUSES } from "../permissions.js";
import { fullName } from "../format.js";

export default function FilterBar({ filters, onChange, onClear, doctors, showDoctor }) {
  const { t } = useI18n();
  const rangeMode = Boolean(filters.from && filters.to);
  const active = ["from", "to", "doctorId", "patient", "protocol", "type", "status", "timeFrom", "timeTo"].some((k) => filters[k]);

  return (
    <section className="filters" aria-label={t("filter.title")}>
      <div className="filters__grid">
        <label className="filter">
          <span>{t("filter.date")}</span>
          <input className="input" type="date" value={filters.date} disabled={rangeMode} onChange={(e) => onChange("date", e.target.value)} />
        </label>
        <label className="filter">
          <span>{t("filter.from")}</span>
          <input className="input" type="date" value={filters.from} onChange={(e) => onChange("from", e.target.value)} />
        </label>
        <label className="filter">
          <span>{t("filter.to")}</span>
          <input className="input" type="date" value={filters.to} onChange={(e) => onChange("to", e.target.value)} />
        </label>
        {showDoctor && (
          <label className="filter">
            <span>{t("filter.doctor")}</span>
            <select className="input" value={filters.doctorId} onChange={(e) => onChange("doctorId", e.target.value)}>
              <option value="">{t("filter.allDoctors")}</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>{fullName(d)}</option>
              ))}
            </select>
          </label>
        )}
        <label className="filter filter--wide">
          <span>{t("filter.patient")}</span>
          <input className="input" type="search" value={filters.patient} placeholder={t("filter.patient")} onChange={(e) => onChange("patient", e.target.value)} />
        </label>
        <label className="filter">
          <span>{t("filter.protocol")}</span>
          <input className="input" type="search" value={filters.protocol} placeholder={t("filter.protocol")} onChange={(e) => onChange("protocol", e.target.value)} />
        </label>
        <label className="filter">
          <span>{t("filter.type")}</span>
          <select className="input" value={filters.type} onChange={(e) => onChange("type", e.target.value)}>
            <option value="">{t("filter.all")}</option>
            {APPOINTMENT_TYPES.map((v) => (
              <option key={v} value={v}>{t(`type.${v}`)}</option>
            ))}
          </select>
        </label>
        <label className="filter">
          <span>{t("filter.status")}</span>
          <select className="input" value={filters.status} onChange={(e) => onChange("status", e.target.value)}>
            <option value="">{t("filter.all")}</option>
            {APPOINTMENT_STATUSES.map((v) => (
              <option key={v} value={v}>{t(`status.${v}`)}</option>
            ))}
          </select>
        </label>
        <label className="filter">
          <span>{t("filter.timeFrom")}</span>
          <input className="input" type="time" value={filters.timeFrom} onChange={(e) => onChange("timeFrom", e.target.value)} />
        </label>
        <label className="filter">
          <span>{t("filter.timeTo")}</span>
          <input className="input" type="time" value={filters.timeTo} onChange={(e) => onChange("timeTo", e.target.value)} />
        </label>
      </div>
      <div className="filters__foot">
        <span className="hint">{t("filter.rangeHint")}</span>
        {active && (
          <button type="button" className="btn btn--ghost btn--sm" onClick={onClear}>{t("filter.clear")}</button>
        )}
      </div>
    </section>
  );
}
