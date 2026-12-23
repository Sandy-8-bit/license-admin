# WiseMaestro License Manager

This is a separate Next.js app for managing the `licenses` collection. MongoDB queries run in Next.js route handlers on the server. The browser never receives the Atlas connection string or a stored key hash.

## Run locally

Install Node.js 22.14 or later and pnpm 10. From this folder run:

```powershell
pnpm install
pnpm dev
```

Open `http://127.0.0.1:3100`. The browser asks for the admin credentials in `.env.local`. This checkout has an automatically generated password in that ignored file. Open it locally to retrieve the username and password. Do not send the file or credentials to clients.

For a fresh checkout, copy `.env.example` to `.env.local` and set the license Atlas URI, database, administrator name and a unique password with at least 16 characters. The Atlas account needs read and write access to the license collection and permission to create its unique index.

Alternatively, when administrator credentials are missing, click **Configure** in the app and enter a username and password. The app saves them in the ignored `.license-admin-credentials.json` file in this folder. Keep this file private and restrict access to the computer. Valid environment credentials take precedence over this file. To reset the credentials created through the app, stop the server and remove this file, then start the server and configure them again.

Both `pnpm dev` and `pnpm start` bind to `127.0.0.1` intentionally. This basic application uses HTTP Basic authentication and is intended for a trusted local machine. Do not expose it on a network or public host as configured. A shared deployment needs HTTPS, a proper administrator identity provider, access controls, audit logging, rate limiting and appropriate secret management.

## Vercel configuration

The in-app Configure form only works locally. For a Vercel deployment, add `LICENSE_ADMIN_USER` and `LICENSE_ADMIN_PASSWORD` in the project's Settings → Environment Variables for the deployment environment. Use a unique password of at least 16 characters. Also configure `LICENSE_MONGODB_URI` and `LICENSE_DATABASE` there. Redeploy after changing the variables, then open the deployment and enter the administrator credentials when the browser prompts you. Do not use a `NEXT_PUBLIC_` prefix for secrets. Browser password saving is controlled by the browser.

## Using the manager

- **Create** a license with a unique client ID, type, status, start and expiry dates. Dates are entered and shown in UTC.
- **Development** licenses may have no expiry. **PoC** licenses require an expiry after their start.
- **Active** is the only status that can grant access. Revoked, inactive and suspended all block access. A record can also be expired or scheduled even if its stored status is active.
- **Generate** a key or enter an existing key. Copy it to secure storage before saving. The original key is shown only in the form and cannot be recovered from Atlas. The client backend needs it in its license settings.
- **Edit** a license to extend it or change its status. To revoke, set the status to revoked. Leave the key field blank to keep the existing key. Enter or generate a new key to rotate it.
- The first create attempt ensures a unique index on `client_id`. Existing duplicates or insufficient Atlas permissions must be corrected before creation succeeds. Existing records are not changed by opening the dashboard.
- The .NET backend caches results for up to one hour, shortened at a license's start or expiry. Restart all backend instances to pick up status, date or key changes sooner. A browser can take an additional minute to refresh its display.

The list shows up to 1,000 records. Client-side search filters those records. Existing malformed records are marked invalid and may need repair in Atlas. To prevent accidental changes, client IDs cannot be changed in the editor and there is no delete button.

## Checks

```powershell
pnpm typecheck
pnpm test
pnpm build
```

The main backend and this app use separate database connections. Authentication here protects license administration and does not replace application user authentication.
