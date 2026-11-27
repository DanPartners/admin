// A stand-in for Google's sign-in, for local runs and tests only. Never the real Google.
//
//   node e2e/stand-ins/google.mjs [port]      (default 9140)
//
// It makes its own RSA key when it starts, publishes the public half at
// /certs (as Google does at www.googleapis.com/oauth2/v3/certs), and signs ID
// tokens like Google's at /token?email=...&verified=true for the client id in
// DAN_E2E_GOOGLE_CLIENT_ID. Point the test cloud at it with
// DAN_GOOGLE_CERTS_URL=http://127.0.0.1:9140/certs and the same client id.
import crypto from "node:crypto";
import http from "node:http";

const port = Number(process.argv[2] ?? process.env.PORT ?? 9140);
const clientId = process.env.DAN_E2E_GOOGLE_CLIENT_ID ?? "dan-admin-e2e.apps.googleusercontent.com";
const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const kid = `stand-in-${Date.now().toString(36)}`;
const jwk = { ...publicKey.export({ format: "jwk" }), kid, alg: "RS256", use: "sig" };
const b64 = (value) => Buffer.from(typeof value === "string" ? value : JSON.stringify(value)).toString("base64url");

function token(email, verified) {
  const now = Math.floor(Date.now() / 1000);
  const head = b64({ alg: "RS256", typ: "JWT", kid });
  const body = b64({ iss: "https://accounts.google.com", aud: clientId, sub: `stand-in-${email}`, email, email_verified: verified, iat: now, exp: now + 3600 });
  const signature = crypto.sign("RSA-SHA256", Buffer.from(`${head}.${body}`), privateKey).toString("base64url");
  return `${head}.${body}.${signature}`;
}

http
  .createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    res.setHeader("access-control-allow-origin", "*");
    res.setHeader("content-type", "application/json");
    if (url.pathname === "/certs") return res.end(JSON.stringify({ keys: [jwk] }));
    if (url.pathname === "/token") {
      const email = url.searchParams.get("email") ?? "";
      return res.end(JSON.stringify({ idToken: token(email, url.searchParams.get("verified") !== "false") }));
    }
    res.statusCode = 404;
    res.end("{}");
  })
  .listen(port, "127.0.0.1", () => console.log(`stand-in Google on ${port}`));
