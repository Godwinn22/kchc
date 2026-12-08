# KCHC Website

Astro website for the Kentrick Centre for Health Care Foundation. The site uses the Astro Cloudflare adapter for on-demand pages, Supabase for published events and gallery content, and static prerendering for About.

## Local development

Requirements: Node.js 22.23.4 or newer and npm.

```powershell
npm ci
npm run dev
```

Copy `.env.example` to `.env` and set the public Supabase URL and publishable key for data-backed local development. Do not put service-role keys or other privileged credentials in `.env` or browser code.

## Checks and Worker preview

```powershell
npm run typecheck
npm run build
npm run preview:worker
```

The Worker preview runs the production build with Cloudflare's local runtime.

## Deploy to Cloudflare Workers

Authenticate Wrangler with `npx wrangler login` before deploying from an interactive terminal. For automated deployments, provide a narrowly scoped `CLOUDFLARE_API_TOKEN` through the CI secret manager; never commit or paste it into the repository.

```powershell
npm run deploy
```

This builds the Astro app and deploys the Worker defined by `wrangler.jsonc`. With no custom domain configured, Wrangler publishes to the account's `workers.dev` subdomain. Configure a custom domain separately after verifying the Worker deployment.
