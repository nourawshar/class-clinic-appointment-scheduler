// Create, edit, or view one appointment.
//  - admin / coordinator: create and edit everything, delete.
//  - doctor / assistant / translator: view; doctor and assistant can change status.
import { useEffect, useMemo, useState } from "react";
import { api } from "../api.js";
import { useI18n, errorMessage } from "../i18n.jsx";
import { useAuth } from "../auth.jsx";
import { useToast, Modal, Field, ErrorBanner } from "../ui.jsx";
import { can, APPOINTMENT_TYPES, APPOINTMENT_STATUSES } from "../permissions.js";
import { fullName } from "../format.js";

export default function AppointmentModal({ mode, appointment, doctors, date, prefill, onClose, onChanged }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const { toast } = useToast();

  const isNew = mode === "new";
  const editable = can.manageAppointments(user.role) && (isNew || mode === "edit");
  const statusAllowed = can.changeStatus(user.role);

  const [form, setForm] = useState(() =>
    appointment
      ? {
          doctorId: appointment.doctorId,
          patientId: appointment.patientId,
          date: appointment.date,
          startTime: appointment.startTime,
          durationMinutes: String(appointment.durationMinutes),
          type: appointment.type,
          status: appointment.status,
          note: appointment.note || "",
        }
      : {
          doctorId: prefill?.doctorId || "",
          patientId: "",
          date: prefill?.date || date,
          startTime: prefill?.startTime || "09:00",
          durationMinutes: "30",
          type: "randevu",
          status: "pending",
          note: "",
        }
  );

  const [patients, setPatients] = useState([]);
  const [patientQuery, setPatientQuery] = useState("");
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editable) return;
    api
      .patients()
      .then((r) => setPatients(r.patients))
      .catch((err) => setFormError(errorMessage(err, t)));
  }, [editable, t]);

  // The list always contains the patient already on this appointment,
  // so the selection never disappears when the search changes.
  const patientOptions = useMemo(() => {
    const q = patientQuery.trim().toLowerCase();
    let list = q ? patients.filter((p) => p.name.toLowerCase().includes(q)) : patients;
    const current = appointment?.patient;
    if (form.patientId && !list.some((p) => p.id === form.patientId)) {
      const selected = patients.find((p) => p.id === form.patientId) || (current?.id === form.patientId ? current : null);
      if (selected) list = [selected, ...list];
    }
    return list;
  }, [patients, patientQuery, form.patientId, appointment]);

  const doctorOptions = useMemo(() => {
    const list = [...doctors];
    if (appointment && !list.some((d) => d.id === appointment.doctorId)) list.push(appointment.doctor);
    return list;
  }, [doctors, appointment]);

  const set = (name, value) => {
    setForm((f) => ({ ...f, [name]: value }));
    setErrors((e) => ({ ...e, [name]: undefined }));
  };

  const applyError = (err) => {
    const field = err?.details?.field;
    if (field) setErrors((e) => ({ ...e, [field]: errorMessage(err, t) }));
    else setFormError(errorMessage(err, t));
  };

  const validate = () => {
    const e = {};
    if (!form.doctorId) e.doctorId = t("common.required");
    if (!form.patientId) e.patientId = t("common.required");
    if (!form.date) e.date = t("common.required");
    if (!form.startTime) e.startTime = t("common.required");
    const minutes = Number(form.durationMinutes);
    if (!Number.isInteger(minutes) || minutes < 5 || minutes > 480) e.durationMinutes = t("err.INVALID_DURATION");
    return e;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    setFormError("");
    const problems = validate();
    setErrors(problems);
    if (Object.keys(problems).length) return;

    const body = {
      doctorId: form.doctorId,
      patientId: form.patientId,
      date: form.date,
      startTime: form.startTime,
      durationMinutes: Number(form.durationMinutes),
      type: form.type,
      status: form.status,
      note: form.note,
    };
    setSaving(true);
    try {
      if (isNew) await api.createAppointment(body);
      else await api.updateAppointment(appointment.id, body);
      toast(t("appt.saved"), "success");
      onChanged();
      onClose();
    } catch (err) {
      applyError(err);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(t("appt.deleteConfirm"))) return;
    setSaving(true);
    try {
      await api.deleteAppointment(appointment.id);
      toast(t("appt.deleted"), "success");
      onChanged();
      onClose();
    } catch (err) {
      setFormError(errorMessage(err, t));
    } finally {
      setSaving(false);
    }
  };

  // Read-only view: doctor and assistant can still change the status here.
  const changeStatusInView = async (status) => {
    setFormError("");
    try {
      await api.setAppointmentStatus(appointment.id, status);
      set("status", status);
      toast(t("appt.statusSaved"), "success");
      onChanged();
    } catch (err) {
      setFormError(errorMessage(err, t));
    }
  };

  const title = isNew ? t("appt.new") : editable ? t("appt.edit") : t("appt.details");
  const selectedPatient = patientOptions.find((p) => p.id === form.patientId);

  const footer = editable ? (
    <>
      {!isNew && (
        <button type="button" className="btn btn--danger" onClick={remove} disabled={saving}>
          {t("appt.delete")}
        </button>
      )}
      <span className="spacer" />
      <button type="button" className="btn btn--ghost" onClick={onClose}>{t("common.cancel")}</button>
      <button type="submit" form="appt-form" className="btn btn--primary" disabled={saving}>
        {isNew ? t("appt.create") : t("appt.save")}
      </button>
    </>
  ) : (
    <button type="button" className="btn btn--ghost" onClick={onClose}>{t("common.close")}</button>
  );

  return (
    <Modal title={title} onClose={onClose} footer={footer}>
      <ErrorBanner message={formError} />
      {!editable && <p className="muted">{t("appt.readOnly")}</p>}

      <form id="appt-form" className="form-grid" onSubmit={submit} noValidate>
        <Field label={t("appt.doctor")} error={errors.doctorId} full>
          <select
            className="input"
            value={form.doctorId}
            disabled={!editable}
            onChange={(e) => set("doctorId", e.target.value)}
          >
            <option value="">{t("appt.doctorPick")}</option>
            {doctorOptions.map((d) => (
              <option key={d.id} value={d.id}>{fullName(d)}</option>
            ))}
          </select>
        </Field>

        <div className={`field field--full${errors.patientId ? " field--error" : ""}`}>
          <span className="field__label">{t("appt.patient")}</span>
          {editable && (
            <input
              className="input"
              type="search"
              aria-label={t("appt.patientSearch")}
              placeholder={t("appt.patientSearch")}
              value={patientQuery}
              onChange={(e) => setPatientQuery(e.target.value)}
            />
          )}
          <div className="patient-picker" role="listbox" aria-label={t("appt.patient")}>
            {patientOptions.map((p) => {
              const on = p.id === form.patientId;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="option"
                  aria-selected={on}
                  disabled={!editable}
                  className={`patient-option${on ? " patient-option--on" : ""}`}
                  onClick={() => set("patientId", p.id)}
                >
                  {p.name}
                </button>
              );
            })}
          </div>
          {editable && patientOptions.length === 0 && <span className="hint">{t("appt.patientNone")}</span>}
          {selectedPatient && <span className="hint">{t("appt.patientSelected", { name: selectedPatient.name })}</span>}
          {errors.patientId && <span className="field__error">{errors.patientId}</span>}
        </div>

        <Field label={t("appt.date")} error={errors.date}>
          <input
            className="input"
            type="date"
            value={form.date}
            disabled={!editable}
            onChange={(e) => set("date", e.target.value)}
          />
        </Field>

        <Field label={t("appt.start")} error={errors.startTime}>
          <input
            className="input"
            type="time"
            value={form.startTime}
            disabled={!editable}
            onChange={(e) => set("startTime", e.target.value)}
          />
        </Field>

        <Field label={t("appt.duration")} error={errors.durationMinutes}>
          <input
            className="input"
            type="number"
            min={5}
            max={480}
            step={5}
            value={form.durationMinutes}
            disabled={!editable}
            onChange={(e) => set("durationMinutes", e.target.value)}
          />
        </Field>

        <Field label={t("appt.type")} error={errors.type}>
          <select className="input" value={form.type} disabled={!editable} onChange={(e) => set("type", e.target.value)}>
            {APPOINTMENT_TYPES.map((v) => (
              <option key={v} value={v}>{t(`type.${v}`)}</option>
            ))}
          </select>
        </Field>

        <Field label={t("appt.status")} error={errors.status}>
          <select
            className="input"
            value={form.status}
            disabled={!editable && !statusAllowed}
            onChange={(e) => (editable ? set("status", e.target.value) : changeStatusInView(e.target.value))}
          >
            {APPOINTMENT_STATUSES.map((v) => (
              <option key={v} value={v}>{t(`status.${v}`)}</option>
            ))}
          </select>
        </Field>

        <Field label={t("appt.note")} full>
          <textarea
            className="input textarea"
            rows={3}
            maxLength={1000}
            placeholder={t("appt.notePlaceholder")}
            value={form.note}
            disabled={!editable}
            onChange={(e) => set("note", e.target.value)}
          />
        </Field>
      </form>
    </Modal>
  );
}
