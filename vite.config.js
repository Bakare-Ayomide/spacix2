import { cpSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";

function copyStaticWebDirs() {
  return {
    name: "copy-static-web-dirs",
    closeBundle() {
      const webDir = resolve(import.meta.dirname, "web");
      const outDir = resolve(import.meta.dirname, "dist");
      for (const dir of ["data", "examples", "fonts"]) {
        const src = resolve(webDir, dir);
        const dest = resolve(outDir, dir);
        if (existsSync(src)) {
          cpSync(src, dest, { recursive: true });
        }
      }
    },
  };
}

export default {
  root: "web",
  base: "./",
  server: {
    host: "0.0.0.0",
    port: 3000,
    strictPort: true,
  },
  preview: {
    host: "0.0.0.0",
    port: 3000,
    strictPort: true,
  },
  build: {
    outDir: "../dist",
    emptyOutDir: true,
  },
  plugins: [tailwindcss(), copyStaticWebDirs()],
};
