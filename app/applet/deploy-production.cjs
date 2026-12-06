const { execSync } = require('node:child_process');
const path = require('node:path');

execSync(`node "${path.resolve('deploy-production.cjs')}"`, { stdio: 'inherit' });
