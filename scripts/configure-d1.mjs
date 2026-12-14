import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const PLACEHOLDER_D1_NAME = '__D1_DATABASE_NAME__';
export const PLACEHOLDER_D1_ID = '__D1_DATABASE_ID__';

const DB_NAME_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseEnvFile(content) {
  const result = {};
  if (!content || typeof content !== 'string') return result;
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key) {
      result[key] = value;
    }
  }
  return result;
}

function stripSurroundingQuotes(val) {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2)
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function resolveD1Credentials(rootDir, env = process.env) {
  let databaseName = stripSurroundingQuotes(env.D1_DATABASE_NAME);
  let databaseId = stripSurroundingQuotes(env.D1_DATABASE_ID);

  if (!databaseName || !databaseId) {
    for (const filename of ['.dev.vars', '.env', '.env.local']) {
      const filePath = path.join(rootDir, filename);
      if (!fs.existsSync(filePath)) continue;
      const parsed = parseEnvFile(fs.readFileSync(filePath, 'utf8'));
      if (!databaseName && parsed.D1_DATABASE_NAME) {
        databaseName = parsed.D1_DATABASE_NAME.trim();
      }
      if (!databaseId && parsed.D1_DATABASE_ID) {
        databaseId = parsed.D1_DATABASE_ID.trim();
      }
    }
  }

  if (!databaseName || !databaseId) {
    const jsonPath = path.join(rootDir, 'wrangler.json');
    if (fs.existsSync(jsonPath)) {
      try {
        const parsedJson = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
        const entry = Array.isArray(parsedJson?.d1_databases) ? parsedJson.d1_databases[0] : null;
        if (!databaseName && typeof entry?.database_name === 'string' && entry.database_name !== PLACEHOLDER_D1_NAME) {
          databaseName = entry.database_name.trim();
        }
        if (!databaseId && typeof entry?.database_id === 'string' && entry.database_id !== PLACEHOLDER_D1_ID) {
          databaseId = entry.database_id.trim();
        }
      } catch {
        // Ignore malformed JSON here; applyD1ToJson will report if needed
      }
    }
  }

  return { databaseName, databaseId };
}

export function validateD1Credentials({ databaseName, databaseId }) {
  if (!databaseName || databaseName === PLACEHOLDER_D1_NAME) {
    throw new Error(
      'Missing D1_DATABASE_NAME. Set D1_DATABASE_NAME in GitHub Secrets (for CI/CD) or in local .dev.vars / .env.'
    );
  }
  if (!DB_NAME_REGEX.test(databaseName)) {
    throw new Error(
      'Invalid D1_DATABASE_NAME format. Expected 1-64 alphanumeric, hyphen, or underscore characters.'
    );
  }
  if (!databaseId || databaseId === PLACEHOLDER_D1_ID) {
    throw new Error(
      'Missing D1_DATABASE_ID. Set D1_DATABASE_ID in GitHub Secrets (for CI/CD) or in local .dev.vars / .env.'
    );
  }
  if (!UUID_REGEX.test(databaseId)) {
    throw new Error(
      'Invalid D1_DATABASE_ID format. Expected a standard Cloudflare D1 UUID (xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx).'
    );
  }
}

export function applyD1ToToml(tomlContent, databaseName, databaseId) {
  let updated = tomlContent;
  const optionalVarRegex = /^(D1_DATABASE_NAME\s*=\s*)"[^"]*"/m;
  if (optionalVarRegex.test(updated)) {
    updated = updated.replace(optionalVarRegex, `$1"${databaseName}"`);
  }

  const requiredPatterns = [
    {
      regex: /^(database_name\s*=\s*)"[^"]*"/m,
      replacement: `$1"${databaseName}"`,
      label: 'database_name',
    },
    {
      regex: /^(database_id\s*=\s*)"[^"]*"/m,
      replacement: `$1"${databaseId}"`,
      label: 'database_id',
    },
  ];

  for (const { regex, replacement, label } of requiredPatterns) {
    if (!regex.test(updated)) {
      throw new Error(`Could not find "${label}" field in wrangler.toml.`);
    }
    updated = updated.replace(regex, replacement);
  }

  return updated;
}

export function applyD1ToJson(jsonContent, databaseName, databaseId) {
  const parsed = JSON.parse(jsonContent);
  if (
    parsed.vars &&
    typeof parsed.vars === 'object' &&
    Object.prototype.hasOwnProperty.call(parsed.vars, 'D1_DATABASE_NAME')
  ) {
    parsed.vars.D1_DATABASE_NAME = databaseName;
  }
  if (!Array.isArray(parsed.d1_databases) || parsed.d1_databases.length === 0) {
    throw new Error('Could not find d1_databases[0] entry in wrangler.json.');
  }
  parsed.d1_databases[0].database_name = databaseName;
  parsed.d1_databases[0].database_id = databaseId;
  return `${JSON.stringify(parsed, null, 2)}\n`;
}

export function injectD1Config({
  rootDir = process.cwd(),
  env = process.env,
  ifEnv = false,
  restore = false,
} = {}) {
  const tomlPath = path.join(rootDir, 'wrangler.toml');
  const jsonPath = path.join(rootDir, 'wrangler.json');

  const targetName = restore ? PLACEHOLDER_D1_NAME : resolveD1Credentials(rootDir, env).databaseName;
  const targetId = restore ? PLACEHOLDER_D1_ID : resolveD1Credentials(rootDir, env).databaseId;

  if (restore) {
    if (fs.existsSync(tomlPath)) {
      const nextToml = applyD1ToToml(fs.readFileSync(tomlPath, 'utf8'), targetName, targetId);
      fs.writeFileSync(tomlPath, nextToml, 'utf8');
    }
    if (fs.existsSync(jsonPath)) {
      const nextJson = applyD1ToJson(fs.readFileSync(jsonPath, 'utf8'), targetName, targetId);
      fs.writeFileSync(jsonPath, nextJson, 'utf8');
    }
    return { skipped: false, changed: true, databaseName: targetName, databaseId: targetId };
  }

  if (ifEnv) {
    const envName = stripSurroundingQuotes(env.D1_DATABASE_NAME);
    const envId = stripSurroundingQuotes(env.D1_DATABASE_ID);
    const hasEnvPair =
      Boolean(envName) &&
      Boolean(envId) &&
      envName !== PLACEHOLDER_D1_NAME &&
      envId !== PLACEHOLDER_D1_ID;

    if (!hasEnvPair) {
      return { skipped: true, changed: false };
    }
  }

  validateD1Credentials({ databaseName: targetName, databaseId: targetId });

  let changed = false;
  if (fs.existsSync(tomlPath)) {
    const prevToml = fs.readFileSync(tomlPath, 'utf8');
    const nextToml = applyD1ToToml(prevToml, targetName, targetId);
    if (nextToml !== prevToml) {
      fs.writeFileSync(tomlPath, nextToml, 'utf8');
      changed = true;
    }
  }

  if (fs.existsSync(jsonPath)) {
    const prevJson = fs.readFileSync(jsonPath, 'utf8');
    const nextJson = applyD1ToJson(prevJson, targetName, targetId);
    if (nextJson !== prevJson) {
      fs.writeFileSync(jsonPath, nextJson, 'utf8');
      changed = true;
    }
  }

  return { skipped: false, changed, databaseName: targetName, databaseId: targetId };
}

function runWithTemporaryD1Config(rootDir, fn) {
  const tomlPath = path.join(rootDir, 'wrangler.toml');
  const jsonPath = path.join(rootDir, 'wrangler.json');
  const originalToml = fs.existsSync(tomlPath) ? fs.readFileSync(tomlPath, 'utf8') : null;
  const originalJson = fs.existsSync(jsonPath) ? fs.readFileSync(jsonPath, 'utf8') : null;

  const { databaseName, databaseId } = injectD1Config({ rootDir });
  try {
    fn({ databaseName, databaseId });
  } finally {
    if (originalToml !== null && originalToml.includes(PLACEHOLDER_D1_ID)) {
      fs.writeFileSync(tomlPath, originalToml, 'utf8');
    }
    if (originalJson !== null && originalJson.includes(PLACEHOLDER_D1_ID)) {
      fs.writeFileSync(jsonPath, originalJson, 'utf8');
    }
  }
}

function main() {
  const args = process.argv.slice(2);
  const rootDir = process.cwd();
  const npxBin = process.platform === 'win32' ? 'npx.cmd' : 'npx';

  if (args.includes('--restore')) {
    injectD1Config({ rootDir, restore: true });
    console.log('Restored D1 placeholders in wrangler configuration.');
    return;
  }

  const migrateIdx = args.indexOf('--migrate');
  if (migrateIdx !== -1) {
    const target = args[migrateIdx + 1] === 'local' ? '--local' : '--remote';
    runWithTemporaryD1Config(rootDir, ({ databaseName }) => {
      execFileSync(npxBin, ['wrangler', 'd1', 'migrations', 'apply', databaseName, target], {
        cwd: rootDir,
        stdio: 'inherit',
      });
    });
    return;
  }

  if (args.includes('--deploy')) {
    runWithTemporaryD1Config(rootDir, () => {
      const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
      execFileSync(npmBin, ['run', 'build'], { cwd: rootDir, stdio: 'inherit' });
      execFileSync(npxBin, ['wrangler', 'deploy'], { cwd: rootDir, stdio: 'inherit' });
    });
    return;
  }

  const ifEnv = args.includes('--if-env');
  const result = injectD1Config({ rootDir, ifEnv });
  if (!result.skipped) {
    console.log('Configured Wrangler D1 binding from environment secrets.');
    return;
  }

  const isCloudflareCi = Boolean(process.env.WORKERS_CI || process.env.CF_PAGES);
  if (ifEnv && isCloudflareCi) {
    const jsonPath = path.join(rootDir, 'wrangler.json');
    const tomlPath = path.join(rootDir, 'wrangler.toml');
    const hasPlaceholderInJson =
      fs.existsSync(jsonPath) &&
      (fs.readFileSync(jsonPath, 'utf8').includes(PLACEHOLDER_D1_ID) ||
        fs.readFileSync(jsonPath, 'utf8').includes(PLACEHOLDER_D1_NAME));
    const hasPlaceholderInToml =
      fs.existsSync(tomlPath) &&
      (fs.readFileSync(tomlPath, 'utf8').includes(PLACEHOLDER_D1_ID) ||
        fs.readFileSync(tomlPath, 'utf8').includes(PLACEHOLDER_D1_NAME));

    if (hasPlaceholderInJson || hasPlaceholderInToml) {
      const hasName = Boolean(stripSurroundingQuotes(process.env.D1_DATABASE_NAME));
      const hasId = Boolean(stripSurroundingQuotes(process.env.D1_DATABASE_ID));
      const branch = process.env.WORKERS_CI_BRANCH || process.env.CF_PAGES_BRANCH || '';
      const branchHint = branch ? ` Branch: "${branch}".` : '';
      const relatedKeys = Object.keys(process.env)
        .filter((k) => /d1|database/i.test(k))
        .sort();
      const relatedHint =
        relatedKeys.length > 0 ? ` Detected related env keys: [${relatedKeys.join(', ')}].` : '';
      throw new Error(
        `D1 build secrets not found in CI build environment (D1_DATABASE_NAME: ${hasName ? 'SET' : 'MISSING'}, D1_DATABASE_ID: ${hasId ? 'SET' : 'MISSING'}).${branchHint}${relatedHint} ` +
          'In Cloudflare Dashboard, add BOTH variables under "Workers & Pages > rongdhonutrade > Settings > Build > Variables and secrets" (NOT under Runtime Variables & Secrets).'
      );
    }
  }
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMainModule) {
  try {
    main();
  } catch (err) {
    console.error(`[configure-d1] ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}
