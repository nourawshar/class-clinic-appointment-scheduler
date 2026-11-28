// Date and time helpers. Dates are kept as "YYYY-MM-DD" strings on purpose:
// they never shift with the browser's time zone.
const pad = (n) => String(n).padStart(2, "0");

export function toISODate(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const todayISO = () => toISODate(new Date());

export function addDaysISO(iso, days) {
  const [y, m, d] = iso.split("-").map(Number);
  return toISODate(new Date(y, m - 1, d + days));
}

export function formatDay(iso, dateLocale) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(dateLocale, {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  });
}

export function formatStamp(value, dateLocale) {
  return new Date(value).toLocaleString(dateLocale, { dateStyle: "short", timeStyle: "short" });
}

/** "09:30" + 45 -> "10:15". */
export function addMinutes(hhmm, minutes) {
  const [h, m] = hhmm.split(":").map(Number);
  const total = h * 60 + m + minutes;
  return `${pad(Math.floor(total / 60) % 24)}:${pad(total % 60)}`;
}

export const fullName = (person) => `${person.firstName} ${person.lastName}`;

export const initials = (person) =>
  `${person.firstName?.[0] || ""}${person.lastName?.[0] || ""}`.toUpperCase();

export const dateLocaleOf = (locale) => (locale === "tr" ? "tr-TR" : "en-GB");
