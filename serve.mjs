// Shows the app on this computer only. Any web server that sends plain files works as well.
import { createServer } from "node:http"; import { readFile } from "node:fs/promises"; import { extname, join, normalize } from "node:path";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json" }, port = Number(process.env.PORT ?? 8240), root = join(import.meta.dirname, "web");
createServer(async (q, r) => {
  try {
    const path = normalize(decodeURIComponent(new URL(q.url, "http://x").pathname)), file = join(root, path.endsWith("\\") || path.endsWith("/") ? "index.html" : path);
    if (!file.startsWith(root)) throw new Error();
    const data = await readFile(file); r.writeHead(200, { "Content-Type": `${TYPES[extname(file)] ?? "application/octet-stream"}; charset=utf-8`, "Cache-Control": "no-cache" }); r.end(data);
  } catch { r.writeHead(404); r.end("Not found"); }
}).listen(port, "127.0.0.1", () => console.log(`Open http://127.0.0.1:${port}`));
