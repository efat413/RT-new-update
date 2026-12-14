import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  PLACEHOLDER_D1_ID,
  PLACEHOLDER_D1_NAME,
  applyD1ToJson,
  applyD1ToToml,
  injectD1Config,
  parseEnvFile,
  validateD1Credentials,
} from '../scripts/configure-d1.mjs';

const SAMPLE_TOML = `name = "test-worker"
[vars]
APP_URL = "https://example.com"

[[d1_databases]]
binding = "DB"
database_name = "${PLACEHOLDER_D1_NAME}"
database_id = "${PLACEHOLDER_D1_ID}"
migrations_dir = "migrations"
`;

const SAMPLE_JSON = `${JSON.stringify(
  {
    name: 'test-worker',
    vars: {
      APP_URL: 'https://example.com',
    },
    d1_databases: [
      {
        binding: 'DB',
        database_name: PLACEHOLDER_D1_NAME,
        database_id: PLACEHOLDER_D1_ID,
        migrations_dir: 'migrations',
      },
    ],
  },
  null,
  2
)}\n`;

describe('configure-d1 secret injection', () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'configure-d1-test-'));
    fs.writeFileSync(path.join(tempDir, 'wrangler.toml'), SAMPLE_TOML, 'utf8');
    fs.writeFileSync(path.join(tempDir, 'wrangler.json'), SAMPLE_JSON, 'utf8');
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('validates database name and UUID format strictly', () => {
    expect(() =>
      validateD1Credentials({
        databaseName: 'shop-prod-db',
        databaseId: '11111111-2222-4333-8444-555555555555',
      })
    ).not.toThrow();

    expect(() =>
      validateD1Credentials({
        databaseName: PLACEHOLDER_D1_NAME,
        databaseId: '11111111-2222-4333-8444-555555555555',
      })
    ).toThrow(/D1_DATABASE_NAME/);

    expect(() =>
      validateD1Credentials({
        databaseName: 'invalid name with spaces',
        databaseId: '11111111-2222-4333-8444-555555555555',
      })
    ).toThrow(/Invalid D1_DATABASE_NAME/);

    expect(() =>
      validateD1Credentials({
        databaseName: 'shop-prod-db',
        databaseId: 'not-a-uuid',
      })
    ).toThrow(/Invalid D1_DATABASE_ID/);
  });

  it('injects D1 credentials from env without re-adding D1_DATABASE_NAME into vars and restores cleanly', () => {
    const dbName = 'test-store-db';
    const dbId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

    const result = injectD1Config({
      rootDir: tempDir,
      env: { D1_DATABASE_NAME: dbName, D1_DATABASE_ID: dbId },
    });

    expect(result).toEqual({
      skipped: false,
      changed: true,
      databaseName: dbName,
      databaseId: dbId,
    });

    const updatedToml = fs.readFileSync(path.join(tempDir, 'wrangler.toml'), 'utf8');
    expect(updatedToml).toContain(`database_name = "${dbName}"`);
    expect(updatedToml).toContain(`database_id = "${dbId}"`);
    expect(updatedToml).not.toContain('D1_DATABASE_NAME =');
    expect(updatedToml).not.toContain(PLACEHOLDER_D1_NAME);
    expect(updatedToml).not.toContain(PLACEHOLDER_D1_ID);

    const updatedJson = JSON.parse(fs.readFileSync(path.join(tempDir, 'wrangler.json'), 'utf8'));
    expect(updatedJson.vars.D1_DATABASE_NAME).toBeUndefined();
    expect(updatedJson.d1_databases[0].database_name).toBe(dbName);
    expect(updatedJson.d1_databases[0].database_id).toBe(dbId);

    const restored = injectD1Config({ rootDir: tempDir, restore: true });
    expect(restored.changed).toBe(true);
    expect(fs.readFileSync(path.join(tempDir, 'wrangler.toml'), 'utf8')).toBe(SAMPLE_TOML);
    expect(fs.readFileSync(path.join(tempDir, 'wrangler.json'), 'utf8')).toBe(SAMPLE_JSON);
  });

  it('skips cleanly under --if-env when secrets are not set outside Cloudflare CI', () => {
    const result = injectD1Config({
      rootDir: tempDir,
      env: {},
      ifEnv: true,
    });

    expect(result).toEqual({ skipped: true, changed: false });
    expect(fs.readFileSync(path.join(tempDir, 'wrangler.toml'), 'utf8')).toBe(SAMPLE_TOML);
    expect(fs.readFileSync(path.join(tempDir, 'wrangler.json'), 'utf8')).toBe(SAMPLE_JSON);
  });

  it('skips safely under --if-env in Cloudflare Workers Builds when Build variables are not overridden', () => {
    const result = injectD1Config({
      rootDir: tempDir,
      env: { WORKERS_CI: '1' },
      ifEnv: true,
    });
    expect(result).toEqual({ skipped: true, changed: false });
    expect(fs.readFileSync(path.join(tempDir, 'wrangler.toml'), 'utf8')).toBe(SAMPLE_TOML);
    expect(fs.readFileSync(path.join(tempDir, 'wrangler.json'), 'utf8')).toBe(SAMPLE_JSON);
  });

  it('reads fallback credentials from local .dev.vars when env is unset', () => {
    const dbName = 'local-dev-db';
    const dbId = '12345678-1234-4234-8234-1234567890ab';
    fs.writeFileSync(
      path.join(tempDir, '.dev.vars'),
      `D1_DATABASE_NAME="${dbName}"\nD1_DATABASE_ID=${dbId}\n`,
      'utf8'
    );

    const parsed = parseEnvFile(`# comment\nD1_DATABASE_NAME="${dbName}"\nD1_DATABASE_ID=${dbId}\n`);
    expect(parsed.D1_DATABASE_NAME).toBe(dbName);
    expect(parsed.D1_DATABASE_ID).toBe(dbId);

    const result = injectD1Config({ rootDir: tempDir, env: {} });
    expect(result.changed).toBe(true);
    expect(result.databaseName).toBe(dbName);
    expect(result.databaseId).toBe(dbId);
  });

  it('rejects malformed wrangler configs cleanly', () => {
    expect(() => applyD1ToToml('name = "x"', 'db', 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')).toThrow(
      /database_name/
    );
    expect(() => applyD1ToJson('{}', 'db', 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')).toThrow(
      /d1_databases/
    );
  });
});
