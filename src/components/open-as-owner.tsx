"use client";

import { openSupport } from "@/lib/api";
import { ActionButton } from "./action";

/**
 * Open as owner (DAN-62): a one-time link that opens the shop's dashboard in
 * a new tab as a support session. On the shop page and the demo shops page
 * (DAN-105); the cloud says if it refuses.
 */
export function OpenAsOwner({ token, shop, testId = "open-support" }: { token: string; shop: { id: string; name: string }; testId?: string }) {
  return (
    <ActionButton
      label="Open as owner"
      variant="ink"
      title={`Open ${shop.name} as its owner?`}
      body={
        <>
          <p>Opens this shop&apos;s dashboard in a new tab as a support session. You can change what the owner can, for 30 minutes, and a band at the top says it is Dan support.</p>
          <p className="mt-2">Not in a support session: accepting the terms or deal, connecting Stripe, and cancelling an order paid by card. Those are the owner&apos;s own.</p>
          <p className="mt-2">It is recorded here, and everything you change shows in the shop&apos;s own Activity as Dan support, with your email on the line that opens the session.</p>
        </>
      }
      confirm="Make the session"
      run={async () => {
        const made = await openSupport(token, shop.id);
        return {
          label: "Support session ready",
          value: made.link,
          note: `Open it within ${made.linkMinutes} minutes; it works once. The session then lasts ${made.sessionMinutes} minutes, in that tab only. End it there when you are done.`,
          open: "Open the dashboard",
        };
      }}
      testId={testId}
    />
  );
}
