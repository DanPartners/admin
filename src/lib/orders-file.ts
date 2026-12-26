import { AdminError, API_URL, gql } from "./api";
import { londonDay } from "./format";

/**
 * A shop's orders as a file (DAN-318), for an owner who asks for them and
 * cannot sign in: a suspended shop stays closed. The cloud makes a link that
 * works for five minutes, and the page fetches the file from it at once, so
 * the link itself is never shown.
 */

/** Days in London, such as 2026-12-24, the first and the last included. */
export type Days = { from: string; to: string };

export type MadeFile = {
  /** The path after the cloud's address. */
  link: string;
  /** The orders in it that the shop's sales count: every one but those called off. */
  orderCount: number;
  /** The orders in it that were cancelled or rejected. */
  cancelledCount: number;
  totalPence: number;
};

/** What the form starts with: this month and the twelve before it, the most that one file covers. */
export function longestDays(now: number): Days {
  const to = londonDay(now);
  return { from: `${Number(to.slice(0, 4)) - 1}${to.slice(4, 8)}01`, to };
}

export const makeOrdersFile = (token: string, shop: string, { from, to }: Days) =>
  gql<{ downloadOrders: MadeFile }>(
    "mutation($shop: String!, $from: String!, $to: String!) { downloadOrders(shop: $shop, from: $from, to: $to) { link orderCount cancelledCount totalPence } }",
    { shop, from, to },
    token,
  ).then((d) => d.downloadOrders);

/** The file behind a link, whole or not at all: one that broke off is never saved as if it were the whole of it. */
export async function fetchOrdersFile(link: string): Promise<{ name: string; file: Blob }> {
  try {
    const answer = await fetch(`${API_URL}/${link}`, { cache: "no-store", credentials: "omit" });
    if (answer.ok) {
      const name = /filename="([^"]+)"/.exec(answer.headers.get("content-disposition") ?? "")?.[1];
      return { name: name ?? "orders.csv", file: await answer.blob() };
    }
  } catch {
    // Said below, in the same words: Dan can only try again.
  }
  throw new AdminError("download_broke", "The download broke off, and no file was saved. Try again.");
}

/** Hands a file to the browser, which saves it under this name. */
export function saveFile(name: string, file: Blob): void {
  const url = URL.createObjectURL(file);
  const anchor = document.createElement("a");
  anchor.download = name;
  anchor.href = url;
  anchor.click();
  // The browser may still be reading it.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
