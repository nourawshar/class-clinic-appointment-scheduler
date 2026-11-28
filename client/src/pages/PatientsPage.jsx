// Patients: coordinators and admins only. A patient has a full name.
import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../api.js";
import { useI18n, errorMessage } from "../i18n.jsx";
import { useToast, Spinner, ErrorBanner, Empty } from "../ui.jsx";
import { dateLocaleOf } from "../format.js";
import { useAuth } from "../auth.jsx";
import PatientHistory from "../components/PatientHistory.jsx";

export default function PatientsPage() {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const { toast } = useToast();
  const dateLocale = dateLocaleOf(locale);

  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState("");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(null);
  const [historyFor, setHistoryFor] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const r = await api.patients();
      setPatients(r.patients);
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? patients.filter((p) => p.name.toLowerCase().includes(q)) : patients;
  }, [patients, search]);

  const add = async (e) => {
    e.preventDefault();
    setNameError("");
    if (!name.trim()) {
      setNameError(t("common.required"));
      return;
    }
    try {
      const r = await api.createPatient({ name });
      setPatients((list) => [...list, r.patient].sort((a, b) => a.name.localeCompare(b.name)));
      setName("");
      toast(t("patients.saved"), "success");
    } catch (err) {
      setNameError(errorMessage(err, t));
    }
  };

  const saveEdit = async (e) => {
    e.preventDefault();
    try {
      const r = await api.updatePatient(editing.id, { name: editing.name });
      setPatients((list) =>
        list.map((p) => (p.id === r.patient.id ? r.patient : p)).sort((a, b) => a.name.localeCompare(b.name))
      );
      setEditing(null);
      toast(t("patients.saved"), "success");
    } catch (err) {
      toast(errorMessage(err, t), "error");
    }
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
      </div>

      <form className="card-form" onSubmit={add} noValidate>
        <div className="inline-form">
          <input
            className={`input${nameError ? " input--error" : ""}`}
            placeholder={t("patients.name")}
            aria-label={t("patients.name")}
            value={name}
            maxLength={100}
            onChange={(e) => {
              setName(e.target.value);
              setNameError("");
            }}
          />
          <button type="submit" className="btn btn--primary">+ {t("common.add")}</button>
        </div>
        {nameError && <span className="field__error">{nameError}</span>}
      </form>

      <input
        className="input"
        type="search"
        placeholder={t("common.search")}
        aria-label={t("common.search")}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      <ErrorBanner message={error} />

      {loading ? (
        <div className="center"><Spinner /></div>
      ) : patients.length === 0 ? (
        <Empty>{t("patients.empty")}</Empty>
      ) : visible.length === 0 ? (
        <Empty>{t("patients.noMatch")}</Empty>
      ) : (
        <ul className="rows">
          {visible.map((p) => (
            <li key={p.id} className="row">
              {editing?.id === p.id ? (
                <form className="row__edit" onSubmit={saveEdit}>
                  <input
                    className="input"
                    autoFocus
                    aria-label={t("patients.name")}
                    value={editing.name}
                    maxLength={100}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  />
                  <button type="submit" className="btn btn--primary btn--sm">{t("common.save")}</button>
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => setEditing(null)}>
                    {t("common.cancel")}
                  </button>
                </form>
              ) : (
                <>
                  <div className="row__main">
                    <strong>{p.name}</strong>
                    <span className="muted">
                      {t("patients.added", { date: new Date(p.createdAt).toLocaleDateString(dateLocale) })}
                    </span>
                  </div>
                  <div className="row__actions">
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => setHistoryFor(p)}>
                      {t("patients.history")}
                    </button>
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => setEditing({ id: p.id, name: p.name })}>
                      {t("common.edit")}
                    </button>
                    {(user.role === "admin" || user.role === "coordinator") && (
                      <button type="button" className="btn btn--ghost btn--sm btn--danger-text" onClick={() => remove(p)}>
                        {t("common.delete")}
                      </button>
                    )}
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {historyFor && <PatientHistory patient={historyFor} onClose={() => setHistoryFor(null)} />}
    </section>
  );
}
