import { useI18n } from "../i18n.jsx";
import { useAuth } from "../auth.jsx";
import LangSwitch from "./LangSwitch.jsx";

export default function TopBar({ pages, current, onNavigate }) {
  const { t } = useI18n();
  const { user, signOut } = useAuth();

  return (
    <header className="topbar">
      <div className="topbar__inner">
        <div className="brand">
          <span className="brand__mark" aria-hidden="true">CC</span>
          <div className="brand__text">
            <strong>{t("app.name")}</strong>
            <span>{t("app.tagline")}</span>
          </div>
        </div>

        <nav className="nav" aria-label="Main">
          {pages.map((p) => (
            <button
              key={p.key}
              type="button"
              className={`nav__link${p.key === current ? " nav__link--active" : ""}`}
              aria-current={p.key === current ? "page" : undefined}
              onClick={() => onNavigate(p.key)}
            >
              {t(p.labelKey)}
            </button>
          ))}
        </nav>

        <div className="topbar__right">
          <LangSwitch />
          <div className="whoami">
            <span className="whoami__name">{user.firstName} {user.lastName}</span>
            <span className="tag">{t(`role.${user.role}`)}</span>
          </div>
          <button type="button" className="btn btn--ghost btn--sm" onClick={signOut}>
            {t("auth.signOut")}
          </button>
        </div>
      </div>
    </header>
  );
}
