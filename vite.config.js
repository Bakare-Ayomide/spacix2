import { cpSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";

function copyStaticWebDirs() {
  return {
    name: "copy-static-web-dirs",
    closeBundle() {
      const webDir = resolve(import.meta.dirname, "web");
      const outDir = resolve(import.meta.dirname, "dist");
      for (const dir of ["data", "examples", "fonts", "brand"]) {
        const src = resolve(webDir, dir);
        const dest = resolve(outDir, dir);
        if (existsSync(src)) {
          cpSync(src, dest, { recursive: true });
        }
      }
      const migrateSrc = resolve(import.meta.dirname, "php-api/migratesql.php");
      const migrateDest = resolve(outDir, "migratesql.php");
      if (existsSync(migrateSrc)) {
        cpSync(migrateSrc, migrateDest);
      }
      const htaccessSrc = resolve(webDir, ".htaccess");
      const htaccessDest = resolve(outDir, ".htaccess");
      if (existsSync(htaccessSrc)) {
        cpSync(htaccessSrc, htaccessDest);
      }
    },
  };
}

function maplibreWorkerAsset() {
  const workerSrc = resolve(
    import.meta.dirname,
    "node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs"
  );
  const workerRoute = "/assets/maplibre-gl-worker.mjs";

  return {
    name: "maplibre-worker-asset",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const pathname = (req.url || "").split("?")[0];
        if (pathname === workerRoute || pathname === `/@fs${workerSrc}`) {
          if (existsSync(workerSrc)) {
            res.statusCode = 200;
            res.setHeader("Content-Type", "text/javascript; charset=utf-8");
            res.setHeader("Cache-Control", "no-cache");
            res.end(readFileSync(workerSrc));
            return;
          }
        }
        next();
      });
    },
    closeBundle() {
      if (existsSync(workerSrc)) {
        const dest = resolve(import.meta.dirname, "dist/assets/maplibre-gl-worker.mjs");
        mkdirSync(dirname(dest), { recursive: true });
        cpSync(workerSrc, dest);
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
  plugins: [tailwindcss(), copyStaticWebDirs(), maplibreWorkerAsset()],
};
