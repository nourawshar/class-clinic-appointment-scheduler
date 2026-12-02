// Search and filter controls for the schedule.
// The day stays visible; the other filters open from a button so the day view is not crowded.
import { useState } from "react";
import { useI18n } from "../i18n.jsx";
import { APPOINTMENT_TYPES, APPOINTMENT_STATUSES } from "../permissions.js";
import { fullName } from "../format.js";

const ADVANCED = ["from", "to", "doctorId", "patient", "protocol", "type", "status", "timeFrom", "timeTo"];

export default function FilterBar({ filters, onChange, onClear, doctors, showDoctor }) {
  const { t } = useI18n();
  const rangeMode = Boolean(filters.from && filters.to);
  const activeKeys = ADVANCED.filter((k) => filters[k]);
  const [open, setOpen] = useState(() => activeKeys.length > 0);

  return (
    <section className="filters" aria-label={t("filter.title")}>
      <div className="filters__bar">
        <button
          type="button"
          className={`btn btn--ghost filters__toggle${open ? " is-open" : ""}`}
          aria-expanded={open}
          aria-controls="filters-panel"
          onClick={() => setOpen((v) => !v)}
        >
          <span className="filters__icon" aria-hidden="true">⚙</span>
          {open ? t("filter.hide") : t("filter.show")}
          {activeKeys.length > 0 && <span className="badge">{activeKeys.length}</span>}
          <span className="filters__chev" aria-hidden="true">{open ? "▴" : "▾"}</span>
        </button>

        <label className="filter filters__day">
          <span>{t("filter.date")}</span>
          <input
            className="input"
            type="date"
            value={filters.date}
            disabled={rangeMode}
            onChange={(e) => onChange("date", e.target.value)}
          />
        </label>

        {activeKeys.length > 0 && (
          <button type="button" className="btn btn--ghost btn--sm" onClick={onClear}>
            {t("filter.clear")}
          </button>
        )}
      </div>

      {open && (
        <div id="filters-panel" className="filters__grid">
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
          <label className="filter">
            <span>{t("filter.patient")}</span>
            <input
              className="input"
              type="search"
              value={filters.patient}
              placeholder={t("filter.patient")}
              onChange={(e) => onChange("patient", e.target.value)}
            />
          </label>
          <label className="filter">
            <span>{t("filter.protocol")}</span>
            <input
              className="input"
              type="search"
              value={filters.protocol}
              placeholder={t("filter.protocol")}
              onChange={(e) => onChange("protocol", e.target.value)}
            />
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
          <p className="hint hint--full">{t("filter.rangeHint")}</p>
        </div>
      )}
    </section>
  );
}
