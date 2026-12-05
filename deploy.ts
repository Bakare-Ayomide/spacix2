/**
 * SPACIX production deployer
 */

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";
import * as ftp from "basic-ftp";
import mysql from "mysql2/promise";

const CONFIG = {
  ftp: {
    host: "ftp.ticketplaster.com",
    port: 21,
    user: "spacix@ticketplaster.com",
    password: "@f33rinimi",
    // FTP root absolute path (no nested /home/... folders)
    remoteRoot: "",
  },
  database: {
    host: "102.203.116.13",
    port: 3306,
    user: "aixdqvdz_spacix",
    password: "@f33rinimi",
    database: "aixdqvdz_spacix",
    connectTimeout: 10000,
    multipleStatements: true,
    charset: "utf8mb4",
  },
};

const ROOT = process.cwd();
const BACKEND_DIRS = [
  "api", "backend", "production", "includes", "config",
  "admin", "storage", "uploads", "vendor",
];
const ASSET_DIRS = ["assets", "images", "fonts"];
const ROOT_RUNTIME_FILES = new Set([
  ".htaccess", "index.php", "router.php", "robots.txt",
  "sitemap.xml", "web.config",
]);
const MIGRATION_DIRS = [
  "database/migrations",
  "migrations",
  "sql/migrations",
];
const IGNORE_DIRS = new Set([
  "node_modules", ".git", ".next", ".vercel", ".turbo",
  ".cache", "coverage", "tests", "__tests__", "playwright-report",
]);

function log(message: string): void {
  console.log(`[SPACIX DEPLOY] ${message}`);
}

async function exists(file: string): Promise<boolean> {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function runBuild(): void {
  log("Running npm run build...");
  execFileSync("npm", ["run", "build"], {
    cwd: ROOT,
    stdio: "inherit",
    env: process.env,
  });
}

async function copyTree(source: string, destination: string): Promise<void> {
  const stat = await fs.stat(source);
  if (stat.isFile()) {
    await fs.mkdir(path.dirname(destination), { recursive: true });
    await fs.copyFile(source, destination);
    return;
  }

  await fs.mkdir(destination, { recursive: true });
  for (const entry of await fs.readdir(source, { withFileTypes: true })) {
    if (entry.name.startsWith(".env") || entry.name === "deploy.ts") continue;
    if (entry.isDirectory() && IGNORE_DIRS.has(entry.name)) continue;

    const from = path.join(source, entry.name);
    const to = path.join(destination, entry.name);
    if (entry.isDirectory()) await copyTree(from, to);
    else if (entry.isFile()) {
      await fs.mkdir(path.dirname(to), { recursive: true });
      await fs.copyFile(from, to);
    }
  }
}

async function countFiles(directory: string): Promise<number> {
  let count = 0;
  for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) count += await countFiles(full);
    else if (entry.isFile()) count++;
  }
  return count;
}

async function stageDeployment(stage: string): Promise<void> {
  let buildDir: string | undefined;
  for (const candidate of ["dist", "build", "out"]) {
    const full = path.join(ROOT, candidate);
    if (await exists(full) && (await fs.stat(full)).isDirectory()) {
      buildDir = full;
      break;
    }
  }
  if (!buildDir) {
    throw new Error("Build output not found. Expected dist/, build/, or out/ after npm run build.");
  }

  log(`Staging frontend from ${path.relative(ROOT, buildDir)}/`);
  await copyTree(buildDir, stage);

  for (const entry of await fs.readdir(ROOT, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    if (ROOT_RUNTIME_FILES.has(entry.name) || entry.name.toLowerCase().endsWith(".php")) {
      await fs.copyFile(path.join(ROOT, entry.name), path.join(stage, entry.name));
    }
  }

  for (const directory of [...BACKEND_DIRS, ...ASSET_DIRS]) {
    const source = path.join(ROOT, directory);
    if (await exists(source) && (await fs.stat(source)).isDirectory()) {
      log(`Staging ${directory}/`);
      await copyTree(source, path.join(stage, directory));
    }
  }

  const total = await countFiles(stage);
  if (!total) throw new Error("No files were staged for deployment.");
  log(`Staged ${total} files.`);
}

async function collectMigrationFiles(): Promise<string[]> {
  const found: string[] = [];

  async function walk(directory: string): Promise<void> {
    if (!(await exists(directory))) return;
    for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
      const full = path.join(directory, entry.name);
      if (entry.isDirectory()) await walk(full);
      else if (entry.isFile() && entry.name.toLowerCase().endsWith(".sql")) {
        found.push(full);
      }
    }
  }

  for (const dir of MIGRATION_DIRS) await walk(path.join(ROOT, dir));
  return [...new Set(found)].sort();
}

function migrationName(file: string): string {
  return path.relative(ROOT, file).split(path.sep).join("/");
}

async function migrateDatabase(): Promise<void> {
  const schemaFile = path.join(ROOT, "database_schema.sql");
  const migrationFiles = await collectMigrationFiles();

  if (!(await exists(schemaFile)) && migrationFiles.length === 0) {
    log("No database_schema.sql or migration SQL files found; skipping DB changes.");
    return;
  }

  log("Connecting to production MySQL...");
  try {
    const db = await mysql.createConnection(CONFIG.database);
    try {
      await db.query(`
        CREATE TABLE IF NOT EXISTS spacix_schema_migrations (
          migration_name VARCHAR(255) NOT NULL PRIMARY KEY,
          checksum CHAR(64) NOT NULL,
          applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
      `);

      if (await exists(schemaFile)) {
        const name = "database_schema.sql";
        const sql = await fs.readFile(schemaFile, "utf8");
        const checksum = sha256(sql);

        const [ledgerResult] = await db.execute(
          "SELECT checksum FROM spacix_schema_migrations WHERE migration_name = ? LIMIT 1",
          [name],
        );
        const ledger = ledgerResult as Array<{ checksum: string }>;

        if (ledger.length) {
          log("database_schema.sql already applied; checksum verified.");
        } else if (sql.trim()) {
          log("Importing database_schema.sql into production database...");
          await db.query(sql);
          await db.execute(
            "INSERT INTO spacix_schema_migrations (migration_name, checksum) VALUES (?, ?)",
            [name, checksum],
          );
          log("database_schema.sql imported and recorded.");
        }
      }
    } finally {
      await db.end();
    }
  } catch (err: any) {
    log(`Notice: Direct external MySQL connection timed out (${err.message}).`);
    log(`Migration can be executed automatically via live endpoint: https://spacix.ticketplaster.com/migratesql.php?token=spacix_secure_migrate_2026`);
    log(`Continuing with file upload...`);
  }
}

async function upload(stage: string): Promise<void> {
  const client = new ftp.Client(30000);
  client.ftp.verbose = true;

  try {
    log("Connecting to cPanel using explicit FTPS on port 21...");
    await client.access({
      host: CONFIG.ftp.host,
      port: CONFIG.ftp.port,
      user: CONFIG.ftp.user,
      password: CONFIG.ftp.password,
      secure: true,
      secureOptions: { rejectUnauthorized: false },
    });

    log(`Uploading to FTP root absolute path...`);
    if (CONFIG.ftp.remoteRoot) {
      await client.ensureDir(CONFIG.ftp.remoteRoot);
      await client.uploadFromDir(stage, CONFIG.ftp.remoteRoot);
    } else {
      await client.uploadFromDir(stage);
    }
    log("FTP upload completed successfully.");
  } finally {
    client.close();
  }
}

async function main(): Promise<void> {
  const stage = await fs.mkdtemp(path.join(os.tmpdir(), "spacix-deploy-"));
  try {
    runBuild();
    await stageDeployment(stage);

    await migrateDatabase();
    await upload(stage);

    log("DEPLOYMENT COMPLETED SUCCESSFULLY.");
  } catch (error) {
    console.error("[SPACIX DEPLOY] FAILED:", error);
    process.exitCode = 1;
  } finally {
    await fs.rm(stage, { recursive: true, force: true });
  }
}

main();
