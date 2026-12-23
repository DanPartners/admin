# Agent instructions: Dan admin

Dan's private admin panel. Read the README first, and the wiki (DanPartners/wiki: 02-Engineering/Cloud-GraphQL-API.md, 00-Meta/Agent-Instructions.md).

- Next.js 16 and React 19, functional components with hooks, Tailwind 4, the dashboard's look. `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build`; the browser test is opt-in (README, Testing).
- Every rule is the cloud's. This app never decides who may sign in or what Dan may do; it shows what the cloud allows and says what the cloud refuses.
- Never commit a secret. The app's settings are the cloud's address and Google's public client id, plus `NEXT_PUBLIC_DAN_STAND_IN_GOOGLE` for local runs and tests, which a production build ignores.
- No live Google, Stripe or Uber calls in tests: the stand-in for Google signs with its own throwaway key.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
