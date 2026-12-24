// Renders the PNG and ICO icons from the SVG mark with the Chromium that
// Playwright installs for the browser tests. No extra dependency.
//
//   node scripts/render-icons.mjs
//
// The browser's tab shows the red seal, like Dan's other sites. The installed
// app shows the seal on ink, so that on a phone it is told apart from the shop
// dashboard's icon, which is the seal alone (RK, 24 Dec 2026, DAN-227).
//
// Source: src/app/icon.svg (the seal).
// Outputs: src/app/favicon.ico, src/app/apple-icon.png, public/icons/*.png
import { readFile, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const INK = "#1B1916";
const seal = await readFile(new URL("../src/app/icon.svg", import.meta.url), "utf8");
const inner = seal.match(/<svg[^>]*>([\s\S]*)<\/svg>/)?.[1];
if (!inner) throw new Error("No seal found in src/app/icon.svg");

/** The seal in the middle of a square of ink. Sizes are on the seal's own 420 unit square. */
function onInk({ sealSize, corner }) {
  const at = (420 - sealSize) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 420"><rect width="420" height="420" rx="${corner}" fill="${INK}"/><g transform="translate(${at} ${at}) scale(${sealSize / 420})">${inner}</g></svg>`;
}
const app = onInk({ sealSize: 278, corner: 92 });
// iOS rounds the corners itself, and shows black where an icon is see-through.
const apple = onInk({ sealSize: 278, corner: 0 });
// Android cuts its own shape out of this one: the seal stays inside the middle circle of 80%, which is never cut.
const maskable = onInk({ sealSize: 256, corner: 0 });

// Set DAN_CHROMIUM to use a Chromium other than the one Playwright downloaded.
const browser = await chromium.launch(process.env.DAN_CHROMIUM ? { executablePath: process.env.DAN_CHROMIUM } : {});

async function render(svg, size, { transparent = false } = {}) {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  const png = await page.screenshot({ omitBackground: transparent, clip: { x: 0, y: 0, width: size, height: size } });
  await page.close();
  return png;
}

// An .ico file is a small directory followed by ordinary PNG images.
function ico(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = 6 + 16 * images.length;
  const entries = images.map(({ size, png }) => {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size === 256 ? 0 : size, 0);
    entry.writeUInt8(size === 256 ? 0 : size, 1);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += png.length;
    return entry;
  });
  return Buffer.concat([header, ...entries, ...images.map((image) => image.png)]);
}

const out = (path) => new URL(`../${path}`, import.meta.url);

const favicon = [];
for (const size of [16, 32, 48]) favicon.push({ size, png: await render(seal, size, { transparent: true }) });
await writeFile(out("src/app/favicon.ico"), ico(favicon));
await writeFile(out("src/app/apple-icon.png"), await render(apple, 180));
await writeFile(out("public/icons/icon-192.png"), await render(app, 192, { transparent: true }));
await writeFile(out("public/icons/icon-512.png"), await render(app, 512, { transparent: true }));
await writeFile(out("public/icons/icon-maskable-512.png"), await render(maskable, 512));

await browser.close();
console.log("Rendered favicon.ico, apple-icon.png and public/icons/*.png");
