import { useState } from "react";
import { useI18n, errorMessage } from "../i18n.jsx";
import { useAuth } from "../auth.jsx";
import { ErrorBanner } from "../ui.jsx";
import LangSwitch from "../components/LangSwitch.jsx";

export default function LoginPage() {
  const { t } = useI18n();
  const { signIn } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await signIn(username, password);
    } catch (err) {
      setError(errorMessage(err, t));
      setPassword("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login">
      <div className="login__card">
        <div className="login__top">
          <span className="brand__mark brand__mark--lg" aria-hidden="true">CC</span>
          <LangSwitch />
        </div>
        <h1>{t("app.name")}</h1>
        <p className="muted">{t("app.tagline")}</p>
        <h2 className="login__title">{t("auth.title")}</h2>
        <p className="muted">{t("auth.subtitle")}</p>

        <ErrorBanner message={error} />

        <form className="stack" onSubmit={submit}>
          <label className="field">
            <span className="field__label">{t("auth.username")}</span>
            <input
              className="input"
              autoComplete="username"
              autoFocus
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </label>
          <label className="field">
            <span className="field__label">{t("auth.password")}</span>
            <input
              className="input"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <button type="submit" className="btn btn--primary btn--block" disabled={busy}>
            {busy ? t("auth.signingIn") : t("auth.submit")}
          </button>
        </form>
      </div>
    </div>
  );
}
