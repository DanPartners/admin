/*
 * The worker of the installed app (src/lib/worker.ts, DAN-227). It does one
 * thing: when a page cannot be fetched, it shows the page below, with a way to
 * try again, where a browser would show one of its own. In Chrome and Edge an
 * app and the tabs of its browser share a worker, so a tab shows it as well.
 *
 * Nothing is kept on the device. Not a page, not an answer of Dan's cloud, not
 * even this one page, which is written out here: the app is for what is true
 * now, and a phone can be lost. Its test holds it to that.
 */

// Everything the page needs is in it: no script, no picture, no font. Its empty link opens the address that was asked for.
const PAGE = `<!doctype html>
<html lang="en-GB">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <meta name="theme-color" content="#F4EFE4" />
    <meta name="robots" content="noindex" />
    <title>No connection · Dan admin</title>
    <style>
      * {
        box-sizing: border-box;
        margin: 0;
      }
      html {
        background: #f4efe4;
        color: #1b1916;
        font: 1rem/1.5 "DM Sans", system-ui, sans-serif;
        -webkit-text-size-adjust: 100%;
      }
      main {
        display: grid;
        align-content: center;
        justify-items: start;
        gap: 1rem;
        width: min(100%, 28rem);
        min-height: 100vh;
        min-height: 100dvh;
        margin-inline: auto;
        padding: max(1.5rem, env(safe-area-inset-top)) max(1.25rem, env(safe-area-inset-right)) max(1.5rem, env(safe-area-inset-bottom)) max(1.25rem, env(safe-area-inset-left));
      }
      h1 {
        font-size: 1.375rem;
        font-weight: 600;
        line-height: 1.3;
      }
      p {
        color: #645f56;
      }
      a {
        display: inline-flex;
        align-items: center;
        min-height: 2.75rem;
        padding: 0.5rem 1.25rem;
        border-radius: 0.75rem;
        background: #b83a2e;
        color: #fff;
        font-weight: 600;
        text-decoration: none;
      }
      a:focus-visible {
        outline: 2px solid #1b1916;
        outline-offset: 2px;
      }
    </style>
  </head>
  <body>
    <main>
      <svg width="56" height="56" viewBox="0 0 420 420" role="img" aria-label="Dan">
        <rect width="420" height="420" rx="92" fill="#B83A2E" />
        <path
          fill="#FFFFFF"
          fill-rule="evenodd"
          transform="translate(85 58)"
          d="M35 0h80v60H35zM55 20v20h40V20zM135 0h80v60h-80zM155 20v20h40V20zM35 78h180v110h-80v18h115v20h-95v63l-10 15-10-15-10 15-10-15-10 15-10-15v-63H0v-20h115v-18H35zM55 98v25h60V98zM135 98v25h60V98zM55 143v25h60v-25zM135 143v25h60v-25zM106 244v7h38v-7zM106 263v7h25v-7z"
        />
      </svg>
      <h1>Dan admin could not be reached</h1>
      <p>Check this device's connection, then try again. The page you were opening comes back.</p>
      <!-- An empty address is the page that was asked for. -->
      <a href="">Try again</a>
    </main>
  </body>
</html>
`;

// There is nothing stored that an older worker could still need, so a new one takes over at once.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  // Only a page that is opened. The app says by itself which of its calls came to nothing.
  if (event.request.mode !== "navigate") return;
  event.respondWith(fetch(event.request).catch(noConnection));
});

function noConnection() {
  return new Response(PAGE, { status: 503, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}
