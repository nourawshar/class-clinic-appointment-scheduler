// Vertical timeline: one column per doctor, time runs down the left side.
// Reserved time is a colored block; empty space is free and can be booked.
import { useI18n } from "../i18n.jsx";
import { fullName, initials, todayISO, patientLabel } from "../format.js";
import { SLOT_MIN, SLOT_H, COL_MIN_W, layoutLanes, hhmm } from "../timeline.js";

export default function DayTimeline({ rows, range, date, canBook, onOpen, onBook }) {
  const { t } = useI18n();
  if (rows.length === 0) return <p className="empty">{t("timeline.noRows")}</p>;

  const height = ((range.end - range.start) / SLOT_MIN) * SLOT_H;
  const hours = [];
  for (let m = Math.ceil(range.start / 60) * 60; m <= range.end; m += 60) hours.push(m);

  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const nowTop =
    date === todayISO() && nowMin >= range.start && nowMin <= range.end
      ? ((nowMin - range.start) / SLOT_MIN) * SLOT_H
      : null;

  return (
    <div className="tlv">
      <p className="muted tlv__hint">{canBook ? t("timeline.hint") : ""}</p>
      <div className="tlv__scroll">
        <div
          className="tlv__grid"
          style={{ gridTemplateColumns: `64px repeat(${rows.length}, minmax(${COL_MIN_W}px, 1fr))` }}
        >
          <div className="tlv__corner">{t("timeline.time")}</div>
          {rows.map(({ doctor, items }) => (
            <div key={doctor.id} className="tlv__doc-head">
              <span className="avatar avatar--sm" aria-hidden="true">{initials(doctor)}</span>
              <div className="tlv__doc-text">
                <strong>{fullName(doctor)}</strong>
                <span className="muted">{items.length}</span>
              </div>
            </div>
          ))}

          <div className="tlv__axis" style={{ height }}>
            {hours.map((m) => (
              <span key={m} className="tlv__hour" style={{ top: ((m - range.start) / SLOT_MIN) * SLOT_H }}>
                {hhmm(m)}
              </span>
            ))}
          </div>

          {rows.map(({ doctor, items }) => {
            const { placed, lanes } = layoutLanes(items);
            return (
              <div
                key={doctor.id}
                className={`tlv__col${canBook ? " tlv__col--bookable" : ""}`}
                style={{ height }}
                onClick={(e) => {
                  if (!canBook) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const slot = Math.floor((e.clientY - rect.top) / SLOT_H);
                  onBook(doctor.id, range.start + slot * SLOT_MIN);
                }}
              >
                {placed.map(({ item, lane }) => (
                  <Block key={item.id} item={item} lane={lane} lanes={lanes} range={range} onOpen={onOpen} />
                ))}
                {nowTop !== null && <div className="tlv__now" style={{ top: nowTop }} />}
              </div>
            );
          })}
        </div>
      </div>
      <Legend />
    </div>
  );
}

function Block({ item, lane, lanes, range, onOpen }) {
  const { t } = useI18n();
  const start = Math.max(item.startMinutes, range.start);
  const end = Math.min(item.startMinutes + item.durationMinutes, range.end);
  if (end <= start) return null;
  const top = ((start - range.start) / SLOT_MIN) * SLOT_H + 2;
  const h = ((end - start) / SLOT_MIN) * SLOT_H - 4;
  const share = 100 / lanes;
  const canceled = item.status === "canceled";
  return (
    <button
      type="button"
      className={`tl__block tlv__block tl__block--${item.type}${canceled ? " tl__block--canceled" : ""}`}
      style={{ top, height: Math.max(h, 46), left: `calc(${lane * share}% + 3px)`, width: `calc(${share}% - 6px)` }}
      title={`${item.startTime}–${hhmm(item.startMinutes + item.durationMinutes)} · ${patientLabel(item.patient)} · ${t(`type.${item.type}`)} · ${t(`status.${item.status}`)}${item.note ? `\n${item.note}` : ""}`}
      onClick={(e) => {
        e.stopPropagation();
        onOpen(item);
      }}
    >
      <span className="tl__block-patient">{patientLabel(item.patient)}</span>
      {h >= 36 &&
        (item.note && h < 58 ? (
          // Short block: the note is more useful than repeating the start time.
          <span className="tl__block-note">{item.note}</span>
        ) : (
          <span className="tl__block-meta">
            {item.startTime} · {t(`status.${item.status}`)}
          </span>
        ))}
      {item.note && h >= 58 && <span className="tl__block-note">{item.note}</span>}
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
