/**
 * Grants a role to an existing account and activates it. Used once to create
 * the first super administrator (register normally, then run this), and as an
 * emergency tool. Every grant is written to the audit log.
 *
 *   npm run user:grant -- someone@example.com SUPER_ADMIN
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { RoleName } from "../src/generated/prisma/enums";

async function main() {
  const [email, role] = process.argv.slice(2);
  if (!email || !role || !(role in RoleName)) {
    console.error(`Usage: npm run user:grant -- <email> <${Object.keys(RoleName).join("|")}>`);
    process.exit(1);
  }
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
  try {
    const user = await db.user.findUnique({ where: { email: email.toLowerCase() } });
    if (!user) throw new Error(`No account with email ${email}. Register it first.`);
    await db.$transaction([
      db.userRole.upsert({
        where: { userId_role: { userId: user.id, role: role as RoleName } },
        update: {},
        create: { userId: user.id, role: role as RoleName },
      }),
      db.user.update({ where: { id: user.id }, data: { status: "ACTIVE" } }),
      db.auditLog.create({
        data: { action: "role.grant.cli", entityType: "user", entityId: user.id, after: { role, status: "ACTIVE" } },
      }),
    ]);
    console.log(`Granted ${role} to ${user.email} and activated the account.`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
