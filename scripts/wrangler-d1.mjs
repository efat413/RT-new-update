import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT_DIR = process.cwd();
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DB_NAME_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;
const BINDING_REGEX = /^[a-zA-Z_][a-zA-Z0-9_]{0,31}$/;

function loadEnvFileVars(filePath) {
  const vars = {};
  if (!fs.existsSync(filePath)) return vars;
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let val = trimmed.slice(eqIndex + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (key) vars[key] = val;
  }
  return vars;
}

function resolveVar(name, dotEnvVars, devVars) {
  const raw = process.env[name] ?? devVars[name] ?? dotEnvVars[name];
  return typeof raw === 'string' ? raw.trim() : '';
}

const args = process.argv.slice(2);
const command = args[0];
const isLocal = args.includes('--local');

if (!command || (command !== 'deploy' && command !== 'migrate')) {
  console.error('Usage: node scripts/wrangler-d1.mjs <deploy|migrate> [--local|--remote]');
  process.exit(1);
}

const devVars = loadEnvFileVars(path.join(ROOT_DIR, '.dev.vars'));
const dotEnvVars = loadEnvFileVars(path.join(ROOT_DIR, '.env'));

const databaseId =
  resolveVar('D1_DATABASE_ID', dotEnvVars, devVars) ||
  resolveVar('CLOUDFLARE_D1_DATABASE_ID', dotEnvVars, devVars);
const databaseName = resolveVar('D1_DATABASE_NAME', dotEnvVars, devVars) || 'rondhonutrade';
const bindingName = resolveVar('D1_BINDING_NAME', dotEnvVars, devVars) || 'DB';

if (!DB_NAME_REGEX.test(databaseName)) {
  console.error(`Invalid D1_DATABASE_NAME "${databaseName}". Only alphanumeric, hyphens, and underscores are allowed.`);
  process.exit(1);
}
if (!BINDING_REGEX.test(bindingName)) {
  console.error(`Invalid D1_BINDING_NAME "${bindingName}". Must be a valid identifier.`);
  process.exit(1);
}

if (!isLocal) {
  if (!databaseId) {
    console.error(
      'Missing D1_DATABASE_ID. Configure D1_DATABASE_ID in your Cloudflare Secret, GitHub Secrets, or .dev.vars before running remote D1 migrations or Wrangler deploy.'
    );
    process.exit(1);
  }
  if (!UUID_REGEX.test(databaseId)) {
    console.error('Invalid D1_DATABASE_ID format. Expected a standard UUID.');
    process.exit(1);
  }
}

const baseWranglerPath = path.join(ROOT_DIR, 'wrangler.json');
if (!fs.existsSync(baseWranglerPath)) {
  console.error('Missing wrangler.json in project root.');
  process.exit(1);
}

const baseConfig = JSON.parse(fs.readFileSync(baseWranglerPath, 'utf8'));
const effectiveDatabaseId = databaseId || '00000000-0000-0000-0000-000000000000';

const tempConfig = {
  ...baseConfig,
  d1_databases: [
    {
      binding: bindingName,
      database_name: databaseName,
      database_id: effectiveDatabaseId,
      migrations_dir: 'migrations',
    },
  ],
};

const tempConfigPath = path.join(ROOT_DIR, '.wrangler.deploy.json');
fs.writeFileSync(tempConfigPath, JSON.stringify(tempConfig, null, 2), 'utf8');

try {
  const wranglerArgs =
    command === 'deploy'
      ? ['wrangler', 'deploy', '-c', '.wrangler.deploy.json']
      : [
          'wrangler',
          'd1',
          'migrations',
          'apply',
          databaseName,
          isLocal ? '--local' : '--remote',
          '-c',
          '.wrangler.deploy.json',
        ];

  const result = spawnSync('npx', wranglerArgs, {
    cwd: ROOT_DIR,
    stdio: 'inherit',
    env: process.env,
  });

  if (result.error) {
    console.error('Failed to invoke Wrangler CLI:', result.error.message);
    process.exit(1);
  }
  process.exit(result.status ?? 0);
} finally {
  try {
    if (fs.existsSync(tempConfigPath)) {
      fs.unlinkSync(tempConfigPath);
    }
  } catch {
    // ignore cleanup failure
  }
}
