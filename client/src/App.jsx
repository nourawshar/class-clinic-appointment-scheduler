import { Component, useState } from "react";
import { I18nProvider, useI18n } from "./i18n.jsx";
import { ToastProvider, Spinner } from "./ui.jsx";
import { AuthProvider, useAuth } from "./auth.jsx";
import { canSee } from "./permissions.js";
import TopBar from "./components/TopBar.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import SchedulePage from "./pages/SchedulePage.jsx";
import PatientsPage from "./pages/PatientsPage.jsx";
import StaffPage from "./pages/StaffPage.jsx";
import AuditPage from "./pages/AuditPage.jsx";

const PAGES = [
  { key: "schedule", labelKey: "nav.schedule", Component: SchedulePage, allowed: canSee.schedule },
  { key: "patients", labelKey: "nav.patients", Component: PatientsPage, allowed: canSee.patients },
  { key: "staff", labelKey: "nav.staff", Component: StaffPage, allowed: canSee.staff },
  { key: "audit", labelKey: "nav.audit", Component: AuditPage, allowed: canSee.audit },
];

/** A failing page shows a message instead of a blank screen. */
class PageBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error, info) {
    console.error("Page error:", error, info);
  }
  render() {
    if (this.state.error) {
      return (
        <div className="fatal">
          <h2>Something went wrong / Bir hata oluştu</h2>
          <p className="muted">{String(this.state.error.message)}</p>
          <button className="btn btn--primary" onClick={() => window.location.reload()}>
            Reload / Yenile
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function Shell() {
  const { user, ready } = useAuth();
  const { t } = useI18n();
  const [page, setPage] = useState("schedule");

  if (!ready) {
    return <div className="center"><Spinner /></div>;
  }
  if (!user) {
    return <LoginPage />;
  }

  const available = PAGES.filter((p) => p.allowed(user.role));
  const current = available.find((p) => p.key === page) || available[0];
  const CurrentPage = current.Component;

  return (
    <div className="app">
      <TopBar pages={available} current={current.key} onNavigate={setPage} />
      <main className="main">
        <PageBoundary key={current.key}>
          <CurrentPage />
        </PageBoundary>
      </main>
      <footer className="app-footer">{t("app.name")} · {t("app.tagline")}</footer>
    </div>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <ToastProvider>
        <AuthProvider>
          <Shell />
        </AuthProvider>
      </ToastProvider>
    </I18nProvider>
  );
}
