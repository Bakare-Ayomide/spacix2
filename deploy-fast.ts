import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { Client } from "basic-ftp";

const CONFIG = {
  ftp: {
    host: "ftp.ticketplaster.com",
    port: 21,
    user: "spacix@ticketplaster.com",
    password: "@f33rinimi",
    // FTP root absolute path (no nested /home/ folders)
    remoteRoot: "",
  },

  paths: {
    frontend: path.resolve("dist"),
    frontendEntry: path.resolve("dist/index.html"),
    api: path.resolve("production/api"),
    htaccess: path.resolve("production/.htaccess"),
  },

  deployment: {
    buildBeforeDeploy: true,
    uploadFrontend: true,
    uploadApi: true,
    uploadHtaccess: true,
  },
};

function log(message: string): void {
  console.log(`[SPACIX DEPLOY] ${message}`);
}

function fail(message: string): never {
  throw new Error(message);
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function buildFrontend(): void {
  if (!CONFIG.deployment.buildBeforeDeploy) {
    return;
  }
  log("Building SPACIX frontend for production...");
  execFileSync(
    process.platform === "win32" ? "npm.cmd" : "npm",
    ["run", "build"],
    { stdio: "inherit" }
  );
  log("Frontend production build completed.");
}

function validateLocalFiles(): void {
  log("Validating deployment files...");
  if (CONFIG.deployment.uploadFrontend) {
    if (!fs.existsSync(CONFIG.paths.frontend)) fail("Frontend dist directory does not exist.");
    if (!fs.existsSync(CONFIG.paths.frontendEntry)) fail("Frontend dist/index.html does not exist.");
  }
  if (CONFIG.deployment.uploadApi && !fs.existsSync(CONFIG.paths.api)) {
    fail("Production API directory does not exist.");
  }
  log("Local deployment files validated.");
}

async function connectFTP(client: Client): Promise<void> {
  log("Connecting to FTP server using explicit FTPS...");
  await client.access({
    host: CONFIG.ftp.host,
    port: CONFIG.ftp.port,
    user: CONFIG.ftp.user,
    password: CONFIG.ftp.password,
    secure: true,
    secureOptions: { rejectUnauthorized: false },
  });
  log("Secure FTPS connection established.");
}

async function deploy(): Promise<void> {
  const client = new Client();
  client.ftp.verbose = false;

  try {
    log("==============================================");
    log("       SPACIX PRODUCTION DEPLOYMENT");
    log("==============================================");

    buildFrontend();
    validateLocalFiles();

    await connectFTP(client);

    if (CONFIG.ftp.remoteRoot) {
      await client.ensureDir(CONFIG.ftp.remoteRoot);
      await client.cd(CONFIG.ftp.remoteRoot);
    } else {
      await client.cd("/");
    }

    if (CONFIG.deployment.uploadFrontend) {
      log("Uploading frontend build to FTP root...");
      await client.uploadFromDir(CONFIG.paths.frontend);
    }

    if (CONFIG.deployment.uploadApi) {
      log("Uploading PHP API to /api...");
      await client.ensureDir("api");
      await client.uploadFromDir(CONFIG.paths.api, "api");
    }

    if (CONFIG.deployment.uploadHtaccess && fs.existsSync(CONFIG.paths.htaccess)) {
      log("Uploading .htaccess...");
      await client.uploadFrom(CONFIG.paths.htaccess, ".htaccess");
    }

    log("==============================================");
    log("       SPACIX DEPLOYMENT SUCCESSFUL");
    log("==============================================");
  } catch (error: unknown) {
    log("==============================================");
    log("       SPACIX DEPLOYMENT FAILED");
    log("==============================================");
    console.error(getErrorMessage(error));
    throw error;
  } finally {
    client.close();
  }
}

deploy().catch((error: unknown) => {
  console.error("[SPACIX DEPLOYMENT ERROR]", getErrorMessage(error));
  process.exitCode = 1;
});
