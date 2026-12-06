const fs = require('node:fs');
const path = require('node:path');
const { execSync } = require('node:child_process');

const prodDir = path.resolve('production');

function copyRecursive(src, dest, skipDirs = []) {
  if (!fs.existsSync(src)) return;
  const stats = fs.statSync(src);
  if (stats.isDirectory()) {
    const dirName = path.basename(src);
    if (skipDirs.includes(dirName)) return;
    if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
    for (const file of fs.readdirSync(src)) {
      copyRecursive(path.join(src, file), path.join(dest, file), skipDirs);
    }
  } else {
    fs.copyFileSync(src, dest);
  }
}

function buildProductionPackage() {
  console.log('Step 1: Running "npm run build" for production frontend compilation...');
  execSync('npm run build', { stdio: 'inherit' });

  console.log('Step 2: Preparing /production directory from dist/, web/, php-api/, and migrations/...');
  if (fs.existsSync(prodDir)) {
    fs.rmSync(prodDir, { recursive: true, force: true });
  }
  fs.mkdirSync(prodDir, { recursive: true });

  const distDir = path.resolve('dist');
  if (!fs.existsSync(distDir)) {
    throw new Error('dist/ directory not found after build!');
  }
  copyRecursive(distDir, prodDir);

  const webDir = path.resolve('web');
  for (const dirName of ['data', 'examples', 'fonts']) {
    copyRecursive(path.join(webDir, dirName), path.join(prodDir, dirName));
  }

  const phpApiDir = path.resolve('php-api');
  if (!fs.existsSync(phpApiDir)) {
    throw new Error('php-api/ directory not found!');
  }
  copyRecursive(phpApiDir, prodDir);

  const migrationsDir = path.resolve('migrations');
  if (fs.existsSync(migrationsDir)) {
    copyRecursive(migrationsDir, path.join(prodDir, 'migrations'));
  }

  const schemaPath = path.resolve('database_schema.sql');
  if (fs.existsSync(schemaPath)) {
    fs.copyFileSync(schemaPath, path.join(prodDir, 'database_schema.sql'));
  }

  console.log('Production package prepared successfully at /production!');
}

buildProductionPackage();
