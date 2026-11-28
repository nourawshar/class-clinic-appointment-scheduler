// Audit log viewer: admin only.
const express = require("express");
const prisma = require("../db");
const { requireRole } = require("../middleware/auth");
const { wrap } = require("../http");

const router = express.Router();

router.get("/audit", requireRole("admin"), wrap(async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 200, 1), 500);
  const logs = await prisma.auditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
    include: { user: { select: { username: true, firstName: true, lastName: true } } },
  });
  res.json({ logs });
}));

module.exports = router;
