# Dan admin

Dan's own admin panel (DAN-46). Private: only Dan uses it, and only the Google accounts named in the cloud's settings can sign in (`DAN_ADMIN_EMAILS`). The cloud checks every sign-in itself. Nothing in this app decides who is let in.

It talks to the [Dan cloud](https://github.com/DanPartners/cloud)'s admin API (`POST /graphql` on the cloud's own address, `https://cloud.dan.partners`; see the cloud README, "The one API", and the wiki note Cloud-GraphQL-API). The browser asks the cloud itself. This app has a server part for one thing only: [Ask AI](#ask-ai).

## What it shows and does

**Home | Inbox | Shops | People**, then **Activity | Terms | AI keys** (`src/lib/nav.ts`: a new page is one line there). **Search** (Ctrl K, or ⌘ K) finds a shop, a demo, a person, a domain or a page from anywhere, by name, address name, email or id. **Ask AI**, at the foot of the menu and at the top of a page on a phone, opens a chat beside any page.

| Page | What is there |
| --- | --- |
| Home | What needs Dan, first (DAN-226): a service that is down, then what waits longest in the Inbox, each row leading to that very item, and whose turn the rest is. Then the last things done; how the real shops are doing over today, 7 days or 30 days; how many shops there are of each sort, each number leading to the list it counts; the platform's services, open when one is down; and the terms in force. Nothing is done on Home itself. |
| Inbox | Everything that waits for Dan in one list (DAN-227), with a tab for join requests and one for own domains. **Show, Their turn** has what waits for somebody else. After something is done the next item opens. |
| Shops | Three tabs. **Real:** each shop's state, plan, orders, sales and online share over the chosen days, with filters and an order. **Test** (DAN-160): real shops for trying Dan as an owner would, made with **New test shop**. **Demo** (DAN-105): shops anyone can order from, made with **New demo shop**. |
| A shop | Whether customers can order, and when they cannot: why, since when, and what to tell the owner. Then its facts, its orders, its sales, what Dan did there, and its card payments. **Open as owner** and **Reset link** stand in the open; the rest is behind the round button with three dots. |
| People | Everybody who asked to join Dan, was invited or owns a shop. Never customers. **Invite someone** takes any email. A person's page has what they wrote on the website's form (DAN-238), where they stand, and **Take off the list**. |
| Activity | Every sign-in and action, who did it and when: the newest 500. A change an AI assistant made is listed under its key: "AI key <name>, made by <email>". One that Dan confirmed in Ask AI is listed under Dan: "<email>, through Ask AI". |
| Terms | The terms in force and who has accepted them; publish a new version, pasted or from a file; withdraw the version in force (DAN-73), which the page suggests when the text looks like a draft. |
| AI keys | Two tabs, for two kinds that have nothing to do with each other. **Ask AI** (`/ai/keys`, DAN-281): our own keys at AI providers, which Ask AI runs on. **Outside assistants** (`/ai-keys`): keys for Dan's admin MCP (DAN-116), for an AI assistant such as Claude Code, and what one can do. |
| Ask AI | The chat on a page of its own (`/ai`), the same one as beside the other pages. |

The addresses from before the change of 24 December 2026 lead on: `/waitlist` to People, `/domains` to the Inbox and `/demos` to the Demo tab (`next.config.ts`).

### What waits

`src/lib/inbox.ts` decides what waits for Dan and in what order, and Home, the Inbox and the number in the menu all ask it. These wait for Dan:

- a domain that is ready to connect, of a shop on Dan Pro (the cloud refuses to connect one on Dan Basic, so that one stands under Their turn with the reason),
- somebody who asked to join and has no invite, or who sent the form again after their invite and has no shop,
- a domain that its owner removed, until Dan has taken it out of Vercel.

The number is empty until both lists are read. It counts nothing that is a guess.

### Own domains (DAN-52 part B, DAN-123)

Owners on Dan Pro connect their own domains from the dashboard's Settings, Domain. The Inbox shows each with its shop, the record the owner was told to add, who runs their DNS and what the cloud's last check found (it checks every five minutes). To connect one: **Copy the domain and open Vercel**, add it to the ordering site's project under Settings, Domains, wait until Vercel shows it valid, then **Connect**. It works at once. It warns when the cloud has not seen the record yet. **Refuse** asks for a reason the owner reads. A domain the owner removed has already stopped working: take it out of Vercel, then **Done, out of Vercel** clears it. No email is sent.

### A shop's page

- **Whether customers can order** (`src/lib/can-order.ts`). It says that a shop has nothing for sale or no way to order that works, why it is closed (the owner's own switch, DAN-88, or by itself when no dashboard was open for five minutes) and since when, and what it cannot open without: a phone number where it sells food (DAN-273), and who runs it (DAN-312). A suspended shop is never asked, because the question starts it.
- **Who runs it** (DAN-312): the business that Dan's terms bind and that customers buy from, its addresses, and who said that they may agree to the terms for it. Its owner fills it in, on the dashboard's Settings, Shop; it cannot be changed here. For a suspended shop too. A demo has none.
- **Open as owner** (DAN-62) makes a one-time link, to be opened within 5 minutes, that opens the shop's dashboard in a new tab as a support session: the owner in everything but the owner's own money and legal acts (terms and deal, Stripe, the bank details, cancelling an order paid by card), for 30 minutes, in that tab only. A band at the top of the dashboard says it is Dan support and ends it. It is recorded here, and everything changed shows in the shop's own Activity as Dan support. For every shop Dan has not suspended, the demo shops included.
- **Reset link**: for an owner who forgot the password. It works once, for 24 hours, and a new one stops the one before. The cloud emails it to the owner's own address, and Dan never sees it, also when the email did not go (DAN-294): whoever has it can take over the shop. Only a cloud with no email service gives the link here.
- **Its plan** (DAN-109), Dan Basic or Dan Pro. Pro unlocks every Pro feature at once; it has no price yet, so nothing is charged. Before a move to Dan Basic, when the shop's QR codes carry its own dan.partners address or domain, the question says that the printed cards stop working, so that Dan can tell the owner to print new ones (DAN-258).
- **Its own deal**, said in words before it is saved. It counts once the owner accepts it.
- **Save a menu draft** (DAN-144): a CSV in Dan's menu columns, up to 1 MB, saved as a draft on the shop's Menu page, which its owner checks and publishes; nothing reaches customers until they do. Not for a suspended shop.
- **Download its orders** (DAN-318): every order of the days Dan chooses, up to 13 months at a time, as the CSV file that the owner has under Sales in their own dashboard. It is for an owner who asks and cannot sign in, because the shop is suspended: the shop stays closed. It names no customer. The form says which email to send it to, and both the log here and the shop's own Activity say that it was made.
- **Its card payments**, with a reset of its Stripe, Uber Direct (DAN-61) or Square (DAN-243) connection. **Reset Square connection** ends Dan's access to its Square account, so the owner connects again.
- **Suspend shop** and **Restore shop**: Dan's own, until DAN-88 called close and reopen. Before Dan suspends a shop or removes it for good, the question says first how many of its orders are still open and how much of them was paid online (DAN-211, text 64).
- **Remove for good** (DAN-160), for a real or test shop, not a demo: after Dan types its address name, its record, database, photos, unused links and AI sign-ins are deleted and its address name is free again; its terms acceptances stay, and it is in the activity log. It cannot be undone. The cloud refuses it for a real shop while its records are needed (DAN-318), and the question then says why: an order of the last 7 years that was paid or accepted, a refund or a payment that is not settled, or an order that is not finished. Its Stripe account and any own domains in Vercel are not touched: the question says so when it has them, and the Shops page keeps what is left to do until Dan ticks it off.

### Demo and test shops

- **New demo shop** copies a demo to a new address: its menu, options and extras, charges and discounts, allergens, colour, logo, ordering settings and photos, and no orders or activity. A demo's orders go after two hours. **Own address** (DAN-121) switches its `<address name>.dan.partners` on or off: a demo keeps it whatever its plan, and its links and QR codes keep using its main address. **Remove this demo** deletes its database, photos and record.
- The six built-in ones (Takoyaki Party at `demo`, Pearl Party at `pearl-party`, Mill Lane Café at `mill-lane`, The Oak Room at `the-oak-room`, Elm & Co at `elm-and-co`, Holly Craft at `holly-craft`) come back, as they first were, when the cloud next starts. While one is missing, the Demo tab says which, and **Make the built-in demos again** makes it at once (DAN-116).
- **New test shop** copies a demo to a real shop, on Dan Basic or Dan Pro, for an owner email no shop has; the cloud emails the owner a link to choose a password. Dan's use `mock+<address name>@dan.partners`. Test shops are marked **Test** and left out of every figure on Home.

### AI keys for outside assistants

A key lets an AI assistant list, make and remove demo shops, switch a demo's own address on or off (`set_demo_subdomain`, DAN-119), make the built-in demos again, make and remove test shops (DAN-160), save a menu it has read from a shop's photo, PDF or web page as a draft in that shop (`draft_shop_menu`, DAN-144), save translations of a Dan Pro shop's menu names as drafts (`draft_shop_menu_names`, DAN-137), and read the overview counts, the shops and their recent orders. It is shown once, with where it goes (the `X-Dan-Admin-Key` header for `<cloud>/mcp`). **Revoke** stops a key at its next request; revoked keys stay listed. The cloud keeps only each key's hash and decides what a key may do.

### Ask AI

An assistant beside every page (RK, 24 Dec 2026, DAN-281), on a key of our own at one of five AI providers: Anthropic (Claude), OpenAI (GPT), Google Gemini, xAI (Grok) and OpenRouter.

- **It looks things up by itself, and every change waits for Dan.** It has the tools of the cloud's admin MCP with the sign-in of the admin who asks, so a new tool there is here at once, and waits for a yes unless the cloud marks it as read only. A change comes back as a card in the cloud's own words: what will happen, to which shop, person or domain by the cloud's own records, and every value that is sent. Nothing happens before **Confirm**. **Don't do it**, or another message instead, is a no.
- **It cannot say yes itself.** `confirm` is taken out of the tools that a model sees and out of whatever it sends. The app's server puts it in after Dan's Confirm, with the seal of the card that Dan read. When that card would read otherwise by then, the cloud does nothing and shows the new one.
- **What it can never do** is the cloud's to say (its README, "Ask AI's tools"): deals and other money, terms, keys, resetting card payments, opening a shop as its owner, removing a real shop.
- **What goes to the provider:** what Dan types, as typed, and what Ask AI looks up, without email addresses and phone numbers, which the cloud blanks. Of what is open beside the chat only its kind and id go along, never a name. The chat, the keys page and the form for a key all say so (`NOTICE` in `src/lib/ai/providers.ts`).
- **What people wrote when they asked to join** stays out of it until the website's privacy page says that an AI provider may read it. Then two switches are turned together: `READS_PEOPLE` in `src/lib/ai/providers.ts` and `with_people_in_ask_ai` in the cloud's `src/main.rs`.
- **An answer loads nothing and leads nowhere else:** no pictures, no HTML, and links only to pages of this app (`linkOf` in `src/lib/ai/view.ts`). It can repeat what a stranger wrote, so an address in it could carry data away. The page's own policy (below) refuses it as well.
- **Nothing is kept.** A chat is in the memory of its tab: it goes along from page to page, and is gone after a reload or a sign-out. The server part keeps and logs nothing of it.
- **The key and the model can change in the middle of a chat.** The models are the provider's own list for that key, read when they are needed, and an id can be typed. No model is named in this code.
- **After 12 steps without an answer** it asks whether to go on.
- **Questions that are ready** are in `src/lib/ai/questions.ts`: four with nothing open, one or two about the shop or the domain that is, and two about a person once those switches are turned. Each only looks things up. A page says what is open with `useAskAbout({ kind, id, name })` (`src/components/ask-ai.tsx`).

**The keys** are the same for every admin. The cloud keeps each one sealed, and a browser only ever gets its last four characters. It opens one for this app's own server alone, for one request, and only for somebody who has both an admin's sign-in and `ADMIN_SERVER_SECRET`. So a sign-in that is taken from a browser opens no key.

How it works, from the browser to the provider:

| Where | What it does |
| --- | --- |
| `src/lib/ai`, `src/components/ask-ai*.tsx` | The chat in the browser. It sends the whole chat for each step, gives the look-ups back by itself, and stops at a card. |
| `POST /api/ai/chat` | One step: opens the key, asks the model once, runs its look-ups, and has the cloud write a card for each change. `{ message, results, waiting, stop }`. |
| `POST /api/ai/confirm` | One change that Dan confirmed: `{ call, seal }`. It goes on when the browser goes away. |
| `GET /api/ai/models?key=<id>` | The models that a key can use, as its provider lists them now. |
| `src/server/ai` | What is behind the three (`http.ts` reads and checks a request, `access.ts` alone reads the secret). A fault is `{ error, code }`, in words for Dan. Each route takes only this app's own pages, with the admin's sign-in in a header. |
| `src/server/ai/providers` | One adapter for each form that providers speak, with fixed addresses: Anthropic's Messages, OpenAI's Responses (also xAI), and Chat Completions (Google and OpenRouter). A new provider is a line in `index.ts` there, one in `src/lib/ai/providers.ts` and one in the cloud. |

A provider signs what its model thought, together with the rules, the tools and all of the chat before it. So a chat only ever grows. A message goes back word for word to the key and the tools it was made with, and to any other it is told in words and tool calls (`src/server/ai/providers/turns.ts`).

### How every action works

- **It says what will happen, and asks.** Every question of the app is written in `src/components/asks.tsx`, so that the same act has the same words everywhere. The focus is on the safe answer, and the second press of a double click is never a yes. Nothing that stops or removes something is one press away: it is behind the round button with three dots, and red (DAN-226).
- **A link that the cloud has emailed is not shown.** "Invite emailed at 18:42" stays beside that person or shop, and an invite has **Copy the link** for somebody who says that it has not come. It is in the memory of that tab only (`src/lib/sent-links.ts`).
- **A link that was not emailed, and an AI key, are shown once**, with a copy button. Closing them before they are copied asks once more. They are never recorded.
- **What was done stands in one line over the foot of the page** for 8 seconds. What went wrong stays in the question.
- **Something that could not be read says so**, with Try again, and never as 0. Each card and each list fails by itself.

Dan can read every shop but changes only Dan's own things, never a shop's menu or orders (decided 27 Nov 2026). A menu draft is not a change to the menu: the owner checks and publishes it (RK, 7 Dec 2026, DAN-144).

## How it looks

It has the layout of Slashie's admin, so that Dan has one layout to get used to (RK, 24 Dec 2026, DAN-227), in Dan's own colours: warm paper, ink and the red seal, green for on, paid and done, amber for waiting, red for the next step and what needs Dan. The colours and corners in `src/app/globals.css` have the dashboard's names and values: change them there first, then here.

- **The menu** has its words where the window is wide, icons where it is not (with the words under them for a finger), and on a phone it is a bar at the foot with the four daily pages and **More**. A wide menu can be folded; the browser remembers it.
- **Finger or mouse:** under a mouse the text is 14px and a control 36px. Under a finger everything pressed is at least 44px, and a field's text is 16px, so that an iPhone does not zoom in.
- **Only the frame asks how wide the window is** (`@media`: the menu and the bar). Everything in a page asks how wide the page or its list is (`@container`). The code needs a few of those widths; they are in `src/lib/frame.ts`.
- **A new width is where the words stop fitting**, in rem or em, never the size of a device. Try a page from 320 to 1920 wide: nothing may stick out, and it may not go back to a smaller shape as the window widens.
- **What lies over a page** is a `Layer` (`src/components/layer.tsx`): a question, a menu, a form or the search. Use it for anything new: it keeps the focus, gives it back, closes with Escape, a phone's Back or a press outside, and is a sheet from the foot on a phone. A question is an `Action` (`src/lib/action.ts`), and a form is a `SideSheet`, which asks before something typed is lost.
- **The top of a page** is `Head`, a part of a page is a `Card`, and a list is a `DataTable`: one table in three shapes, by the width of the list. The whole row is the link.
- **A status** is a dot and a word (`StateWord`). The word always says it.
- **Text** is at least 4.5 to 1 on what it stands on. In high contrast (`forced-colors`), on paper and with reduced motion the rules are in `src/app/modes.css`.
- **What a page asks the cloud** goes through `src/lib/answers.ts`: an answer is shown at once when it was read before, asked again when Dan comes back to the tab, and asked again after everything that Dan changes.

Each page is a small `page.tsx` that names its tab, and its view is in `src/components`. The styles are in `src/app/*.css`, one file for each kind of part.

## The installed app

It can be installed on a phone or a computer (DAN-227): **Install** in Chrome or Edge, **File, Add to Dock** in Safari on a Mac. On an iPhone or iPad: **More, Put on this phone**.

- **It keeps no page and no answer of the cloud on the device**: only what the browser keeps too, the sign-in, a few choices such as the folded menu, and what is left to do after a shop was removed for good. The worker (`public/sw.js`) runs in the installed app only and has no cache. With no connection it shows a page of its own, with Try again.
- **The sign-in on an iPhone.** An app on the home screen has a storage of its own, and iOS copies only the cookies there. So while the page `/put-on-this-phone` is open in Safari, the sign-in is also in a cookie: for that one page, over HTTPS to this app's own host, for an hour at most, and it goes when the page is left (`src/lib/hand-over.ts`). The app's first start takes it from there into its own storage. Only Safari on an iPhone or iPad makes that cookie.
- **A newer version** is offered as **Update** in the menu, and loads once it is pressed (`src/lib/new-version.ts` asks `/api/version`, which holds the time of the build). Nothing loads by itself, so nothing typed is lost.
- **The icons** are drawn from the seal by `scripts/render-icons.mjs`. After a change of the seal run it again and commit what it writes.

## Run it

Node 22 or newer.

```bash
npm install
```

```bash
NEXT_PUBLIC_DAN_CLOUD_URL=http://localhost:2290 NEXT_PUBLIC_GOOGLE_CLIENT_ID=<client id> npm run dev
```

It runs on port 3010.

| Variable | Meaning |
| --- | --- |
| `NEXT_PUBLIC_DAN_CLOUD_URL` | The Dan cloud (`https://cloud.dan.partners` in production). |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Dan's Google OAuth client id (web). Public, not a secret; the cloud must have the same one in `DAN_GOOGLE_CLIENT_ID`. |
| `ADMIN_SERVER_SECRET` | The one secret, for [Ask AI](#ask-ai): at least 32 characters, the same as in the cloud's settings, and used for nothing else. Only the server part reads it. Without it Ask AI says what is missing, and everything else works. |
| `NEXT_PUBLIC_DAN_ORDER_URL`, `NEXT_PUBLIC_DAN_DASHBOARD_URL` | Optional: the ordering site and the dashboard that the links lead to. Without them the live ones. |
| `NEXT_PUBLIC_DAN_STAND_IN_GOOGLE` | Local runs and tests only: the stand-in for Google (`e2e/stand-ins/google.mjs`). Ignored in a production build. |

The sign-in is kept in the browser (localStorage) and shared by its tabs (DAN-124): it lasts until 30 days after Dan last used it, each visit renewing it in the cloud, and signing out in one tab signs out the others. When it has ended, the sign-in page says so and then opens the page Dan was on. **Sign out everywhere**, behind the account button (behind **More** on a phone), ends every admin sign-in for Dan's email, on every device, after asking; it is in the activity log. On a shared computer, sign out when finished, and keep a passcode on a phone that has the app.

## Deploy

A Vercel project from this repo, at `admin.dan.partners`, with the first three settings above. Vercel builds `main` only (`vercel.json`): the cloud answers this app at no other address, so nobody could sign in to a preview of a branch. The Google client and the cloud's settings are in the cloud's DEPLOY.md, step 5. The app sends `X-Frame-Options: DENY` and tells search engines to stay away.

**Setting up Ask AI:**

1. Make a new secret:

   ```bash
   openssl rand -base64 32
   ```

2. Set it as `ADMIN_SERVER_SECRET` in two places, the same value: the cloud on DigitalOcean (Encrypted), and this project on Vercel (Production, marked Sensitive). Never with a name that begins with `NEXT_PUBLIC_`, because Next puts those into the browser's files.
3. Deploy this app again, because Vercel gives a new setting only to a new deployment.
4. Add the first key under **AI keys, Ask AI**, and set a monthly limit at the provider: it bills us for what Ask AI uses.

The server part runs in London (`vercel.json`), like the cloud. One step of a chat may take up to five minutes, and **Stop** ends it on the server too (`supportsCancellation`, for the chat alone: a change that Dan confirmed is never cut off half way).

**What a page may load and send to** is a list in `next.config.ts` (`Content-Security-Policy`, DAN-281): this site, the cloud, and Google's sign-in. Whoever needs another site in a page adds it there. The browser tests fail when a page is refused something.

## Testing

```bash
npm test
```

```bash
npm run lint
```

The browser tests drive the real panel against a real Dan cloud and the stand-ins for Google and for DNS over HTTPS:

```bash
node e2e/stand-ins/google.mjs
```

```bash
node e2e/stand-ins/dns.mjs
```

Start the cloud with `DAN_STORAGE_DIR` set to an empty folder (the demo shops' photos are kept there; the cloud makes the six built-in demos at start, which takes about half a minute in a debug build), `DAN_DASHBOARD_ORIGINS=http://localhost:3000` first in its list (the support link goes to the first dashboard address; the tests expect this one, or `DAN_E2E_DASHBOARD_ORIGIN`), `DAN_ADMIN_EMAILS` with the address in `e2e/dan.ts`, `DAN_GOOGLE_CLIENT_ID=dan-admin-e2e.apps.googleusercontent.com DAN_ADMIN_ORIGINS=http://localhost:3010 DAN_GOOGLE_CERTS_URL=http://127.0.0.1:9140/certs`, `DAN_SECRETS_KEY` with a key of its own (`dan-cloud secrets-key`; the keys for Ask AI are sealed with it), and `DAN_DNS_URL=http://127.0.0.1:9150/resolve DAN_OWN_DOMAIN_CNAME=b9873fdfead3f38d.vercel-dns-017.com`, so that it never asks real DNS. Then:

```bash
DAN_E2E_ADMIN=1 DAN_E2E_DNS=http://127.0.0.1:9150 npx playwright test
```

Without `DAN_E2E_DNS` the test of own domains is skipped.

| File | What it checks |
| --- | --- |
| `e2e/admin.spec.ts` | Dan's jobs, one test each: invites; what somebody wrote, and the number of the Inbox; taking somebody off the list; one shop's doors, who runs it, its plan and deal, what a move to Dan Basic says about printed cards, its reset links; a demo; a test shop; a suspended shop's orders as a file, and why it is not removed; an AI key with the admin MCP; menu drafts; own domains; what Home says; figures that cannot be read; the Inbox with the keyboard alone. |
| `e2e/ask-ai.spec.ts` | Ask AI: its keys, that no change is made without a yes to the very card, that an answer loads nothing, the keyboard, what it says before it is set up, and the chat beside and over a page at 15 sizes. The model's words are made up in the test: no provider is ever asked. |
| `e2e/frame.spec.ts` | What is round every page: the menu, the bar on a phone, names of tabs and old addresses, Search, nothing wider than the window at 15 sizes, a silent cloud, and questions that no slip answers. |
| `e2e/installed.spec.ts` | The installed app: its name and icons, the sign-in on an iPhone, a newer version, and the page for no connection. That last one needs a production build: `DAN_E2E_BUILT=1`. |
| `e2e/signing-in.spec.ts` | The company line on the sign-in page, only the admin accounts, 30 days, all tabs together, Sign out everywhere, and a sign-in that has ended. |

Every test makes the shops and people it needs (`e2e/dan.ts`), so they run in any order and on a database that is kept. All but the ones about signing in share one sign-in, because the cloud takes ten in five minutes from one caller, and it lets one address join 20 times an hour: "Too many tries" goes when the local cloud is started again.
