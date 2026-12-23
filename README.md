# Dan admin

Dan's own admin panel (DAN-46). Private: only Dan uses it, and only two Google accounts can sign in: `admin@slashie.app` and `slashie.ltd@gmail.com`. The list lives in the cloud's settings (`DAN_ADMIN_EMAILS`), and the cloud checks every sign-in itself. Nothing in this app decides who is let in.

It talks to the [Dan cloud](https://github.com/DanPartners/cloud)'s admin API (`POST /graphql` on the cloud's own address, `https://cloud.dan.partners`; see the cloud README, "The one API", and the wiki note Cloud-GraphQL-API).

## What it shows and does

| Page | What is there |
| --- | --- |
| Overview | What is waiting for Dan, first (DAN-226): a service that is down, domains ready to connect, people who asked to join and have no invite yet, and domains an owner removed that can come out of Vercel, each with a button to where it is done, or that nothing is waiting. Then the platform's services (database, Stripe card payments, Dan's card fee, Uber Direct, Google sign-in) in a line, each of them behind **See each service** (open when one is down), and the counts: shops, and active ones (not suspended by Dan). Demo and test shops are not counted. |
| Shops | Every shop, newest first, with a search: Dan's status (Active, Suspended), its plan, card payments, the owner's email. Demo shops are on their own page. Test shops are listed, marked **Test**. For today, 7 days or 30 days (DAN-60): all real shops' orders, sales and online share of sales together (demo and test shops left out), and each shop's, which the list can be ordered by. **New test shop** (DAN-160) opens its form: a real shop for trying Dan as an owner would, copied from a demo (which gives it its kind of shop, its menu, photos and settings), on Dan Basic or Dan Pro, for an owner email no shop has; the cloud emails the owner a link to choose a password, shown once here too. Dan's use `mock+<address name>@dan.partners`. In the activity log. |
| A shop | The same in full, its usage and sales (orders, sales, online share and average order, with the sales split by where the order came from, how it is received and how it is paid), its last 20 orders (read only), and whether the owner has it open, taking orders, or closed (DAN-88; the owner's own switch, which Dan only reads). Actions: open as owner (a support session, DAN-62), a reset link for the owner, suspend and restore (Dan's own, until DAN-88 called close and reopen), the shop's own deal, and resetting its Stripe connection, Uber Direct (DAN-61) or Square (DAN-243). For a shop whose POS is Square, the card payments say how its Square stands; **Reset Square connection** ends Dan's access to its Square account, so the owner connects again. A test shop is marked **Test**. What stops a shop or takes it away is in the small menu at the end of its title (DAN-226): **Suspend shop**, and **Remove for good** (DAN-160), for a real or test shop, not a demo: after Dan types its address name, its record, database, photos, unused links and AI sign-ins are deleted and its address name is free again; its terms acceptances stay, and it is in the activity log. It cannot be undone. Its Stripe account and any own domains in Vercel are not touched: the dialog says so when it has them. **Menu draft** (DAN-144): a CSV in Dan's menu columns, up to 1 MB, saved as a draft on the shop's Menu page, which its owner checks and publishes; nothing reaches customers until they do. Not for a suspended shop. |
| Plans | Each shop's plan, Dan Basic or Dan Pro (DAN-109), in the shop list and on its page, where **Move to Dan Pro** or **Move to Dan Basic** changes it after a confirm, and the activity log keeps it. Pro unlocks every Pro feature at once; it has no price yet, so nothing is charged. |
| Demo shops | Every demo shop (DAN-105), by address name, with its name, its own address and orders today: shops anyone can order from and open the dashboard of as a visitor, whose orders go after two hours. **New demo shop** opens the form that copies a demo to a new address (checked by the cloud like any shop's), with names in English and Chinese: its menu, options and extras, charges and discounts, allergens, colour, logo, ordering settings and photos, and no orders or activity. **Open as owner** as for any shop. **Remove**, in the small menu at the end of its row and after a confirm, deletes its database, photos and record. The built-in ones (Takoyaki Party at `demo`, Pearl Party at `pearl-party`, Mill Lane Café at `mill-lane`, The Oak Room at `the-oak-room`, Elm & Co at `elm-and-co`) come back, as they first were, when the cloud next starts; while one is missing, **Make the built-in demos again** makes it at once (DAN-116). Each action is in the activity log. **Own address** (DAN-121) switches a demo's own `<address name>.dan.partners` on or off, after a confirm and in the activity log: a demo keeps it whatever its plan (for a real shop it is part of Dan Pro), and its links and QR codes keep using its main address. |
| Own domains | Domains owners on Dan Pro are connecting to their shops themselves (DAN-52 part B, DAN-123), from the dashboard's Settings, Domain: at most 3 a shop. Ready ones first (the owner's DNS record points at Dan), then removed, waiting for DNS and refused, each with its shop and plan, the record the owner was told to add, who runs their DNS, and what the cloud's last check found (it checks every five minutes). **Connect** (after adding the domain in the ordering site's Vercel project, Settings, Domains, and waiting for Vercel to show it valid; the page lists the steps) makes it work at once; it warns when the cloud has not seen the record yet, and the cloud refuses it for a shop on Basic. **Refuse** asks for a reason the owner reads. A domain the owner removed has already stopped working: take it out of Vercel, then **Done, out of Vercel** clears it. Each action is in the activity log. No email is sent: this page is where Dan sees what is waiting. |
| Waiting list | Who asked to join, with what they said about their shop on the website's form: its name and type, their till or POS, what they would like, where they heard of Dan, and a message (DAN-238). The people waiting for an invite first, then the ones invited, then the ones who joined, newest first in each (DAN-226). Invite them, or **Invite someone** with any email. |
| Terms | The terms in force; publish a new version (pasted or from a file); withdraw the version in force (DAN-73), which the page suggests when the text looks like a draft. |
| Activity | Every sign-in and action, who did it and when. A change an AI assistant made is listed under its key: "AI key <name>, made by <email>". |
| AI keys | Keys for Dan's admin MCP (DAN-116), which let an AI assistant such as Claude Code list, make and remove demo shops, switch a demo's own address on or off (`set_demo_subdomain`, DAN-119), make the built-in demos again, save a menu it has read from a shop's photo, PDF or web page as a draft in that shop (`draft_shop_menu`, DAN-144), save translations of a Dan Pro shop's menu names as drafts (`draft_shop_menu_names`, DAN-137), and read the overview counts, the shops and their recent orders; nothing else. **New key** asks for its name and shows the key once, with where it goes (the `X-Dan-Admin-Key` header for `<cloud>/mcp`). The list shows each key's name, last 4 characters, who made it, when, and when it was last used. **Revoke** stops a key at its next request; revoked keys stay listed. The cloud keeps only each key's hash and decides what a key may do. |

Every action says what will happen and asks to confirm. Nothing that stops or removes something is one press away: it is in a small menu, and the red button is the last one, in the dialog (DAN-226). A link is shown once, with a copy button. The page refreshes only after you close it, so the link cannot vanish before you copy it, and once closed it is gone from the page. Links are never recorded. Dan can read every shop but changes only Dan's own things, never a shop's menu or orders (decided 27 Nov 2026). A menu draft is not a change to the menu: the owner checks and publishes it (RK, 7 Dec 2026, DAN-144).

**Open as owner** (DAN-62) makes a one-time link, to be opened within 5 minutes, that opens the shop's dashboard in a new tab as a support session: the owner in everything but the owner's own money and legal acts (terms and deal, Stripe, cancelling an order paid by card), for 30 minutes, in that tab only. A band at the top of the dashboard says it is Dan support and ends it. It is recorded here, and everything changed shows in the shop's own Activity as Dan support. For every shop Dan has not suspended, the demo shops included.

## How it looks

As the dashboard does (DAN-227): warm paper, ink and the red seal, one typeface, a card for each idea, green for on and paid, red for the next step and what needs Dan. The colours, sizes and corners in `src/app/globals.css` and the button in `src/components/button-style.ts` have the dashboard's names and values: change them there first, then here. The building blocks are in `src/components/ui.tsx`; a page is made of those and draws nothing of its own.

One header row at every width: from 1024px the pages side by side and the account behind a round button, under it both behind **Menu**. Each page is a small `page.tsx` that names its tab, and its view is in `src/components`. Lists are a grid of columns on a computer and stacked, with each value's name beside it, on a phone, so nothing is wider than the screen. Text is at least 4.5 to 1 on what it stands on, and anything pressed is at least 44px.

## Run it

Node 22.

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
| `NEXT_PUBLIC_DAN_STAND_IN_GOOGLE` | Local runs and tests only: the stand-in for Google (`e2e/stand-ins/google.mjs`). Ignored in a production build. |

The sign-in is kept in the browser (localStorage) and shared by its tabs (DAN-124): it lasts until 30 days after Dan last used it, each visit renewing it in the cloud, and signing out in one tab signs out the others. A sign-in the earlier version kept for one tab is moved over once. **Sign out everywhere**, behind the account button (in **Menu** on a phone), ends every admin sign-in for Dan's email, on every device, after asking; it is in the activity log. On a shared computer, sign out when finished. No secret is ever set here.

## Deploy

A Vercel project from this repo, at `admin.dan.partners`, with the two `NEXT_PUBLIC_` settings above. The Google client and the cloud's settings are in the cloud's DEPLOY.md, step 5. The app sends `X-Frame-Options: DENY` and tells search engines to stay away.

## Testing

```bash
npm test
```

```bash
npm run lint
```

The browser test drives the real panel against a real Dan cloud and the stand-in for Google:

```bash
node e2e/stand-ins/google.mjs
```

Start the cloud with `DAN_STORAGE_DIR` set to an empty folder (the demo shops' photos are kept there; the cloud makes the five built-in demos at start, which takes about half a minute in a debug build), `DAN_DASHBOARD_ORIGINS=http://localhost:3000` first in its list (the support link goes to the first dashboard address; the test expects this one, or `DAN_E2E_DASHBOARD_ORIGIN`), `DAN_GOOGLE_CLIENT_ID=dan-admin-e2e.apps.googleusercontent.com DAN_ADMIN_EMAILS=admin@slashie.app,slashie.ltd@gmail.com DAN_ADMIN_ORIGINS=http://localhost:3010 DAN_GOOGLE_CERTS_URL=http://127.0.0.1:9140/certs`, then:

```bash
DAN_E2E_ADMIN=1 npx playwright test
```

It checks that another Google account is refused, and that Dan can sign in, read the overview, invite someone (who then joins), see someone who asked counted on Overview until they are invited (DAN-226), make the one-time link that opens that shop as its owner in the dashboard (the link is not followed: support sessions are the dashboard's to test), suspend the shop and restore it, move it to Dan Pro and back, set a deal, and see it all in the activity log. The shop it makes is the only shop it changes, though it also adds to the waiting list and Dan's activity log. It joins one shop a run, and the cloud lets one address join 20 times an hour; restarting the cloud clears the count. On 2 Dec 2026 (DAN-95) it passed against a local cloud.

A second test (DAN-105, DAN-121) checks the demo shops: the five built-in ones are listed there and not in the shop list, with Pearl Party's own address on; Dan makes one from Takoyaki Party, switches its own address on and off again, an address already taken is refused with the cloud's words, its page leads back to the demo shops, Open as owner makes its one-time link, Remove takes it away, and the activity log has it all. It removes the demo it makes. On 4 Dec 2026 it passed against a local cloud.

A third test (DAN-116) makes an AI key, reads it from the dialog once, and uses it as an assistant would (no browser, the key in `X-Dan-Admin-Key`) to remove The Oak Room through the admin MCP; then Make the built-in demos again brings it back, the key's last use shows, Revoke stops it (the next MCP request gets 401), and the activity log names the key for its change and Dan for his. On 4 Dec 2026 all three tests passed against a local cloud.

A test for DAN-160 needs nothing more: Dan makes a test shop from Mill Lane Café on Dan Pro (the form's button stays off until the owner email is one), the password link is shown once, the shop is listed marked Test on Dan Pro and the platform figures say test shops are left out; on its page, Remove for good stays off until its address name is typed (in any case), then the shop is gone from the list; a demo's page has no Remove for good; the activity log has both. It removes the shop it makes. On 17 Dec 2026 it passed against a local cloud, with the DAN-105, DAN-116, DAN-124 and DAN-144 tests and the first.

A fourth test (DAN-123) needs the stand-in for DNS over HTTPS too, so the cloud never asks real DNS:

```bash
node e2e/stand-ins/dns.mjs
```

Start the cloud with `DAN_DNS_URL=http://127.0.0.1:9150/resolve DAN_OWN_DOMAIN_CNAME=b9873fdfead3f38d.vercel-dns-017.com` as well, then run with `DAN_E2E_DNS=http://127.0.0.1:9150`. It makes a shop on Dan Pro whose owner adds three domains (the test sets their DNS at the stand-in: Cloudflare's nameservers, one CNAME pointing at Vercel); the ready one is listed first with its record and DNS company, Connect on a waiting one warns, Connect on the ready one connects it (the owner's addresses then have it), Refuse wants a reason and the owner then reads it, a connected domain the owner removes shows as Removed until Done clears it, and the activity log has it all. Without `DAN_E2E_DNS` it is skipped. 

A fifth test (DAN-124) needs nothing more: signed in, a second tab is signed in and stays so once the first closes; a sign-in kept by the earlier version for one tab is moved over; Sign out everywhere asks first, signs out every tab, and the old token no longer works; the activity log has it. The suite signs in 10 times, all the cloud takes in 5 minutes from one caller: run it again straight away and sign-in says "Too many tries" (restart the local cloud, or wait), and a new test shares the last ones' sign-in. On 4 Dec 2026 all five tests passed against a local cloud.

A sixth test (DAN-144) makes a shop, saves a menu draft in it from a CSV on its page, makes an AI key and saves a second draft through the admin MCP's `draft_shop_menu` (a price left blank, a line to check), then reads the owner's drafts as the dashboard does: both are there, made by Dan, and the menu is as it was. Revoke stops the key, and the activity log has both drafts, Dan's under his email and the key's under its name. On 8 Dec 2026 the five tests that need no stand-in for DNS passed against a local cloud.

Two more (DAN-226, DAN-227) look at the pages themselves, with one sign-in between them. Overview, with the cloud's answer changed on the way (what is waiting cannot all be made on one cloud): nothing waiting says so; a service that is down comes before a domain ready to connect and someone who asked to join, and opens the list of services. On a phone: one header row and a Menu button, each page's tab is named after it, nothing is wider than the screen, Escape closes the menu and gives the button back to the keyboard, and Sign out everywhere is inside and still asks. On 23 Dec 2026 all nine tests passed against a local cloud.
