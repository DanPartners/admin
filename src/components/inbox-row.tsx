import { Globe, UserRound } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Mark } from "@/lib/format";
import { itemAbout, itemMark, itemSince, itemTag, itemTitle, itemWords, type InboxItem } from "@/lib/inbox";
import { Breaks } from "./breaks";

/** The same small picture for each kind as in Search and on Home. */
export const KIND_ICONS = { person: UserRound, domain: Globe };

/** What a row says of an item, here and on Home: what it is called and its state, then what it is and since when. */
export function ItemLines({ item, mark, now, children }: { item: InboxItem; mark: Mark | null; now: number; /** A line of its own under them. */ children?: ReactNode }) {
  const Icon = KIND_ICONS[item.kind];
  const about = itemAbout(item);
  return (
    <>
      <span className="inbox-kind">
        <Icon size={16} aria-hidden />
      </span>
      <span className="inbox-text">
        <span className="inbox-line">
          <span className="inbox-title">
            <Breaks text={itemTitle(item)} />
          </span>{" "}
          {mark ? (
            <span className="inbox-due" data-tone={mark.tone}>
              {mark.text}
            </span>
          ) : null}
        </span>{" "}
        <span className="inbox-line">
          <span className="inbox-reason">
            <span className="inbox-tag">
              {itemTag(item)}
              {about ? " · " : ""}
            </span>
            {about ? <span>{about}</span> : null}
          </span>{" "}
          <span className="inbox-ago">{itemSince(item, now)}</span>
        </span>
        {children}
      </span>
    </>
  );
}

/**
 * An item in the list, and the link that opens it. Its state stands beside its
 * name, or on the line under that where the list is narrow.
 */
export function InboxRow({
  item,
  longest,
  now,
  href,
  isOpen,
  wasOpened,
  onOpen,
}: {
  item: InboxItem;
  /** Who has waited the longest: it is said once. */
  longest: InboxItem | null;
  now: number;
  href: string;
  /** It is open beside the list. */
  isOpen: boolean;
  /** It was the last one that was opened. */
  wasOpened: boolean;
  /** `byKey`: with Enter, and not with a press. */
  onOpen: (byKey: boolean) => void;
}) {
  const mark = itemMark(item, longest, now);
  const names =
    item.kind === "person"
      ? { "data-testid": "waiting", "data-email": item.entry.email }
      : { "data-testid": "domain-row", "data-domain": item.request.domain };
  return (
    // The edge is for what waits for Dan, and not for a domain that was refused.
    <li {...names} data-tone={mark?.tone === "ok" || mark?.tone === "warn" ? mark.tone : undefined}>
      <Link
        href={href}
        prefetch={false}
        className="inbox-row"
        aria-current={isOpen ? "true" : undefined}
        data-opened={wasOpened || undefined}
        onClick={(event) => {
          // For another tab or window.
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          onOpen(event.detail === 0);
        }}
      >
        <ItemLines item={item} mark={mark} now={now}>
          {" "}
          <span className="inbox-words">{itemWords(item, now)}</span>
        </ItemLines>
      </Link>
    </li>
  );
}
