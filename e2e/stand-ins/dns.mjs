// A stand-in for DNS over HTTPS, for local runs and tests only. Never real DNS.
//
//   node e2e/stand-ins/dns.mjs [port]      (default 9150)
//
// It answers like Google's JSON API (dns.google/resolve) with only what a test
// set, so the cloud checks owners' own domains (DAN-123) without asking the
// internet. Point the test cloud at it with DAN_DNS_URL=http://127.0.0.1:9150/resolve.
//
//   GET  /resolve?name=order.shop.example&type=CNAME
//        {"Status":0,"Answer":[{"name":"order.shop.example.","type":5,"TTL":60,"data":"x.vercel-dns-017.com."}]}
//        or {"Status":3} (no such name) for anything not set.
//   POST /records {"name":"shop.example","type":"NS","answer":[{"name":"shop.example","type":"NS","data":"dina.ns.cloudflare.com."}]}
//        sets what a question answers; "answer": null forgets it.
import http from "node:http";

const port = Number(process.argv[2] ?? process.env.PORT ?? 9150);
const TYPES = { A: 1, NS: 2, CNAME: 5, AAAA: 28 };
/** "<name> <TYPE>" to the answer records. */
const zone = new Map();
const bare = (name) => String(name ?? "").trim().replace(/\.$/, "").toLowerCase();
const key = (name, type) => `${bare(name)} ${String(type ?? "").toUpperCase()}`;

function send(res, status, body) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

http
  .createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    if (req.method === "GET" && url.pathname === "/resolve") {
      const answer = zone.get(key(url.searchParams.get("name"), url.searchParams.get("type")));
      return send(res, 200, answer ? { Status: 0, Answer: answer } : { Status: 3 });
    }
    if (req.method === "POST" && url.pathname === "/records") {
      let raw = "";
      req.on("data", (chunk) => {
        raw += chunk;
        if (raw.length > 100_000) req.destroy();
      });
      req.on("end", () => {
        let body;
        try {
          body = JSON.parse(raw);
        } catch {
          return send(res, 400, { error: "not JSON" });
        }
        if (!body?.name || !TYPES[String(body.type).toUpperCase()]) return send(res, 400, { error: "name and type (A, NS, CNAME, AAAA) please" });
        if (body.answer == null) {
          zone.delete(key(body.name, body.type));
          return send(res, 200, { ok: true });
        }
        const answer = body.answer.map((record) => ({ name: `${bare(record.name)}.`, type: TYPES[String(record.type).toUpperCase()] ?? 0, TTL: 60, data: String(record.data) }));
        zone.set(key(body.name, body.type), answer);
        return send(res, 200, { ok: true });
      });
      return;
    }
    send(res, 404, { error: "no such page" });
  })
  .listen(port, "127.0.0.1", () => console.log(`stand-in DNS over HTTPS on http://127.0.0.1:${port}/resolve`));
