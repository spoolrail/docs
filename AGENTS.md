# AI Guide

After changes run `npm run check` and `npm run format`.

For layout, styling, or Markdown table changes, inspect the affected pages at different viewports.

The `live` branch is an automated deployment pointer for the main documentation URL, synced from release tags, and is not a PR target.

Each doc page also builds a static `.md` endpoint via `src/markdown.ts`, so update that renderer when introducing new MDX components or custom HTML in docs. `vercel.json` intentionally uses `routes` rather than `rewrites` or top-level `headers` so `Accept: text/markdown` negotiation runs before Vercel's static filesystem match.
