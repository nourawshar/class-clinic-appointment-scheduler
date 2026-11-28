// Audit trail: every create, update, delete, status change and login is recorded.
const prisma = require("../db");

async function writeAudit(userId, action, entityType, entityId, details = {}) {
  await prisma.auditLog.create({
    data: {
      userId: userId || null,
      action,
      entityType,
      entityId: entityId || null,
      // Drop undefined keys: Prisma JSON fields do not accept them.
      details: JSON.parse(JSON.stringify(details)),
    },
  });
}

module.exports = { writeAudit };
