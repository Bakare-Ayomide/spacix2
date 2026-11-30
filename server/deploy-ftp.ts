// Automated FTP deployment script uploading production contents directly to root path
import { Client } from "basic-ftp";
import { resolve, join } from "node:path";
import { readdirSync, statSync } from "node:fs";

async function deploy() {
  const client = new Client();
  client.ftp.verbose = true;

  const host = "ftp.ticketplaster.com";
  const user = "spacix@ticketplaster.com";
  const password = "@f33rinimi";
  const localDir = resolve(process.cwd(), "production");

  try {
    console.log(`[deploy-ftp] Connecting to FTP server ${host}:${21}...`);
    await client.access({
      host,
      port: 21,
      user,
      password,
      secure: false,
    });
    console.log("[deploy-ftp] FTP connection established successfully.");

    // FTP user root is already jailed to /home/aixdqvdz/spacix.ticketplaster.com
    console.log(`[deploy-ftp] Uploading contents of ${localDir} directly to domain root...`);

    const items = readdirSync(localDir);
    for (const item of items) {
      if (item === "." || item === "..") continue;
      const localPath = join(localDir, item);
      const stat = statSync(localPath);
      if (stat.isDirectory()) {
        try {
          await client.ensureDir(item);
        } catch {
          // directory might exist
        }
        await client.uploadFromDir(localPath);
        await client.cdup();
      } else {
        await client.uploadFrom(localPath, item);
      }
    }
    console.log("[deploy-ftp] Production files successfully deployed directly to root of domain.");
  } catch (err) {
    console.error("[deploy-ftp] FTP upload failed:", err);
    process.exit(1);
  } finally {
    client.close();
  }
}

deploy();
