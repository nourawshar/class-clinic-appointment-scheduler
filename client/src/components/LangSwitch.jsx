import { useI18n } from "../i18n.jsx";

export default function LangSwitch() {
  const { locale, setLocale, t } = useI18n();
  return (
    <div className="lang" role="group" aria-label={t("lang.label")}>
      {["en", "tr"].map((code) => (
        <button
          key={code}
          type="button"
          className={`lang__btn${locale === code ? " lang__btn--on" : ""}`}
          aria-pressed={locale === code}
          onClick={() => setLocale(code)}
        >
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
