// Written once, when the app is built: the build that is live is the one that answers (src/lib/new-version.ts).
export const dynamic = "force-static";

/** When this build was made. `next dev` has none: there every file changes all the time. */
const BUILD = process.env.NODE_ENV === "production" ? new Date().toISOString() : "";

export function GET() {
  return Response.json({ build: BUILD });
}
