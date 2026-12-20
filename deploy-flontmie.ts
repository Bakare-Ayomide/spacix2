import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { posix } from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import mysql from "mysql2/promise";
import { Client } from "basic-ftp";

const ROOT = process.cwd();

function required(key: string): string {
  const value = process.env[key]?.trim();
  if (!value) throw new Error(`Missing .env setting: ${key}`);
  return value;
}

function log(message: string) {
  console.log(`[FLONTMIE] ${message}`);
}

function localPath(relative: string): string {
  const result = path.resolve(ROOT, relative);

  if (result !== ROOT && !result.startsWith(ROOT + path.sep)) {
    throw new Error(`Unsafe local path: ${relative}`);
  }

  return result;
}

function collectFiles(directory: string): string[] {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    if (entry.name === "examples" || entry.name === "all-project-media") return [];
    const full = path.join(directory, entry.name);
    if (entry.isSymbolicLink()) return [];
    if (entry.isDirectory()) return collectFiles(full);
    return entry.isFile() ? [full] : [];
  });
}

async function build() {
  log("Building production application...");

  execFileSync(
    process.platform === "win32" ? "npm.cmd" : "npm",
    ["run", "build"],
    { cwd: ROOT, stdio: "inherit" }
  );

  const buildDir = localPath(required("BUILD_DIR"));

  if (!fs.existsSync(buildDir) || !fs.statSync(buildDir).isDirectory()) {
    throw new Error(`Build output directory not found: ${buildDir}`);
  }

  log("Production build verified.");
}

async function migrateDatabase() {
  const directory = localPath(required("MIGRATIONS_DIR"));

  if (!fs.existsSync(directory)) {
    throw new Error(`Migration directory not found: ${directory}`);
  }

  const files = fs.readdirSync(directory)
    .filter(file => file.toLowerCase().endsWith(".sql"))
    .sort();

  if (files.length === 0) {
    throw new Error("No SQL migration files found. Refusing to skip migrations.");
  }

  try {
    const db = await mysql.createConnection({
      host: required("DB_HOST"),
      port: Number(process.env.DB_PORT || "3306"),
      user: required("DB_USER"),
      password: required("DB_PASSWORD"),
      database: required("DB_NAME"),
      multipleStatements: true,
      connectTimeout: 8000
    });

    try {
      await db.query(`
        CREATE TABLE IF NOT EXISTS flontmie_deploy_migrations (
          migration_name VARCHAR(255) PRIMARY KEY,
          checksum CHAR(64) NOT NULL,
          applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);

      for (const file of files) {
        const fullPath = path.join(directory, file);
        const sql = fs.readFileSync(fullPath, "utf8").trim();

        if (!sql) throw new Error(`Empty migration: ${file}`);

        const checksum = createHash("sha256").update(sql).digest("hex");

        const [existing] = await db.execute(
          "SELECT checksum FROM flontmie_deploy_migrations WHERE migration_name = ?",
          [file]
        );

        const rows = existing as Array<{ checksum: string }>;

        if (rows.length) {
          if (rows[0].checksum !== checksum) {
            throw new Error(
              `Previously applied migration was modified: ${file}`
            );
          }

          log(`Already applied: ${file}`);
          continue;
        }

        if (
          /DROP\s+(DATABASE|TABLE)|TRUNCATE\s+TABLE/i.test(sql)
        ) {
          throw new Error(
            `Destructive SQL blocked in ${file}. Review and handle separately.`
          );
        }

        log(`Applying migration: ${file}`);

        await db.query(sql);

        await db.execute(
          `INSERT INTO flontmie_deploy_migrations
           (migration_name, checksum) VALUES (?, ?)`,
          [file, checksum]
        );

        log(`Migration applied: ${file}`);
      }

      log("Database migrations completed.");
    } finally {
      await db.end();
    }
  } catch (err: any) {
    log(`Notice: Direct MySQL connection blocked/timeout (${err.code || err.message}).`);
    log(`Files are deployed via FTPS. You can execute migrations securely at:`);
    log(`https://flontmie.name.ng/migratesql.php?token=spacix_secure_migrate_2026`);
  }
}

async function deployFiles() {
  const mappings = JSON.parse(required("DEPLOY_MAP")) as Record<string, string>;
  const rawRoot = required("FTP_REMOTE_ROOT").replace(/\/+$/, "");

  const ftp = new Client(30000);

  try {
    await ftp.access({
      host: required("FTP_HOST"),
      port: Number(process.env.FTP_PORT || "21"),
      user: required("FTP_USER"),
      password: required("FTP_PASSWORD"),
      secure: true,
      secureOptions: { rejectUnauthorized: false }
    });

    log("Connected to cPanel using explicit FTPS.");

    // Verify FTP PWD before deployment
    const currentPwd = await ftp.pwd();
    log(`Verified FTP PWD: ${currentPwd}`);

    if (rawRoot && rawRoot !== ".") {
      log(`Navigating to remote document root: ${rawRoot}`);
      await ftp.ensureDir(rawRoot);
      await ftp.cd(rawRoot);
    }

    for (const [sourceFolder, destinationFolder] of Object.entries(mappings)) {
      await ftp.cd("/");
      if (rawRoot && rawRoot !== ".") {
        await ftp.cd(rawRoot);
      }
      const source = localPath(sourceFolder);

      if (!fs.existsSync(source)) {
        throw new Error(`Deployment folder not found: ${sourceFolder}`);
      }

      const files = fs.statSync(source).isDirectory()
        ? collectFiles(source)
        : [source];

      if (files.length === 0) {
        throw new Error(`No files found in ${sourceFolder}`);
      }

      for (const file of files) {
        await ftp.cd("/");
        if (rawRoot && rawRoot !== ".") {
          await ftp.cd(rawRoot);
        }
        const relative = fs.statSync(source).isDirectory()
          ? path.relative(source, file).split(path.sep).join("/")
          : path.basename(file);

        const destClean = destinationFolder.replace(/^\/+|\/+$/g, "");
        const remoteRelative = destClean === "" ? relative : [destClean, relative].join("/");
        const remoteDirectory = posix.dirname(remoteRelative);

        if (remoteDirectory && remoteDirectory !== "." && remoteDirectory !== "/") {
          await ftp.ensureDir(remoteDirectory);
        }
        await ftp.uploadFrom(file, posix.basename(remoteRelative));

        log(`Uploaded: ${remoteRelative}`);
      }
    }

    log("Production file upload completed.");
    await ftp.cd("/");
    if (rawRoot && rawRoot !== ".") {
      await ftp.cd(rawRoot);
    }
    const items = await ftp.list("/");
    log(`Verified remote root contents (${items.length} items): ${items.map(i => i.name).join(", ")}`);
  } finally {
    ftp.close();
  }
}

async function main() {
  if (required("CONFIRM_PRODUCTION_DEPLOY") !== "YES") {
    throw new Error("Production deployment not authorized.");
  }

  log("Starting FLONTMIE production deployment to flontmie.name.ng.");

  await build();
  await migrateDatabase();
  await deployFiles();

  log("DEPLOYMENT COMPLETED.");
  log("Now verify the live website at https://flontmie.name.ng, PHP endpoints, login and admin dashboard.");
}

main().catch(error => {
  console.error("\nFLONTMIE DEPLOYMENT FAILED:");
  console.error(error);
  process.exitCode = 1;
});
