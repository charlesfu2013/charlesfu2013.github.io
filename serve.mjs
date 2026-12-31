/*
 * Zero-dependency local preview server with correct MIME types for ES modules.
 * Usage: node serve.mjs [port]
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.argv[2] || process.env.PORT || 8765);
const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".mp3": "audio/mpeg",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
};

function send(res, status, body, headers) {
  res.writeHead(status, headers);
  res.end(body);
}

const server = http.createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  } catch {
    send(res, 400, "Bad request", { "Content-Type": "text/plain; charset=utf-8" });
    return;
  }
  const relative = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  const filePath = path.resolve(root, relative);
  if (!filePath.startsWith(root + path.sep) && filePath !== root) {
    send(res, 403, "Forbidden", { "Content-Type": "text/plain; charset=utf-8" });
    return;
  }
  fs.stat(filePath, (error, stats) => {
    if (error || !stats.isFile()) {
      fs.readFile(path.join(root, "404.html"), (notFoundError, notFoundBody) => {
        if (notFoundError) {
          send(res, 404, "Not found", { "Content-Type": "text/plain; charset=utf-8" });
        } else {
          send(res, 404, notFoundBody, { "Content-Type": mime[".html"] });
        }
      });
      return;
    }
    const type = mime[path.extname(filePath).toLowerCase()] || "application/octet-stream";
    send(res, 200, fs.readFileSync(filePath), {
      "Content-Type": type,
      "Cache-Control": "no-store",
    });
  });
});

server.listen(port, "127.0.0.1", () => {
  console.log(`2027 preview: http://127.0.0.1:${port}/`);
});
