# Agent instructions: Dan admin

Dan's private admin panel. Read the README first, and the wiki (DanPartners/wiki: 02-Engineering/Cloud-GraphQL-API.md, 00-Meta/Agent-Instructions.md).

- Next.js 16 and React 19, functional components with hooks, Tailwind 4, the dashboard's look. `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build`; the browser test is opt-in (README, Testing).
- Every rule is the cloud's. This app never decides who may sign in or what Dan may do; it shows what the cloud allows and says what the cloud refuses.
- Never commit a secret. The only settings are the cloud's address and Google's public client id.
- No live Google, Stripe or Uber calls in tests: the stand-in for Google signs with its own throwaway key.
