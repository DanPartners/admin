"use client";

import { useSyncExternalStore } from "react";
import { FINE, type Connection, type Watch } from "@/lib/connection";
import { clock } from "@/lib/format";
import { LoadError } from "./load-error";

/** Over every page while something is silent: who it is, and that it is not only this page (DAN-227). */
export function ConnectionLine({ connection }: { connection: Watch }) {
  const now = useSyncExternalStore(connection.subscribe, connection.read, () => FINE);
  if (now.state === "fine") return null;
  return (
    <LoadError warn={now.state === "device"} busy={now.busy} onRetry={() => void connection.check()} testId="connection">
      {silentWords(now)}
    </LoadError>
  );
}

function silentWords({ state, triedAt }: Connection): string {
  const tried = triedAt === null ? "" : ` Tried at ${clock(new Date(triedAt).toISOString())}.`;
  switch (state) {
    case "device":
      return `No connection on this device.${tried}`;
    case "database":
      return `Dan's cloud answers, but its database does not. Every shop may be affected.${tried}`;
    default:
      return `Dan's cloud does not answer. Every shop may be affected.${tried}`;
  }
}
