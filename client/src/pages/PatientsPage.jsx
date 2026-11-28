// Patients: coordinators and admins. Search by name, surname or protocol number.
import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../api.js";
import { useI18n, errorMessage } from "../i18n.jsx";
import { useToast, Spinner, ErrorBanner, Empty } from "../ui.jsx";
import { dateLocaleOf, patientLabel, matchesPatient } from "../format.js";
import PatientDialog from "../components/PatientDialog.jsx";
import PatientHistory from "../components/PatientHistory.jsx";

const byLabel = (a, b) => patientLabel(a).localeCompare(patientLabel(b));

export default function PatientsPage() {
  const { t, locale } = useI18n();
  const { toast } = useToast();
  const dateLocale = dateLocaleOf(locale);

  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState(null);
  const [historyFor, setHistoryFor] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const r = await api.patients();
      setPatients([...r.patients].sort(byLabel));
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(() => patients.filter((p) => matchesPatient(p, search)), [patients, search]);

  const saved = (patient) => {
    setPatients((list) => [...list.filter((p) => p.id !== patient.id), patient].sort(byLabel));
    setDialog(null);
  };

  const remove = async (p) => {
    if (!window.confirm(t("common.confirmDelete"))) return;
    try {
      await api.deletePatient(p.id);
      setPatients((list) => list.filter((x) => x.id !== p.id));
      toast(t("patients.deleted"), "success");
    } catch (err) {
      toast(errorMessage(err, t), "error");
    }
  };

  return (
    <section className="page">
      <div className="page__head">
        <h1>{t("patients.title")}</h1>
        <button type="button" className="btn btn--primary" onClick={() => setDialog({ mode: "add", patient: null })}>
          + {t("patient.add")}
        </button>
      </div>

      <input
        className="input"
        type="search"
        placeholder={t("patient.search")}
        aria-label={t("patient.search")}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      <ErrorBanner message={error} />

      {loading ? (
        <div className="center"><Spinner /></div>
      ) : patients.length === 0 ? (
        <Empty>{t("patients.empty")}</Empty>
      ) : visible.length === 0 ? (
        <Empty>{t("patient.none")}</Empty>
      ) : (
        <ul className="rows">
          {visible.map((p) => (
            <li key={p.id} className="row">
              <div className="row__main">
                <strong>{patientLabel(p)}</strong>
                <span className="muted">
                  {p.protocolNo ? `${t("patient.protocol")}: ${p.protocolNo}` : t("patient.noProtocol")}
                  {" · "}
                  {t("patients.added", { date: new Date(p.createdAt).toLocaleDateString(dateLocale) })}
                </span>
              </div>
              <div className="row__actions">
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setHistoryFor(p)}>
                  {t("patients.history")}
                </button>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setDialog({ mode: "edit", patient: p })}>
                  {t("common.edit")}
                </button>
                <button type="button" className="btn btn--ghost btn--sm btn--danger-text" onClick={() => remove(p)}>
                  {t("common.delete")}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {dialog && (
        <PatientDialog patient={dialog.patient} onClose={() => setDialog(null)} onSaved={saved} />
      )}
      {historyFor && <PatientHistory patient={historyFor} onClose={() => setHistoryFor(null)} />}
    </section>
  );
}
