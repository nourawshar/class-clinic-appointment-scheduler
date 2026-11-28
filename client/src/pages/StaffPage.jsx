// Admin only: user accounts and the doctor list.
import { useCallback, useEffect, useState } from "react";
import { api } from "../api.js";
import { useI18n, errorMessage } from "../i18n.jsx";
import { useAuth } from "../auth.jsx";
import { useToast, Modal, Field, Spinner, ErrorBanner, Empty } from "../ui.jsx";
import { ROLES, ROLES_NEEDING_DOCTOR } from "../permissions.js";
import { fullName } from "../format.js";

export default function StaffPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { toast } = useToast();

  const [tab, setTab] = useState("users");
  const [users, setUsers] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [u, d] = await Promise.all([api.users(), api.doctors(true)]);
      setUsers(u.users);
      setDoctors(d.doctors);
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleUser = async (u) => {
    try {
      await api.updateUser(u.id, { isActive: !u.isActive });
      toast(t("staff.statusChanged"), "success");
      load();
    } catch (err) {
      toast(errorMessage(err, t), "error");
    }
  };

  const toggleDoctor = async (d) => {
    try {
      await api.updateDoctor(d.id, { firstName: d.firstName, lastName: d.lastName, isActive: !d.isActive });
      toast(t("staff.statusChanged"), "success");
      load();
    } catch (err) {
      toast(errorMessage(err, t), "error");
    }
  };

  return (
    <section className="page">
      <div className="page__head">
        <h1>{t("nav.staff")}</h1>
        <button
          type="button"
          className="btn btn--primary"
          onClick={() => setDialog(tab === "users" ? { kind: "user", item: null } : { kind: "doctor", item: null })}
        >
          + {tab === "users" ? t("staff.addUser") : t("staff.addDoctor")}
        </button>
      </div>

      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === "users"} className={`tab${tab === "users" ? " tab--on" : ""}`} onClick={() => setTab("users")}>
          {t("staff.users")} ({users.length})
        </button>
        <button role="tab" aria-selected={tab === "doctors"} className={`tab${tab === "doctors" ? " tab--on" : ""}`} onClick={() => setTab("doctors")}>
          {t("staff.doctors")} ({doctors.length})
        </button>
      </div>

      <ErrorBanner message={error} />

      {loading ? (
        <div className="center"><Spinner /></div>
      ) : tab === "users" ? (
        users.length === 0 ? <Empty>{t("staff.empty")}</Empty> : (
          <ul className="rows">
            {users.map((u) => (
              <li key={u.id} className="row">
                <div className="row__main">
                  <strong>
                    {u.firstName} {u.lastName}{" "}
                    {u.id === user.id && <span className="muted">{t("staff.you")}</span>}
                  </strong>
                  <span className="muted">
                    @{u.username} · <span className="tag">{t(`role.${u.role}`)}</span>
                    {u.doctor && <> · {fullName(u.doctor)}</>}
                  </span>
                </div>
                <div className="row__actions">
                  <span className={`pill ${u.isActive ? "pill--ok" : "pill--off"}`}>
                    {u.isActive ? t("common.active") : t("common.disabled")}
                  </span>
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => setDialog({ kind: "user", item: u })}>
                    {t("common.edit")}
                  </button>
                  {u.id !== user.id && (
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => toggleUser(u)}>
                      {u.isActive ? t("common.disable") : t("common.enable")}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )
      ) : doctors.length === 0 ? (
        <Empty>{t("staff.empty")}</Empty>
      ) : (
        <ul className="rows">
          {doctors.map((d) => (
            <li key={d.id} className="row">
              <div className="row__main">
                <strong>{fullName(d)}</strong>
              </div>
              <div className="row__actions">
                <span className={`pill ${d.isActive ? "pill--ok" : "pill--off"}`}>
                  {d.isActive ? t("common.active") : t("common.disabled")}
                </span>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setDialog({ kind: "doctor", item: d })}>
                  {t("common.edit")}
                </button>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => toggleDoctor(d)}>
                  {d.isActive ? t("common.disable") : t("common.enable")}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {dialog?.kind === "user" && (
        <UserDialog item={dialog.item} doctors={doctors.filter((d) => d.isActive || d.id === dialog.item?.doctorId)}
          onClose={() => setDialog(null)} onSaved={() => { setDialog(null); load(); }} />
      )}
      {dialog?.kind === "doctor" && (
        <DoctorDialog item={dialog.item} onClose={() => setDialog(null)} onSaved={() => { setDialog(null); load(); }} />
      )}
    </section>
  );
}

function UserDialog({ item, doctors, onClose, onSaved }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const { toast } = useToast();
  const isNew = !item;
  const [form, setForm] = useState({
    username: item?.username || "",
    password: "",
    firstName: item?.firstName || "",
    lastName: item?.lastName || "",
    role: item?.role || "coordinator",
    doctorId: item?.doctorId || "",
    isActive: item ? item.isActive : true,
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const needsDoctor = ROLES_NEEDING_DOCTOR.includes(form.role);
  const isSelf = item && item.id === user.id;

  const set = (name, value) => {
    setForm((f) => ({ ...f, [name]: value }));
    setErrors((e) => ({ ...e, [name]: undefined }));
  };

  const submit = async (e) => {
    e.preventDefault();
    setFormError("");
    const problems = {};
    if (!form.firstName.trim()) problems.firstName = t("common.required");
    if (!form.lastName.trim()) problems.lastName = t("common.required");
    if (isNew && !form.username.trim()) problems.username = t("common.required");
    if (isNew && form.password.length < 6) problems.password = t("err.PASSWORD_TOO_SHORT");
    if (!isNew && form.password && form.password.length < 6) problems.password = t("err.PASSWORD_TOO_SHORT");
    if (needsDoctor && !form.doctorId) problems.doctorId = t("err.DOCTOR_REQUIRED");
    setErrors(problems);
    if (Object.keys(problems).length) return;

    const payload = {
      firstName: form.firstName,
      lastName: form.lastName,
      role: form.role,
      doctorId: needsDoctor ? form.doctorId : null,
    };
    setSaving(true);
    try {
      if (isNew) {
        await api.createUser({ ...payload, username: form.username, password: form.password });
      } else {
        const body = { ...payload, isActive: form.isActive };
        if (form.password) body.password = form.password;
        await api.updateUser(item.id, body);
      }
      toast(t("staff.userSaved"), "success");
      onSaved();
    } catch (err) {
      const field = err?.details?.field;
      if (field) setErrors((x) => ({ ...x, [field]: errorMessage(err, t) }));
      else setFormError(errorMessage(err, t));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={isNew ? t("staff.newUser") : t("staff.editUser")}
      onClose={onClose}
      footer={
        <>
          <span className="spacer" />
          <button type="button" className="btn btn--ghost" onClick={onClose}>{t("common.cancel")}</button>
          <button type="submit" form="user-form" className="btn btn--primary" disabled={saving}>{t("common.save")}</button>
        </>
      }
    >
      <ErrorBanner message={formError} />
      <form id="user-form" className="form-grid" onSubmit={submit} noValidate>
        <Field label={t("staff.firstName")} error={errors.firstName}>
          <input className="input" value={form.firstName} maxLength={100} onChange={(e) => set("firstName", e.target.value)} />
        </Field>
        <Field label={t("staff.lastName")} error={errors.lastName}>
          <input className="input" value={form.lastName} maxLength={100} onChange={(e) => set("lastName", e.target.value)} />
        </Field>
        <Field label={t("staff.username")} error={errors.username} full>
          <input
            className="input"
            value={form.username}
            disabled={!isNew}
            autoComplete="off"
            maxLength={50}
            onChange={(e) => set("username", e.target.value)}
          />
        </Field>
        <Field label={isNew ? t("staff.password") : t("staff.passwordEdit")} error={errors.password} full>
          <input
            className="input"
            type="password"
            autoComplete="new-password"
            value={form.password}
            onChange={(e) => set("password", e.target.value)}
          />
          <span className="hint">{t("staff.passwordHint")}</span>
        </Field>
        <Field label={t("staff.role")} error={errors.role}>
          <select className="input" value={form.role} onChange={(e) => set("role", e.target.value)}>
            {ROLES.map((r) => (
              <option key={r} value={r}>{t(`role.${r}`)}</option>
            ))}
          </select>
        </Field>
        {needsDoctor && (
          <Field label={t("staff.linkedDoctor")} error={errors.doctorId}>
            <select className="input" value={form.doctorId} onChange={(e) => set("doctorId", e.target.value)}>
              <option value="">{t("staff.linkedDoctorPick")}</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>{fullName(d)}</option>
              ))}
            </select>
          </Field>
        )}
        {!isNew && (
          <label className="field field--full checkbox">
            <input type="checkbox" checked={form.isActive} disabled={isSelf} onChange={(e) => set("isActive", e.target.checked)} />
            <span>{t("staff.isActive")}</span>
          </label>
        )}
      </form>
    </Modal>
  );
}

function DoctorDialog({ item, onClose, onSaved }) {
  const { t } = useI18n();
  const { toast } = useToast();
  const isNew = !item;
  const [form, setForm] = useState({
    firstName: item?.firstName || "",
    lastName: item?.lastName || "",
    isActive: item ? item.isActive : true,
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const problems = {};
    if (!form.firstName.trim()) problems.firstName = t("common.required");
    if (!form.lastName.trim()) problems.lastName = t("common.required");
    setErrors(problems);
    if (Object.keys(problems).length) return;

    setSaving(true);
    setFormError("");
    try {
      if (isNew) await api.createDoctor({ firstName: form.firstName, lastName: form.lastName });
      else await api.updateDoctor(item.id, { firstName: form.firstName, lastName: form.lastName, isActive: form.isActive });
      toast(t("staff.doctorSaved"), "success");
      onSaved();
    } catch (err) {
      setFormError(errorMessage(err, t));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={isNew ? t("staff.newDoctor") : t("staff.editDoctor")}
      onClose={onClose}
      footer={
        <>
          <span className="spacer" />
          <button type="button" className="btn btn--ghost" onClick={onClose}>{t("common.cancel")}</button>
          <button type="submit" form="doctor-form" className="btn btn--primary" disabled={saving}>{t("common.save")}</button>
        </>
      }
    >
      <ErrorBanner message={formError} />
      <form id="doctor-form" className="form-grid" onSubmit={submit} noValidate>
        <Field label={t("staff.firstName")} error={errors.firstName}>
          <input className="input" value={form.firstName} maxLength={100} onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
        </Field>
        <Field label={t("staff.lastName")} error={errors.lastName}>
          <input className="input" value={form.lastName} maxLength={100} onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
        </Field>
        {!isNew && (
          <label className="field field--full checkbox">
            <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
            <span>{t("common.active")}</span>
          </label>
        )}
      </form>
    </Modal>
  );
}
