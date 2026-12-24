# Agent instructions: Dan admin

Dan's private admin panel. Read the README first, and the wiki (DanPartners/wiki: 02-Engineering/Cloud-GraphQL-API.md, 00-Meta/Agent-Instructions.md).

- Next.js 16 and React 19, functional components with hooks, Tailwind 4. `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build`; the browser tests are opt-in (README, Testing).
- The layout is Slashie's admin's, in the dashboard's colours (README, How it looks; DAN-227): Dan has one layout to get used to, so a new page takes the parts that are there (`Head`, `Card`, `DataTable`, `Layer`, `SideSheet`) and no layout of its own.
- Only the frame asks how wide the window is. Everything in a page asks its container, in rem, and changes where its words stop fitting. Look at every change from 320 to 1920 wide, with a finger and with a mouse.
- What Dan does goes through a question (`actions.ask`, its words in `src/components/asks.tsx`) or a form in a `SideSheet`. What a page asks the cloud goes through `src/lib/questions.ts`, so that two parts of the app never show two answers.
- An email, a one-time link or a key never goes into an address, a tab's title or the browser's storage. That has the sign-in, a few choices such as the folded menu, and what is left to do after a shop was removed for good.
- Every rule is the cloud's. This app never decides who may sign in or what Dan may do; it shows what the cloud allows and says what the cloud refuses.
- Never commit a secret. The app's settings are the cloud's address and Google's public client id, plus `NEXT_PUBLIC_DAN_STAND_IN_GOOGLE` for local runs and tests, which a production build ignores.
- No live Google, Stripe or Uber calls in tests: the stand-in for Google signs with its own throwaway key.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
