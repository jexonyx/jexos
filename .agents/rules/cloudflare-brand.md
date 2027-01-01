---
trigger: glob
globs: "cloudflare.config.ts, astro.config.mjs, scripts/**, public/_headers, public/robots.txt"
---

# Cloudflare, Bot Exclusion & Brand Asset Pipeline Rules

Applies to `cloudflare.config.ts`, `astro.config.mjs`, `scripts/**`, `public/_headers`, and `public/robots.txt`.

## Release & Lockdown Safety

- **Production deploys happen strictly on merge to `main`** via `.github/workflows/release.yml` (`cf deploy --prebuilt` + ephemeral Cloudflare IP Access Rule wrapper `scripts/with-ephemeral-cf-allowlist.mjs` around `pnpm verify:live`). Never attempt local `cf deploy` or `pnpm deploy`.
- Because `jexos.io` uses Cloudflare Free-plan Bot Fight Mode (`fight_mode: true`), which runs outside the WAF Ruleset Engine, `release.yml` temporarily whitelists the runner's egress IP via a Cloudflare IP Access Rule (`Zone -> Firewall Services: Edit` scoped to `jexos.io` on `CLOUDFLARE_API_TOKEN` or `CLOUDFLARE_VERIFY_API_TOKEN`) and deletes it in `finally`.
- `pnpm lockdown:bots` and `pnpm lockdown:previews` mutate live Cloudflare zone configuration on `jexos.io` and always require explicit human approval (`ask`).

## 3-Way Privacy & Bot-Exclusion Parity Contract

`public/_headers`, `public/robots.txt`, and `scripts/waf-preview-allowlist.json` must stay strictly synchronized (verified deterministically by `pnpm verify:integrity`):

1. `public/_headers` must preserve `X-Robots-Tag` containing `noindex`, `nofollow`, `noai`, `noimageai` plus `TDM-Reservation: 1`.
2. `public/robots.txt` must preserve `Content-Signal: ai-train=no, search=no, ai-input=no` and default `User-agent: *` `Disallow: /`.
3. Every permitted messenger link-preview unfurler in `public/robots.txt` (`Allow: /`) must appear in `scripts/waf-preview-allowlist.json`'s firewall skip expression (and vice versa).

## Brand & OG Rasterization Pipeline

- `pnpm generate:brand` (`scripts/generate-brand-assets.mjs`) reads `src/marrowstone/tokens/tokens.json`, `src/assets/brand/{emblem,favicon}.svg`, and non-`DRAFT` monograph frontmatter to produce favicons, webmanifest, and `1200x630` PNG OG cards via headless Chromium + macOS `sips`.
- Re-run `pnpm generate:brand` whenever tokens, brand SVGs, or published monograph titles/subtitles/tags change.
