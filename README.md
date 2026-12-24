# Spoolrail documentation

The Spoolrail documentation site uses Astro and Starlight.

## Local development

Use Node.js 22.23.4 or later.

```bash
npm install
npm run dev
```

Documentation pages live in `src/content/docs`. Run `npm run build` for a production build. Check formatting with `npm run format:check`.

## Deployments

Deployments happen automatically on branch updates:

- Latest release: [spoolrail.com](https://www.spoolrail.com) (auto-synced from the latest `v*` tag into the `live` branch)
- Unreleased: [next.spoolrail.com](https://next.spoolrail.com) (built from `main`)
