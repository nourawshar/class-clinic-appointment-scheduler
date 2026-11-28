// GET /api/health — process and database check (no login needed).
const express = require("express");
const prisma = require("../db");
const { wrap } = require("../http");

const router = express.Router();

router.get("/health", wrap(async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: "ok", database: "connected" });
  } catch (err) {
    res.status(503).json({ status: "error", database: "unreachable" });
  }
}));

module.exports = router;
