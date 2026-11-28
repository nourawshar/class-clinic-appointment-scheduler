// Admin only: who did what, newest first.
import { useEffect, useState } from "react";
import { api } from "../api.js";
import { useI18n, errorMessage } from "../i18n.jsx";
import { Spinner, ErrorBanner, Empty } from "../ui.jsx";
import { formatStamp, dateLocaleOf } from "../format.js";

function describe(details) {
  return Object.entries(details || {})
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`)
    .join(" · ");
}

export default function AuditPage() {
  const { t, locale } = useI18n();
  const dateLocale = dateLocaleOf(locale);
  const [logs, setLogs] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .audit(200)
      .then((r) => setLogs(r.logs))
      .catch((err) => setError(errorMessage(err, t)));
  }, [t]);

  return (
    <section className="page">
      <div className="page__head">
        <h1>{t("audit.title")}</h1>
      </div>
      <ErrorBanner message={error} />
      {!logs && !error ? (
        <div className="center"><Spinner /></div>
      ) : logs && logs.length === 0 ? (
        <Empty>{t("audit.empty")}</Empty>
      ) : (
        logs && (
          <ul className="rows">
            {logs.map((log) => (
              <li key={log.id} className="row">
                <div className="row__main">
                  <strong>
                    {t(`action.${log.action}`)} · {t(`entity.${log.entityType}`)}
                  </strong>
                  <span className="muted">
                    {formatStamp(log.createdAt, dateLocale)} ·{" "}
                    {log.user ? `${log.user.firstName} ${log.user.lastName} (@${log.user.username})` : t("audit.system")}
                  </span>
                  {describe(log.details) && <span className="audit-details">{describe(log.details)}</span>}
                </div>
              </li>
            ))}
          </ul>
        )
      )}
    </section>
  );
}
