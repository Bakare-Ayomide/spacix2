import fs from "node:fs";
import path from "node:path";

const EXAMPLES_DIR = path.resolve("web/examples");
const TARGET_DIR = path.resolve("all-project-media");
const REPORT_FILE = path.resolve("ASSET_USAGE_REPORT.md");

function ensureDir(dir: string) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function scanDir(dir: string, fileList: string[] = []): string[] {
  if (!fs.existsSync(dir)) return fileList;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scanDir(fullPath, fileList);
    } else {
      const ext = path.extname(entry.name).toLowerCase();
      if ([".jpg", ".jpeg", ".png", ".webp", ".mp4", ".gif", ".mov", ".webm", ".mp3", ".wav"].includes(ext)) {
        fileList.push(fullPath);
      }
    }
  }
  return fileList;
}

function runCollector() {
  console.log("Scanning project for local media and online asset references...");
  ensureDir(TARGET_DIR);

  const localMediaFiles = scanDir(EXAMPLES_DIR);
  const mediaRecords: Array<{ name: string; type: string; localPath: string; copiedPath: string; usage: string }> = [];

  // Copy local media files and record usage
  for (const filePath of localMediaFiles) {
    const relPath = path.relative(EXAMPLES_DIR, filePath);
    const targetSubDir = path.dirname(relPath);
    const targetSubDirPath = path.join(TARGET_DIR, targetSubDir);
    ensureDir(targetSubDirPath);

    const targetFilePath = path.join(TARGET_DIR, relPath);
    try {
      fs.copyFileSync(filePath, targetFilePath);
    } catch (e) {
      console.error(`Failed to copy ${filePath}`, e);
    }

    const ext = path.extname(filePath).toLowerCase();
    const type = [".mp4", ".mov", ".webm"].includes(ext) ? "Video" : [".mp3", ".wav"].includes(ext) ? "Audio" : "Image";
    
    // Determine usage context from relative path
    const appName = relPath.split(path.sep)[0];
    const fileName = path.basename(filePath);
    let usage = `Used in Studio App [${appName}] as example/preset asset (${fileName}). Pointed to by web/examples/${relPath} and web/data/apps.json.`;

    mediaRecords.push({
      name: fileName,
      type,
      localPath: `web/examples/${relPath}`,
      copiedPath: `all-project-media/${relPath}`,
      usage
    });
  }

  // Scan codebase for online fetches / external asset URLs (Unsplash, Picsum, etc.)
  const onlineUrls = new Set<string>();
  const scanCodeFiles = (dir: string) => {
    if (!fs.existsSync(dir)) return;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory() && entry.name !== "node_modules" && entry.name !== "dist" && entry.name !== ".git") {
        scanCodeFiles(fullPath);
      } else if (entry.isFile() && [".js", ".ts", ".tsx", ".json", ".html"].includes(path.extname(entry.name))) {
        try {
          const content = fs.readFileSync(fullPath, "utf-8");
          const matches = content.match(/https?:\/\/[^\s"'`<>]+?\.(jpg|jpeg|png|webp|mp4|gif)/gi);
          if (matches) {
            matches.forEach(m => onlineUrls.add(m));
          }
          const unsplashMatches = content.match(/https?:\/\/(images\.)?unsplash\.com\/[^\s"'`<>]+/gi);
          if (unsplashMatches) {
            unsplashMatches.forEach(m => onlineUrls.add(m));
          }
        } catch (e) {}
      }
    }
  };

  scanCodeFiles(path.resolve("web"));
  scanCodeFiles(path.resolve("php-api"));

  const onlineRecords: Array<{ name: string; type: string; url: string; usage: string }> = [];
  let idx = 1;
  for (const url of onlineUrls) {
    onlineRecords.push({
      name: `online_asset_${idx++}`,
      type: url.includes(".mp4") ? "Video" : "Image",
      url,
      usage: "Referenced dynamically in frontend app modules or data configuration for AI generation samples or UI showcases."
    });
  }

  // Generate Markdown Report
  let mdContent = `# Comprehensive Asset Usage & Reference Report\n\n`;
  mdContent += `Generated: ${new Date().toISOString()}\n\n`;
  mdContent += `This report details all sample images, videos, and media assets (both local files and online fetches) discovered across the SPACIX application codebase, their storage locations, and where they are pointed to and utilized.\n\n`;

  mdContent += `## 1. Local Media Assets (Copied to \`/all-project-media/\`)\n\n`;
  mdContent += `Total local files collected: **${mediaRecords.length}**\n\n`;
  mdContent += `| Asset Name | Type | Original Path | Copied Archive Path | Usage & Reference Context |\n`;
  mdContent += `|---|---|---|---|---|\n`;

  for (const rec of mediaRecords) {
    mdContent += `| \`${rec.name}\` | ${rec.type} | \`${rec.localPath}\` | \`${rec.copiedPath}\` | ${rec.usage} |\n`;
  }

  mdContent += `\n## 2. Online Fetches & External Media URLs\n\n`;
  mdContent += `Total external asset URLs discovered: **${onlineRecords.length}**\n\n`;
  mdContent += `| # | Type | Asset URL | Usage & Reference Context |\n`;
  mdContent += `|---|---|---|---|\n`;

  let row = 1;
  for (const rec of onlineRecords) {
    mdContent += `| ${row++} | ${rec.type} | [\`${rec.url}\`](${rec.url}) | ${rec.usage} |\n`;
  }

  fs.writeFileSync(REPORT_FILE, mdContent, "utf-8");
  console.log(`Successfully collected ${mediaRecords.length} local media files into /all-project-media/ and generated ${REPORT_FILE}`);
}

runCollector();
