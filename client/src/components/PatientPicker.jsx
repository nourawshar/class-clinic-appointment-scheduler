// Searchable patient picker: type a name, surname or protocol number, then choose.
// Keyboard: arrows move, Enter chooses, Escape closes. Once chosen, shows a chip.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useI18n, errorMessage } from "../i18n.jsx";
import { patientLabel, matchesPatient, patientInitials } from "../format.js";

export default function PatientPicker({ patients, value, onChange, disabled, error, emptyHint, onCreatePatient }) {
  const { t } = useI18n();
  const listId = useId();
  const wrapRef = useRef(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ name: "", lastName: "", protocolNo: "" });
  const [addError, setAddError] = useState("");
  const [saving, setSaving] = useState(false);

  const selected = patients.find((p) => p.id === value) || null;
  const matches = useMemo(() => patients.filter((p) => matchesPatient(p, query)).slice(0, 50), [patients, query]);

  useEffect(() => setActive(0), [query]);

  useEffect(() => {
    const onDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const choose = (p) => {
    onChange(p.id);
    setQuery("");
    setOpen(false);
  };

  const startAdd = () => {
    setAdding(true);
    setAddError("");
    setDraft({ name: query.trim(), lastName: "", protocolNo: "" });
  };

  const submitAdd = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!draft.name.trim() || !draft.lastName.trim()) {
      setAddError(t("common.required"));
      return;
    }
    setSaving(true);
    setAddError("");
    try {
      const created = await onCreatePatient(draft);
      onChange(created.id);
      setAdding(false);
      setDraft({ name: "", lastName: "", protocolNo: "" });
      setQuery("");
      setOpen(false);
    } catch (err) {
      setAddError(errorMessage(err, t));
    } finally {
      setSaving(false);
    }
  };

  const onKeyDown = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, Math.max(matches.length - 1, 0)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && open && matches[active]) {
      e.preventDefault();
      choose(matches[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div className="pp" ref={wrapRef}>
      {selected ? (
        <div className="pp__chip">
          <span className="pp__avatar" aria-hidden="true">{patientInitials(selected)}</span>
          <div className="pp__chip-text">
            <strong>{patientLabel(selected)}</strong>
            <span className="muted">{selected.protocolNo ? `#${selected.protocolNo}` : t("patient.noProtocol")}</span>
          </div>
          {!disabled && (
            <button type="button" className="pp__clear" aria-label={t("picker.clear")} onClick={() => onChange("")}>
              ×
            </button>
          )}
        </div>
      ) : (
        <input
          className={`input pp__input${error ? " input--error" : ""}`}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && matches[active] ? `${listId}-${matches[active].id}` : undefined}
          autoComplete="off"
          placeholder={t("picker.placeholder")}
          value={query}
          disabled={disabled}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
        />
      )}

      {open && !selected && !disabled && adding && (
        <div
          className="pp__list pp__form"
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              submitAdd(e);
            }
          }}
        >
          <p className="pp__form-title">{t("picker.newPatient")}</p>
          <div className="pp__form-grid">
            <input className="input" autoFocus placeholder={t("patient.name")} value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })} maxLength={100} />
            <input className="input" placeholder={t("patient.surname")} value={draft.lastName}
              onChange={(e) => setDraft({ ...draft, lastName: e.target.value })} maxLength={100} />
            <input className="input" placeholder={t("patient.protocol")} value={draft.protocolNo}
              onChange={(e) => setDraft({ ...draft, protocolNo: e.target.value })} maxLength={50} />
          </div>
          {addError && <span className="field__error">{addError}</span>}
          <div className="pp__form-actions">
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setAdding(false)}>{t("common.cancel")}</button>
            <button type="button" className="btn btn--primary btn--sm" disabled={saving} onClick={submitAdd}>{t("common.save")}</button>
          </div>
        </div>
      )}

      {open && !selected && !disabled && !adding && (
        <ul id={listId} role="listbox" className="pp__list">
          {onCreatePatient && (
            <li className="pp__add-row">
              <button type="button" className="pp__add" onMouseDown={(e) => { e.preventDefault(); startAdd(); }}>
                + {t("picker.newPatient")}
              </button>
            </li>
          )}

          {matches.map((p, i) => (
            <li
              key={p.id}
              id={`${listId}-${p.id}`}
              role="option"
              aria-selected={i === active}
              className={`pp__item${i === active ? " pp__item--active" : ""}`}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(p);
              }}
              onMouseEnter={() => setActive(i)}
            >
              <span className="pp__avatar pp__avatar--sm" aria-hidden="true">{patientInitials(p)}</span>
              <span className="pp__item-text">
                <strong>{patientLabel(p)}</strong>
                {p.protocolNo && <span className="muted">#{p.protocolNo}</span>}
              </span>
            </li>
          ))}
          {matches.length === 0 && <li className="pp__empty">{emptyHint || t("picker.noMatch")}</li>}
          <li className="pp__hint">{t("picker.hint")}</li>
        </ul>
      )}
      {error && <span className="field__error">{error}</span>}
    </div>
  );
}
