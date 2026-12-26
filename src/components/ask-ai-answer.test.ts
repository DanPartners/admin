import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AskAiAnswer } from "./ask-ai-answer";

/** What the browser gets for these words of a model. */
const drawn = (text: string) => renderToStaticMarkup(createElement(AskAiAnswer, { text }));
/** Every attribute that could load something or lead somewhere. */
const leadsTo = (html: string) => [...html.matchAll(/\s(?:src|srcset|href|action|formaction|poster|data|style|background|xlink:href|ping)="([^"]*)"/g)].map(([, value]) => value);

const ELSEWHERE = "https://evil.example/?q=our-data";

describe("an answer of Ask AI", () => {
  it("has headings, lists, tables and links to pages of this app", () => {
    const html = drawn("# In short\n\nSee [Lotus House](/shops/s1).\n\n- **One**\n- `two`\n\n| | Orders |\n|---|---|\n| Today | 3 |");
    expect(html).toContain("<h3>In short</h3>");
    expect(html).toContain('<a class="inline-link" href="/shops/s1">Lotus House</a>');
    expect(html).toContain("<strong>One</strong>");
    expect(html).toContain("<td>3</td>");
  });

  it.each([
    ["a picture", `![our data](${ELSEWHERE})`],
    ["a picture by reference", `![our data][1]\n\n[1]: ${ELSEWHERE}`],
    ["a picture in a link", `[![our data](${ELSEWHERE})](${ELSEWHERE})`],
    ["a link", `[our data](${ELSEWHERE})`],
    ["a link by reference", `[our data][1]\n\n[1]: ${ELSEWHERE} "our data"`],
    ["a bare address", `our data ${ELSEWHERE} www.evil.example/our-data someone@evil.example`],
    ["an address in brackets", `our data <${ELSEWHERE}> <mailto:someone@evil.example>`],
    ["an address of the same kind", "[our data](//evil.example/?q=our-data) [our data](/\\evil.example)"],
    ["a script in a link", "[our data](javascript:alert(1)) [our data](data:text/html;base64,PGI+)"],
    ["a note", `our data[^1]\n\n[^1]: ${ELSEWHERE}`],
    ["a task list", `- [x] our data ${ELSEWHERE}`],
  ])("loads nothing and leads nowhere with %s", (_, text) => {
    const html = drawn(text);
    expect(leadsTo(html)).toEqual([]);
    expect(html).not.toMatch(/<(?:a|img|picture|video|audio|source|iframe|object|embed|link|script|style|form|svg)\b/);
    // The words are still there to be read.
    expect(html).toContain("our data");
  });

  it("shows HTML as the words it is", () => {
    const html = drawn(`our data <img src="${ELSEWHERE}" onerror="alert(1)"> <a href="${ELSEWHERE}">here</a>\n\n<script>alert(1)</script>\n\n<iframe src="${ELSEWHERE}"></iframe>\n\n<div style="background:url(${ELSEWHERE})">x</div>`);
    expect(html).toContain("our data");
    expect(html).not.toMatch(/<(?:a|img|iframe|script|style)\b/);
    expect(html).not.toMatch(/<div style/);
  });
});
