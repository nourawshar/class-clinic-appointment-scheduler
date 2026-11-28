// Layout math for the timeline. Times are minutes since midnight.
export const SLOT_MIN = 30;     // one column = 30 minutes
export const SLOT_PX = 64;      // width of one column
export const SLOT_H = 40;       // height of one 30-minute slot (vertical layout)
export const COL_MIN_W = 170;   // minimum width of one doctor column
export const NAME_W = 170;      // width of the sticky doctor-name column
export const DEFAULT_START = 8 * 60;
export const DEFAULT_END = 20 * 60;

export const toMinutes = (hhmm) => {
  const [h, m] = String(hhmm).split(":").map(Number);
  return h * 60 + m;
};

export const hhmm = (minutes) => {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
};

const floorSlot = (m) => Math.floor(m / SLOT_MIN) * SLOT_MIN;
const ceilSlot = (m) => Math.ceil(m / SLOT_MIN) * SLOT_MIN;

/** Visible window: 08:00–20:00 by default, widened to include every appointment. */
export function computeRange(items, timeFrom, timeTo) {
  if (timeFrom || timeTo) {
    const start = timeFrom ? floorSlot(toMinutes(timeFrom)) : DEFAULT_START;
    const end = timeTo ? ceilSlot(toMinutes(timeTo)) : Math.max(DEFAULT_END, ...items.map((i) => ceilSlot(i.startMinutes + i.durationMinutes)));
    return { start, end: Math.max(end, start + SLOT_MIN) };
  }
  let start = DEFAULT_START;
  let end = DEFAULT_END;
  for (const i of items) {
    start = Math.min(start, floorSlot(i.startMinutes));
    end = Math.max(end, ceilSlot(i.startMinutes + i.durationMinutes));
  }
  return { start, end };
}

/** Places overlapping appointments on separate lanes so every block stays readable. */
export function layoutLanes(items) {
  const sorted = [...items].sort((a, b) => a.startMinutes - b.startMinutes || b.durationMinutes - a.durationMinutes);
  const laneEnds = [];
  const placed = sorted.map((item) => {
    let lane = laneEnds.findIndex((end) => end <= item.startMinutes);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(0);
    }
    laneEnds[lane] = item.startMinutes + item.durationMinutes;
    return { item, lane };
  });
  return { placed, lanes: Math.max(1, laneEnds.length) };
}
