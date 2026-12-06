const fs = require('node:fs');
const path = require('node:path');
const { execSync } = require('node:child_process');
const { Client } = require('basic-ftp');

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

async function prepareAndDeploy() {
  console.log('Step 1: Running "npm run build" to compile latest frontend changes...');
  execSync('npm run build', { stdio: 'inherit' });

  console.log('Step 2: Preparing /production packaging directory...');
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

  // Copy single-source-of-truth PHP backend & .htaccess
  const phpApiDir = path.resolve('php-api');
  if (!fs.existsSync(phpApiDir)) {
    throw new Error('php-api/ directory not found!');
  }
  copyRecursive(phpApiDir, prodDir);

  // Copy SQL migrations & schema
  const migrationsDir = path.resolve('migrations');
  if (fs.existsSync(migrationsDir)) {
    copyRecursive(migrationsDir, path.join(prodDir, 'migrations'));
  }
  const schemaPath = path.resolve('database_schema.sql');
  if (fs.existsSync(schemaPath)) {
    fs.copyFileSync(schemaPath, path.join(prodDir, 'database_schema.sql'));
  }

  // Generate extract.php for server-side unpacking of deploy.tar.gz and cleanup of stale nested dirs
  fs.writeFileSync(path.join(prodDir, 'extract.php'), `<?php
header('Content-Type: application/json; charset=utf-8');
$secretToken = 'spacix_secure_migrate_2026';
$providedToken = $_GET['token'] ?? '';

if ($providedToken !== $secretToken) {
    http_response_code(403);
    echo json_encode(['success' => false, 'error' => 'Unauthorized extraction token']);
    exit();
}

function rrmdirSafe($dir) {
    if (!is_dir($dir)) return;
    $items = scandir($dir);
    foreach ($items as $item) {
        if ($item === '.' || $item === '..') continue;
        $full = $dir . DIRECTORY_SEPARATOR . $item;
        if (is_dir($full)) {
            rrmdirSafe($full);
        } else {
            @unlink($full);
        }
    }
    @rmdir($dir);
}

$tarFile = __DIR__ . '/deploy.tar.gz';
if (!file_exists($tarFile)) {
    echo json_encode(['success' => false, 'error' => 'deploy.tar.gz not found']);
    exit();
}

try {
    $phar = new PharData($tarFile);
    $phar->extractTo(__DIR__, null, true);

    // Clean up any stale nested /api/api folder from earlier FTP path mismatch
    if (is_dir(__DIR__ . '/api/api')) {
        rrmdirSafe(__DIR__ . '/api/api');
    }

    @unlink($tarFile);
    @unlink(__DIR__ . '/extract.php');
    echo json_encode(['success' => true, 'message' => 'Successfully extracted deploy.tar.gz and updated all production assets!']);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => $e->getMessage()]);
}
`);

  console.log('Step 3: Creating deploy.tar.gz archive (code, assets, PHP API, migrations)...');
  const tarPath = path.resolve('deploy.tar.gz');
  if (fs.existsSync(tarPath)) fs.unlinkSync(tarPath);
  const withExamples = process.argv.includes('--with-examples');
  const tarEntries = fs.readdirSync(prodDir).filter((name) => {
    if (name === 'extract.php') return false;
    if (!withExamples && name === 'examples') return false;
    return true;
  });
  const quotedEntries = tarEntries.map((n) => `"${n}"`).join(' ');
  execSync(`tar -czf "${tarPath}" -C "${prodDir}" ${quotedEntries}`, { stdio: 'inherit' });
  const tarSizeMb = (fs.statSync(tarPath).size / (1024 * 1024)).toFixed(2);
  console.log(`deploy.tar.gz created successfully (${tarSizeMb} MB).`);

  console.log('Step 4: Connecting via Explicit FTPS to ftp.ticketplaster.com...');
  const client = new Client();
  client.ftp.verbose = false;
  try {
    await client.access({
      host: 'ftp.ticketplaster.com',
      port: 21,
      user: 'spacix@ticketplaster.com',
      password: '@f33rinimi',
      secure: true,
      secureOptions: { rejectUnauthorized: false }
    });

    console.log('Connected to FTP server successfully.');
    // Note: spacix@ticketplaster.com FTP account is already chrooted at spacix.ticketplaster.com/
    await client.cd('/');

    console.log('Uploading deploy.tar.gz, extract.php, and migratesql.php to FTP root /...');
    await client.uploadFrom(tarPath, 'deploy.tar.gz');
    await client.uploadFrom(path.join(prodDir, 'extract.php'), 'extract.php');
    await client.uploadFrom(path.join(prodDir, 'migratesql.php'), 'migratesql.php');
    console.log('Archive and extraction scripts uploaded successfully.');

    console.log('Step 5: Triggering remote extraction and database migration via HTTP...');
    const extractUrl = 'https://spacix.ticketplaster.com/extract.php?token=spacix_secure_migrate_2026';
    const migrateUrl = 'https://spacix.ticketplaster.com/migratesql.php?token=spacix_secure_migrate_2026';
    const healthUrl = 'https://spacix.ticketplaster.com/api/health.php';

    async function fetchJsonSafe(url, label) {
      const res = await fetch(url);
      const text = await res.text();
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error(`${label} returned HTTP ${res.status}: ${text.slice(0, 300)}`);
      }
      if (!res.ok || parsed.success === false || parsed.status === 'error') {
        throw new Error(`${label} failed (HTTP ${res.status}): ${JSON.stringify(parsed)}`);
      }
      return parsed;
    }

    console.log('Triggering extraction at:', extractUrl);
    const data1 = await fetchJsonSafe(extractUrl, 'Extraction');
    console.log('Extraction response:', data1);

    console.log('Triggering database migration at:', migrateUrl);
    const data2 = await fetchJsonSafe(migrateUrl, 'Migration');
    console.log('Migration response:', data2);

    console.log('Verifying live health endpoint:', healthUrl);
    const data3 = await fetchJsonSafe(healthUrl, 'Health check');
    console.log('Live health check response:', data3);

    console.log('Deployment & verification completed successfully!');
  } catch (err) {
    console.error('FTP / Deployment Error:', err.message);
    throw err;
  } finally {
    client.close();
    if (fs.existsSync(tarPath)) fs.unlinkSync(tarPath);
  }
}

prepareAndDeploy().catch(err => {
  console.error('Fatal deployment error:', err);
  process.exit(1);
});
