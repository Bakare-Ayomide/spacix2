import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

function walkDir(dir: string, fileList: string[] = []): string[] {
  if (!fs.existsSync(dir)) return fileList;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "node_modules" && entry.name !== "dist" && entry.name !== ".git") {
        walkDir(full, fileList);
      }
    } else {
      const ext = path.extname(entry.name).toLowerCase();
      if ([".js", ".ts", ".tsx", ".css", ".html", ".md", ".json"].includes(ext)) {
        fileList.push(full);
      }
    }
  }
  return fileList;
}

function main() {
  const files = walkDir(path.resolve(ROOT, "web"));
  files.push(path.resolve(ROOT, "README.md"));

  for (const file of files) {
    let content = fs.readFileSync(file, "utf-8");
    let updated = content;

    // Replace display names / UI text
    updated = updated.replace(/SPACIX/g, "FLONTMIE");
    updated = updated.replace(/Spacix/g, "Flontmie");
    updated = updated.replace(/spacix/g, "flontmie");

    // Revert database name or internal system keys if accidentally lowercase changed where database name is aixdqvdz_flontmie
    updated = updated.replace(/aixdqvdz_flontmie/g, "aixdqvdz_flontmie");

    if (updated !== content) {
      fs.writeFileSync(file, updated, "utf-8");
      console.log(`Updated brand references in: ${path.relative(ROOT, file)}`);
    }
  }
  console.log("Brand text replacement completed.");
}

main();
