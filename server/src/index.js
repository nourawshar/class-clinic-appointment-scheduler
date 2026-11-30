// Class Clinic appointment scheduler — API server.
const fs = require("fs");
const path = require("path");
const express = require("express");
const session = require("express-session");
const config = require("./config");
const prisma = require("./db");
const { HttpError } = require("./http");

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "100kb" }));

// Behind Caddy, so the client IP and the HTTPS flag come from the proxy headers.
app.set("trust proxy", 1);

// Sessions are stored in PostgreSQL, so a restart does not sign everyone out.
const pgOptions = { connectionString: config.databaseUrl, max: 10 };
const PgSession = require("connect-pg-simple")(session);
const sessionStore = new PgSession({
  pool: new (require("pg").Pool)(pgOptions),
  tableName: "session",
  createTableIfMissing: true,
});

app.use(
  session({
    name: "connect.sid",
    secret: config.sessionSecret,
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: config.cookieSecure,
      maxAge: 12 * 60 * 60 * 1000, // 12 hours
    },
  })
);

// Basic security headers. No inline scripts are used, so the policy can be strict.
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "same-origin");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'"
  );
  next();
});

app.use("/api", require("./routes/health"));
app.use("/api", require("./routes/auth"));
app.use("/api", require("./routes/doctors"));
app.use("/api", require("./routes/patients"));
app.use("/api", require("./routes/users"));
app.use("/api", require("./routes/appointments"));
app.use("/api", require("./routes/audit"));

app.use("/api", (req, res) => {
  res.status(404).json({ error: "Not found", code: "NOT_FOUND" });
});

// The built React app (client/dist copied to ./public by the Dockerfile).
const publicDir = path.join(__dirname, "..", "public");
if (fs.existsSync(publicDir)) {
  app.use(express.static(publicDir, { index: false, maxAge: "1h" }));
  app.get("*", (req, res) => res.sendFile(path.join(publicDir, "index.html")));
}

// Single place that turns errors into JSON the client can translate.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, code: err.code, ...err.extra });
  }
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Malformed JSON", code: "BAD_JSON" });
  }
  if (err.code === "P2002") {
    return res.status(409).json({ error: "Duplicate value", code: "DUPLICATE" });
  }
  if (err.code === "P2025") {
    return res.status(404).json({ error: "Not found", code: "NOT_FOUND" });
  }
  console.error("Unhandled error:", err);
  res.status(500).json({ error: "Internal server error", code: "SERVER_ERROR" });
});

app.listen(config.port, "0.0.0.0", () => {
  console.log(`Class Clinic API listening on http://localhost:${config.port}`);
  prisma.$connect().then(
    () => console.log("Database: connected"),
    (err) => console.error("Database: NOT connected —", err.message)
  );
});
