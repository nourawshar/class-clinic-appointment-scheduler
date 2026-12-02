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
import PatientPicker from "./PatientPicker.jsx";

export default function AppointmentModal({ mode, appointment, doctors, date, prefill, onClose, onChanged }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const { toast } = useToast();

  const isNew = mode === "new";
  const editable = can.manageAppointments(user.role) && (isNew || mode === "edit");
  const statusAllowed = can.changeStatus(user.role);
  const deleteAllowed = can.deleteAppointments(user.role);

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
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editable) return;
    api
      .patientOptions()
      .then((r) => setPatients(r.patients))
      .catch((err) => setFormError(errorMessage(err, t)));
  }, [editable, t]);

  // The current patient is always in the picker, even if the list has not loaded yet.
  const pickerPatients = useMemo(() => {
    const list = [...patients];
    if (appointment?.patient && !list.some((p) => p.id === appointment.patient.id)) list.push(appointment.patient);
    return list;
  }, [patients, appointment]);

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

  const footer = editable ? (
    <>
      {!isNew && deleteAllowed && (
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
          <select className="input" value={form.doctorId} disabled={!editable} onChange={(e) => set("doctorId", e.target.value)}>
            <option value="">{t("appt.doctorPick")}</option>
            {doctorOptions.map((d) => (
              <option key={d.id} value={d.id}>{fullName(d)}</option>
            ))}
          </select>
        </Field>

        <div className="field field--full">
          <span className="field__label">{t("appt.patient")}</span>
          <PatientPicker
            patients={pickerPatients}
            value={form.patientId}
            disabled={!editable}
            error={errors.patientId}
            emptyHint={can.managePatients(user.role) ? t("picker.noMatch") : t("picker.noMatchOther")}
            onCreatePatient={
              can.quickAddPatient(user.role)
                ? async (body) => {
                    const r = await api.createPatient(body);
                    setPatients((list) => [...list, r.patient]);
                    return r.patient;
                  }
                : undefined
            }
            onChange={(id) => set("patientId", id)}
          />
        </div>

        <Field label={t("appt.date")} error={errors.date}>
          <input className="input" type="date" value={form.date} disabled={!editable} onChange={(e) => set("date", e.target.value)} />
        </Field>

        <Field label={t("appt.start")} error={errors.startTime}>
          <input className="input" type="time" value={form.startTime} disabled={!editable} onChange={(e) => set("startTime", e.target.value)} />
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
