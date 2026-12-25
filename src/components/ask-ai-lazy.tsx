"use client";

import dynamic from "next/dynamic";
import { Bones } from "./card";
import { Button } from "./ui";

/** The chat itself. A browser fetches it the first time that Ask AI is opened, and no page waits for it. */
export const AskAiPanel = dynamic(
  () =>
    import("./ask-ai-panel").then(
      (module) => module.AskAiPanel,
      // No connection, or a newer version of the app has taken the place of this one. It must not take the page with it.
      () => NotLoaded,
    ),
  { ssr: false, loading: () => <Bones rows={3} /> },
);

function NotLoaded() {
  return (
    <div className="ask-none" role="alert">
      <p>Ask AI could not be opened. Check this device&apos;s connection, then load the page again.</p>
      <Button onClick={() => window.location.reload()}>Load again</Button>
    </div>
  );
}
