// Spreadsheet-style timeline: one row per doctor, time runs left to right.
// Reserved time is drawn as colored blocks; empty space is free and can be booked.
import { useI18n } from "../i18n.jsx";
import { fullName, initials } from "../format.js";
import { todayISO } from "../format.js";
import { SLOT_MIN, SLOT_PX, LANE_H, NAME_W, layoutLanes, hhmm } from "../timeline.js";

export default function DayTimeline({ rows, range, date, canBook, onOpen, onBook }) {
  const { t } = useI18n();
  const slots = (range.end - range.start) / SLOT_MIN;
  const width = slots * SLOT_PX;

  const hours = [];
  for (let m = Math.ceil(range.start / 60) * 60; m <= range.end; m += 60) hours.push(m);

  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const nowLeft =
    date === todayISO() && nowMin >= range.start && nowMin <= range.end
      ? ((nowMin - range.start) / SLOT_MIN) * SLOT_PX
      : null;

  if (rows.length === 0) {
    return <p className="empty">{t("timeline.noRows")}</p>;
  }

  return (
    <div className="tl" style={{ "--slot": `${SLOT_PX}px` }}>
      <p className="muted tl__hint">{canBook ? t("timeline.hint") : ""}</p>
      <div className="tl__scroll">
        <div className="tl__inner" style={{ width: NAME_W + width }}>
          <div className="tl__head">
            <div className="tl__corner" style={{ width: NAME_W }}>{t("timeline.doctor")}</div>
            <div className="tl__axis" style={{ width }}>
              {hours.map((m) => (
                <span key={m} className="tl__hour" style={{ left: ((m - range.start) / SLOT_MIN) * SLOT_PX }}>
                  {hhmm(m)}
                </span>
              ))}
            </div>
          </div>

          {rows.map(({ doctor, items }) => {
            const { placed, lanes } = layoutLanes(items);
            const height = lanes * LANE_H + 12;
            return (
              <div className="tl__row" key={doctor.id}>
                <div className="tl__name" style={{ width: NAME_W }}>
                  <span className="avatar avatar--sm" aria-hidden="true">{initials(doctor)}</span>
                  <div className="tl__name-text">
                    <strong>{fullName(doctor)}</strong>
                    <span className="muted">{items.length}</span>
                  </div>
                </div>
                <div
                  className={`tl__track${canBook ? " tl__track--bookable" : ""}`}
                  style={{ width, height }}
                  onClick={(e) => {
                    if (!canBook) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const slot = Math.floor((e.clientX - rect.left) / SLOT_PX);
                    onBook(doctor.id, range.start + slot * SLOT_MIN);
                  }}
                >
                  {placed.map(({ item, lane }) => (
                    <Block key={item.id} item={item} lane={lane} range={range} onOpen={onOpen} />
                  ))}
                  {nowLeft !== null && <div className="tl__now" style={{ left: nowLeft }} title={t("timeline.now")} />}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <Legend />
    </div>
  );
}

function Block({ item, lane, range, onOpen }) {
  const { t } = useI18n();
  const start = Math.max(item.startMinutes, range.start);
  const end = Math.min(item.startMinutes + item.durationMinutes, range.end);
  if (end <= start) return null;
  const left = ((start - range.start) / SLOT_MIN) * SLOT_PX;
  const w = ((end - start) / SLOT_MIN) * SLOT_PX - 3;
  const canceled = item.status === "canceled";
  return (
    <button
      type="button"
      className={`tl__block tl__block--${item.type}${canceled ? " tl__block--canceled" : ""}`}
      style={{ left, width: Math.max(w, 8), top: 6 + lane * LANE_H }}
      title={`${item.startTime} · ${item.patient.name} · ${t(`type.${item.type}`)} · ${t(`status.${item.status}`)}`}
      onClick={(e) => {
        e.stopPropagation();
        onOpen(item);
      }}
    >
      <span className="tl__block-patient">{item.patient.name}</span>
      <span className="tl__block-meta">
        {item.startTime} · {t(`status.${item.status}`)}
      </span>
    </button>
  );
}

function Legend() {
  const { t } = useI18n();
  const types = ["randevu", "muayene", "tedavi", "cerrahi", "prova", "implant"];
  return (
    <div className="legend" aria-hidden="true">
      {types.map((ty) => (
        <span key={ty} className="legend__item">
          <span className={`legend__chip tl__block--${ty}`} />
          {t(`type.${ty}`)}
        </span>
      ))}
    </div>
  );
}
