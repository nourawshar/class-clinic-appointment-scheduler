// Creates the first admin account. Safe to run more than once.
// Usage: npm run seed   (optional: SEED_ADMIN_PASSWORD in server/.env, default admin123)
const bcrypt = require("bcryptjs");
const prisma = require("./db");

async function main() {
  const existing = await prisma.user.findUnique({ where: { username: "admin" } });
  if (existing) {
    console.log("Admin account already exists — nothing to do.");
    return;
  }
  const password = process.env.SEED_ADMIN_PASSWORD || "admin123";
  await prisma.user.create({
    data: {
      username: "admin",
      passwordHash: await bcrypt.hash(password, 10),
      firstName: "IT",
      lastName: "Admin",
      role: "admin",
    },
  });
  console.log("Created admin account: username 'admin'. Change the password after first login.");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
