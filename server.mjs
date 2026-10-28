import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = fileURLToPath(new URL(".", import.meta.url));
const publicRoot = resolve(projectRoot, "public");
const srcRoot = resolve(projectRoot, "src");
const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || "127.0.0.1";

const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml"
};

function within(path, base) {
  return path === base || path.startsWith(base + sep);
}

const server = createServer(async (req, res) => {
  const send = (status, body, type = "text/plain; charset=utf-8") => {
    res.writeHead(status, {
      "Content-Type": type,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer"
    });
    res.end(req.method === "HEAD" ? undefined : body);
  };

  if (req.method !== "GET" && req.method !== "HEAD") {
    return send(405, "Method not allowed");
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  } catch {
    return send(400, "Invalid request");
  }

  if (pathname === "/health") {
    return send(200, JSON.stringify({ status: "ok", mode: "paper", liveTrading: false }), mime[".json"]);
  }

  const isSource = pathname.startsWith("/src/");
  const base = isSource ? srcRoot : publicRoot;
  const relative = isSource ? pathname.slice(5) : pathname === "/" ? "index.html" : pathname.slice(1);
  const target = resolve(base, relative);

  if (!within(target, base) || relative.startsWith(".")) {
    return send(403, "Forbidden");
  }

  const extension = target.slice(target.lastIndexOf("."));
  if (!Object.hasOwn(mime, extension)) {
    return send(404, "Not found");
  }

  try {
    const data = await readFile(target);
    return send(200, data, mime[extension]);
  } catch {
    return send(404, "Not found");
  }
});

server.listen(port, host, () => {
  console.log("AXIOM paper terminal: http://" + host + ":" + port);
  console.log("Simulation only. No exchange connectivity or real-money execution.");
});
