// Minimal static file server for dist/. Usage: npm run serve [-- --port=8080]

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { DIST_DIR } from "./lib/config.mjs";

const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png" };

export function startServer(port = 8080) {
  const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    let file = path.normalize(path.join(DIST_DIR, urlPath));
    if (!file.startsWith(DIST_DIR)) {
      res.writeHead(403).end();
      return;
    }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
    if (!fs.existsSync(file)) {
      res.writeHead(404, { "content-type": "text/plain" }).end("Not found");
      return;
    }
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve(server)));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (!fs.existsSync(DIST_DIR)) {
    console.error("dist/ not found. Run `npm run build` first.");
    process.exit(1);
  }
  const port = Number(process.argv.find((a) => a.startsWith("--port="))?.split("=")[1] ?? 8080);
  await startServer(port);
  console.log(`Dashboard: http://localhost:${port}/en/  ·  http://localhost:${port}/fr/`);
}
