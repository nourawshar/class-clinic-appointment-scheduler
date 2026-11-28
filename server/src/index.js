// Class Clinic appointment scheduler — API server.
const express = require("express");
const session = require("express-session");
const config = require("./config");
const prisma = require("./db");
const { HttpError } = require("./http");

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "100kb" }));

// Sessions live in memory: restarting the server signs everyone out.
app.set("trust proxy", 1);
app.use(
  session({
    name: "connect.sid",
    secret: config.sessionSecret,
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
