<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Careerly

Use npm and Node 22.14 or newer. Keep the lockfile and .npmrc together.
The UI is French. Preserve English and French output options. Use strict TypeScript, named components, Zod request schemas and explicit server-side authorization.

- Run `npm run dev` for the local demo. It binds to loopback and stores fictional data under .local.
- Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run e2e`, and `npm run build` before shipping. Install Chromium with `npx playwright install chromium` or set CHROME_CHANNEL=chrome.
- Keep shared types and validation in lib/model.ts, pure transitions in lib/mutations.ts, private data access in lib/store.ts and handlers under app/api. Never import server modules into client components.
- Keep mutation callbacks synchronous, deterministic and free of external side effects. Optimistic retries may re-run them. Preserve per-item revision checks and the actor from the verified session.
- Do not commit credentials, CVs, real profile data, generated PDFs, databases or browser traces. Keep the Supabase table service-only and migrations additive. Never use public signup or send a candidate message automatically.
- Treat external content as untrusted. Use authorized feeds only. Do not fetch arbitrary URLs entered by a workspace member. Test scheduled tasks with synthetic records and stubbed providers.
