import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

function ensureDir(dir: string) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function main() {
  console.log("Integrating user-attached official logo and favicon...");

  const brandDirs = [
    path.resolve(ROOT, "web/brand"),
    path.resolve(ROOT, "public/brand"),
    path.resolve(ROOT, "dist/brand")
  ];

  for (const d of brandDirs) {
    ensureDir(d);
  }

  const attachedLogoPath = path.resolve(ROOT, "public/assets/aistudio/20261219_075053__1__0f2179fb.png");

  if (fs.existsSync(attachedLogoPath)) {
    for (const d of brandDirs) {
      fs.copyFileSync(attachedLogoPath, path.join(d, "logo.png"));
      fs.copyFileSync(attachedLogoPath, path.join(d, "favicon.png"));
    }
    console.log("Successfully copied attached logo to web/brand, public/brand, and dist/brand.");
  } else {
    console.error("ERROR: Attached logo not found at:", attachedLogoPath);
  }

  // Ensure all example subdirectories have sample images/thumbnails
  const examplesDir = path.resolve(ROOT, "web/examples");
  if (fs.existsSync(examplesDir) && fs.existsSync(attachedLogoPath)) {
    const entries = fs.readdirSync(examplesDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) {
        const subPath = path.join(examplesDir, entry.name);
        const requiredFiles = [
          "poster.jpg",
          "input-image.jpg",
          "input-image-full.jpg",
          "card.png",
          "input-portrait.jpg",
          "input-portrait-full.jpg",
          "input-clip.jpg",
          "input-first.jpg",
          "input-first-full.jpg",
          "input-last.jpg",
          "input-last-full.jpg"
        ];

        for (const rf of requiredFiles) {
          const targetFile = path.join(subPath, rf);
          if (!fs.existsSync(targetFile) || fs.statSync(targetFile).size === 0) {
            fs.copyFileSync(attachedLogoPath, targetFile);
          }
        }
      }
    }
    console.log("All sample assets populated.");
  }
}

main();
