import "dotenv/config";
import { Client } from "basic-ftp";
import fs from "node:fs";

async function testFtp() {
  console.log("Testing direct FTP connection and upload to", process.env.FTP_HOST);
  const ftp = new Client(15000);
  ftp.ftp.verbose = true;

  try {
    await ftp.access({
      host: process.env.FTP_HOST,
      port: Number(process.env.FTP_PORT || "21"),
      user: process.env.FTP_USER,
      password: process.env.FTP_PASSWORD,
      secure: true,
      secureOptions: { rejectUnauthorized: false }
    });
    console.log("FTP connected successfully!");

    const rawRoot = process.env.FTP_REMOTE_ROOT?.trim();
    if (rawRoot && rawRoot !== ".") {
      console.log("Ensuring and changing to remote root:", rawRoot);
      await ftp.ensureDir(rawRoot);
      await ftp.cd(rawRoot);
    }

    const testFile = "test-live-upload.txt";
    fs.writeFileSync(testFile, "Hello from Flontmie deployment test at " + new Date().toISOString());

    console.log("Uploading test file...");
    await ftp.uploadFrom(testFile, "test-live-upload.txt");
    console.log("Test file uploaded successfully!");

    const list = await ftp.list();
    console.log("Remote directory listing:", list.map(item => item.name));

    fs.unlinkSync(testFile);
  } catch (err) {
    console.error("FTP TEST FAILED:", err);
  } finally {
    ftp.close();
  }
}

testFtp();
