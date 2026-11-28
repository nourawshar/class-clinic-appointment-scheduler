// Session authentication and role checks.
// The user is re-read from the database on every request, so a deactivated
// account loses access immediately instead of at its next login.
const prisma = require("../db");
const { fail, wrap } = require("../http");

const requireAuth = wrap(async (req, res, next) => {
  if (!req.session || !req.session.userId) fail(401, "UNAUTHENTICATED", "Please sign in");
  const user = await prisma.user.findUnique({ where: { id: req.session.userId } });
  if (!user || !user.isActive) {
    req.session.destroy(() => {});
    fail(401, "UNAUTHENTICATED", "Please sign in");
  }
  req.user = user;
  next();
});

/** requireRole("admin", "coordinator") -> only those roles pass. */
function requireRole(...roles) {
  return [
    requireAuth,
    (req, res, next) => {
      if (!roles.includes(req.user.role)) fail(403, "FORBIDDEN", "You do not have permission for this action");
      next();
    },
  ];
}

module.exports = { requireAuth, requireRole };
