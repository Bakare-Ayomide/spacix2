// Automated FTP deployment script using basic-ftp
import { Client } from "basic-ftp";
import { resolve } from "node:path";

async function deploy() {
  const client = new Client();
  client.ftp.verbose = true;

  const host = "ftp.ticketplaster.com";
  const user = "spacix@ticketplaster.com";
  const password = "@f33rinimi";
  const remoteDir = "/home/aixdqvdz/spacix.ticketplaster.com";
  const localDir = resolve(process.cwd(), "production");

  try {
    console.log(`[deploy-ftp] Connecting to FTP server ${host}:${21}...`);
    await client.access({
      host,
      port: 21,
      user,
      password,
      secure: false, // Explicit FTP (not FTPS over control channel unless needed, basic-ftp handles plaintext or explicit TLS)
    });
    console.log("[deploy-ftp] FTP connection established successfully.");

    // Ensure remote directory exists or navigate to it
    await client.ensureDir(remoteDir);
    console.log(`[deploy-ftp] Uploading production files from ${localDir} to ${remoteDir}...`);

    await client.uploadFromDir(localDir);
    console.log("[deploy-ftp] Production files uploaded successfully via FTP.");
  } catch (err) {
    console.error("[deploy-ftp] FTP upload failed:", err);
    process.exit(1);
  } finally {
    client.close();
  }
}

deploy();
