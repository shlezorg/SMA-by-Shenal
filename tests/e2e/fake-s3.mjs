// A tiny in-memory stand-in for Cloudflare R2 (S3 path-style) used only by
// the end-to-end tests. It does not check signatures, so it proves the app's
// upload flow and permission checks, not the real R2 credentials.
import http from "node:http";

const port = Number(process.env.FAKE_S3_PORT ?? 3299);
const objects = new Map();
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, PUT",
  "Access-Control-Allow-Headers": "content-type",
};

http
  .createServer((req, res) => {
    const key = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (req.method === "OPTIONS") return res.writeHead(204, cors).end();
    if (req.method === "PUT") {
      const chunks = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        objects.set(key, { body: Buffer.concat(chunks), type: req.headers["content-type"] ?? "application/octet-stream" });
        res.writeHead(200, { ...cors, ETag: '"e2e"' }).end();
      });
      return;
    }
    const obj = objects.get(key);
    if (req.method === "DELETE") {
      objects.delete(key);
      return res.writeHead(204, cors).end();
    }
    if (!obj) return res.writeHead(404, { ...cors, "Content-Type": "application/xml" }).end(req.method === "HEAD" ? undefined : "<Error><Code>NoSuchKey</Code></Error>");
    const url = new URL(req.url, "http://x");
    const headers = {
      ...cors,
      "Content-Type": obj.type,
      "Content-Length": String(obj.body.length),
      ...(url.searchParams.get("response-content-disposition") && { "Content-Disposition": url.searchParams.get("response-content-disposition") }),
    };
    res.writeHead(200, headers).end(req.method === "HEAD" ? undefined : obj.body);
  })
  .listen(port, () => console.log(`fake S3 on ${port}`));
