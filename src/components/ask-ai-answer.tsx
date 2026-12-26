"use client";

import Link from "next/link";
import { memo } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { linkOf } from "@/lib/ai/view";

/*
 * What the model wrote. It can repeat what a stranger wrote to us, so it loads
 * nothing and leads nowhere else: no pictures, no HTML, and links only to pages
 * of this app. Else an address with our data in it could carry that away.
 */
const PARTS: Components = {
  a({ href, children }) {
    const path = linkOf(href);
    return path ? (
      <Link href={path} prefetch={false} className="inline-link">
        {children}
      </Link>
    ) : (
      <span>{children}</span>
    );
  },
  img: ({ alt }) => <span>{alt}</span>,
  // The chat's own name is the heading over it.
  h1: "h3",
  h2: "h3",
  h3: "h4",
  h4: "h5",
  h5: "h6",
  table: ({ children }) => (
    <div className="ask-table" tabIndex={0} role="group" aria-label="Table">
      <table>{children}</table>
    </div>
  ),
};

/** Drawn once: a long chat stays quick while the next answer comes. */
export const AskAiAnswer = memo(function AskAiAnswer({ text }: { text: string }) {
  return (
    <div className="ask-answer" data-testid="ask-answer">
      <Markdown remarkPlugins={[remarkGfm]} components={PARTS}>
        {text}
      </Markdown>
    </div>
  );
});
