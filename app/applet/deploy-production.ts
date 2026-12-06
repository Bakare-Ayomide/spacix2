import { execSync } from 'node:child_process';
import path from 'node:path';

execSync(`node "${path.resolve('deploy-production.cjs')}"`, { stdio: 'inherit' });
