# Cloudflare & D1 Deployment Guide — Rongdhonu Trade

All necessary production files for your website and Cloudflare D1 integration have been prepared and tested.

## 🗄️ Cloudflare Configuration
- **Worker Name**: `rongdhonutrade` (matches Cloudflare Workers Builds CI)
- **Database Name Variable (`D1_DATABASE_NAME`)**: `rondhonutrade`
- **Database ID Secret (`D1_DATABASE_ID`)**: Configured securely via **Cloudflare Worker Secrets / Variables** or the Admin Portal (**Store Settings → Database Variables & Secrets**), never hardcoded in source files.
- **Binding Name**: `DB` (accessed via `env.DB`)

All shared e-commerce data (Products, Categories, Orders, Stock, Sliders, and Store Settings) is managed directly through Cloudflare D1 as the single source of truth across all devices and browsers.

---

## 🚀 How to Deploy & Apply D1 Database Migrations

### Step 0: Configure Cloudflare Secrets & Variables (One-Time Setup)
```bash
# Store your D1 Database ID as a Cloudflare Worker Secret:
npx wrangler secret put D1_DATABASE_ID
npx wrangler secret put D1_DATABASE_NAME
```
You can also manage these in **Cloudflare Dashboard → Workers & Pages → rongdhonutrade → Settings → Variables and Secrets**, or directly inside your website's **Admin Panel → Store Settings → Database Variables & Secrets**.

### Step 1: Apply D1 Migrations to Production Database
Run the official Cloudflare D1 migrations script (passing `D1_DATABASE_ID` in your environment or `.dev.vars`) to create all tables (`products`, `categories`, `orders`, `sliders`, `store_settings`, `coupons`, `reviews`, `users`) and seed the initial catalog idempotently:

```bash
# Apply migrations to the production Cloudflare D1 database:
D1_DATABASE_ID="<YOUR_D1_DATABASE_UUID>" npm run d1:migrate
```

### Step 2: Build & Deploy
#### Option A: Automated Git CI (Cloudflare Workers Builds / GitHub Actions)
1. Store `D1_DATABASE_ID` in GitHub/Cloudflare Secrets and `D1_DATABASE_NAME` (`rondhonutrade`) in Variables.
2. Commit and push this repository to your connected GitHub/GitLab repository.
3. In Cloudflare Dashboard: **Workers & Pages > Overview > rongdhonutrade > Settings > Bindings**:
   - Ensure D1 Database binding is bound:
     - Variable name: `DB`
     - D1 Database: your `rondhonutrade` instance

#### Option B: Deploy with Wrangler CLI
```bash
# 1. Authenticate with your Cloudflare Account:
npx wrangler login

# 2. Apply migrations to production D1 database:
D1_DATABASE_ID="<YOUR_D1_DATABASE_UUID>" npm run d1:migrate

# 3. Build & Deploy Worker:
D1_DATABASE_ID="<YOUR_D1_DATABASE_UUID>" npm run deploy
```

---

## 🔍 Troubleshooting: Error 10181 ("database not found")
If Cloudflare reports `D1 binding 'DB' references database '<D1_DATABASE_ID>' which was not found [code: 10181]`:
1. **Account Isolation**: Cloudflare D1 databases are account-scoped. If you have more than one Cloudflare account (e.g. personal vs company, or multiple email logins), the D1 database referenced by your `D1_DATABASE_ID` secret was created in Account A, but the Worker `rongdhonutrade` / CI Token is deploying to Account B.
2. **Resolution**:
   - Run `npx wrangler d1 list` to verify which account ID owns `rondhonutrade`.
   - Ensure the CI deployment API token (`CLOUDFLARE_API_TOKEN`) or Workers Builds project is created under that exact same Cloudflare account.
   - Verify `D1_DATABASE_ID` in Cloudflare Secrets / GitHub Secrets matches the database UUID in that account.

---

## 🔧 Troubleshooting: "This project is disconnected from your Git account"
If your Cloudflare build fails with:
```
This project is disconnected from your Git account, this may cause deployments to fail. Refer to https://developers.cloudflare.com/pages/platform/git-integration/#this-project-is-disconnected-from-your-git-account-this-may-cause-deployments-to-fail
```

### Solution 1: Re-authorize Cloudflare Pages on GitHub (Recommended)
1. **GitHub App Permissions**:
   - Open **GitHub** > click your avatar in the top-right > **Settings**.
   - In the left sidebar, click **Applications** > **Installed GitHub Apps**.
   - Find **Cloudflare Pages** and click **Configure**.
   - Under **Repository access**, ensure your repository is selected and access is granted. Click **Save**.
2. **Cloudflare Dashboard Reconnection**:
   - Go to [Cloudflare Dashboard](https://dash.cloudflare.com/) > **Workers & Pages**.
   - Select your project (`rongdhonutrade`).
   - Go to **Settings** > **Builds & deployments** > **Source**.
   - Click **Reconnect** or **Manage Git Connection** and re-link your GitHub repository and default branch (`main`).
   - Go to the **Deployments** tab and click **Retry deployment**.

### Solution 2: Direct Deploy with Wrangler (Bypasses Git webhook)
Deploy directly from your terminal or command line without relying on the GitHub OAuth webhook:
```bash
# 1. Login to Cloudflare:
npx wrangler login

# 2. Deploy directly:
npm run deploy
```

---

## 🚚 Steadfast Courier API Integration: Secure Worker Secrets Architecture

For production security and compliance, all courier API credentials are strictly isolated on the server and must **never** be stored in client browser storage or public D1 database records.

Production Steadfast credentials must be configured exclusively as encrypted **Cloudflare Worker Secrets**:
- `STEADFAST_API_KEY`: Merchant API Key from the Steadfast Merchant Portal
- `STEADFAST_SECRET_KEY`: Merchant Secret Key from the Steadfast Merchant Portal
- `COURIER_WEBHOOK_SECRET`: Secret key used for authenticating incoming delivery webhook notifications and HMAC signatures

### Step 1: Configure Cloudflare Worker Secrets
Using Wrangler CLI:
```bash
# 1. (REQUIRED) Admin Authentication Secret:
npx wrangler secret put ADMIN_SECRET

# 2. Steadfast Courier API Key:
npx wrangler secret put STEADFAST_API_KEY

# 3. Steadfast Courier Secret Key:
npx wrangler secret put STEADFAST_SECRET_KEY

# 4. Courier Webhook Signature Verification Secret:
npx wrangler secret put COURIER_WEBHOOK_SECRET
```

Or via the Cloudflare Dashboard:
1. Open **Workers & Pages** &rarr; select **rongdhonutrade** &rarr; **Settings** &rarr; **Variables and Secrets**.
2. Click **Add** under **Environment Variables / Secrets** (select **Secret** type):
   - `ADMIN_SECRET`
   - `STEADFAST_API_KEY`
   - `STEADFAST_SECRET_KEY`
   - `COURIER_WEBHOOK_SECRET`
3. Click **Deploy**.

---

### Step 2: Legacy D1 Database Credentials Migration & Cleanup

If you have an existing D1 database where credentials were previously saved in `store_settings`:
1. **Verify Worker Secrets**: Confirm `STEADFAST_API_KEY` and `STEADFAST_SECRET_KEY` are provisioned in Cloudflare.
2. **Check Status**: In the Admin Portal &rarr; Couriers tab, or via `GET /api/admin/courier/credentials/status`.
3. **Execute Safe Cleanup**:
   - Run the automated admin cleanup: `POST /api/admin/courier/cleanup-legacy-credentials`
   - Or apply migration 0014: `npx wrangler d1 migrations apply rongdhonu-db --remote`
4. The cleanup removes `steadfastApiKey` and `steadfastSecretKey` from D1 `settings_json` while preserving all other store branding and preferences.

---

## ⚡ Optimizing Cloudflare "Initializing build environment..."

Cloudflare Pages and Cloudflare Workers Builds initialize a containerized environment before running the build command. The following optimizations have been configured to make this initialization fast, deterministic, and reliable:

1. **`.node-version` & `.nvmrc`**:
   - Pinned to `22` to match `package.json` `"engines": { "node": ">=22.0.0" }`.
   - Required by `wrangler@4.147.0`, `miniflare@5`, and `@cloudflare/kv-asset-handler` which enforce Node.js `>=22.0.0`.
   - Prevents Cloudflare from defaulting to older Node versions or failing during `npx wrangler deploy`.

2. **`package-lock.json`**:
   - Generated a deterministic dependency tree.
   - Allows Cloudflare and CI to install packages via `npm ci` without recalculating dependency trees on every build.

3. **`.npmrc` (CI Build Optimization)**:
   - Configured with `progress=false`, `audit=false`, `fund=false`, and `prefer-offline=true`.
   - Disables terminal progress bars and security audits during automated container builds, significantly speeding up package extraction.

4. **`wrangler.json` Build Scope**:
   - Configured `"build.watch_dir": "src"` to prevent unnecessary triggers and isolate build monitoring to the application source code.



