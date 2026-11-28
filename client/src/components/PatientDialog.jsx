// Add or edit a patient: first name, surname (required) and ERP protocol number (optional).
import { useState } from "react";
import { api } from "../api.js";
import { useI18n, errorMessage } from "../i18n.jsx";
import { useToast, Modal, Field, ErrorBanner } from "../ui.jsx";

export default function PatientDialog({ patient, onClose, onSaved }) {
  const { t } = useI18n();
  const { toast } = useToast();
  const isNew = !patient;
  const [form, setForm] = useState({
    name: patient?.name || "",
    lastName: patient?.lastName || "",
    protocolNo: patient?.protocolNo || "",
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const set = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const submit = async (e) => {
    e.preventDefault();
    const problems = {};
    if (!form.name.trim()) problems.name = t("common.required");
    if (!form.lastName.trim()) problems.lastName = t("common.required");
    setErrors(problems);
    if (Object.keys(problems).length) return;

    setSaving(true);
    setFormError("");
    try {
      const body = { name: form.name, lastName: form.lastName, protocolNo: form.protocolNo };
      const r = isNew ? await api.createPatient(body) : await api.updatePatient(patient.id, body);
      toast(t("patients.saved"), "success");
      onSaved(r.patient);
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
      title={isNew ? t("patient.add") : t("patient.edit")}
      onClose={onClose}
      footer={
        <>
          <span className="spacer" />
          <button type="button" className="btn btn--ghost" onClick={onClose}>{t("common.cancel")}</button>
          <button type="submit" form="patient-form" className="btn btn--primary" disabled={saving}>{t("common.save")}</button>
        </>
      }
    >
      <ErrorBanner message={formError} />
      <form id="patient-form" className="form-grid" onSubmit={submit} noValidate>
        <Field label={t("patient.name")} error={errors.name}>
          <input className="input" autoFocus value={form.name} maxLength={100} onChange={(e) => set("name", e.target.value)} />
        </Field>
        <Field label={t("patient.surname")} error={errors.lastName}>
          <input className="input" value={form.lastName} maxLength={100} onChange={(e) => set("lastName", e.target.value)} />
        </Field>
        <Field label={t("patient.protocol")} error={errors.protocolNo} full>
          <input className="input" value={form.protocolNo} maxLength={50} onChange={(e) => set("protocolNo", e.target.value)} />
          <span className="hint">{t("patient.protocolHint")}</span>
        </Field>
      </form>
    </Modal>
  );
}
