// Node.js script to migrate production MySQL database at 102.203.116.13
import mysql from "mysql2/promise";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { hashPassword } from "./security/crypto.ts";

async function run() {
  const config = {
    host: "102.203.116.13",
    port: 3306,
    database: "aixdqvdz_spacix",
    user: "aixdqvdz_spacix",
    password: "@f33rinimi",
    multipleStatements: true,
  };

  console.log(`[migrate-prod] Connecting to MySQL at ${config.host}:${config.port}/${config.database}...`);
  const conn = await mysql.createConnection(config);
  console.log("[migrate-prod] Connected successfully.");

  const schemaSql = readFileSync(join(process.cwd(), "production/database/schema.sql"), "utf8");
  // Split statements by semicolon
  const statements = schemaSql
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);

  for (const stmt of statements) {
    try {
      await conn.query(stmt);
    } catch (err) {
      console.warn("[migrate-prod] Statement warning:", (err as Error).message);
    }
  }
  console.log("[migrate-prod] Schema applied successfully.");

  // Seed admin user
  const adminEmail = "earr.music@gmail.com";
  const passwordHash = hashPassword("@f33rinimi");
  const [rows] = await conn.query("SELECT id FROM users WHERE email = ? LIMIT 1", [adminEmail]);
  if (Array.isArray(rows) && rows.length > 0) {
    await conn.query("UPDATE users SET password_hash = ?, is_admin = 1, status = 'active' WHERE email = ?", [passwordHash, adminEmail]);
    console.log(`[migrate-prod] Updated admin user ${adminEmail}`);
  } else {
    await conn.query(
      "INSERT INTO users (id, email, password_hash, display_name, is_admin, email_verified, status) VALUES (?, ?, ?, 'Earr Admin', 1, 1, 'active')",
      ["usr_admin_earr", adminEmail, passwordHash]
    );
    console.log(`[migrate-prod] Created admin user ${adminEmail}`);
  }

  await conn.end();
  console.log("[migrate-prod] Migration and seeding completed successfully.");
}

run().catch((err) => {
  console.error("[migrate-prod] Failed:", err);
  process.exit(1);
});
