// HTTP (REST + static files) and WebSocket server.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";
import { createStore, STATUSES } from "./store.js";

const root = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(root, "public");
const store = createStore(process.env.DATA_FILE ?? path.join(root, "data", "appointments.json"));

const MIME = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml" };

const send = (res, code, body) => {
  res.writeHead(code, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
};

const readJson = (req) =>
  new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      try { resolve(raw ? JSON.parse(raw) : {}); } catch { reject(new Error("Invalid JSON")); }
    });
  });

// ---- REST API -----------------------------------------------------------
async function api(req, res, url) {
  const parts = url.pathname.split("/").filter(Boolean); // ["api","appointments",":id",":action"]
  if (parts[1] === "current" && req.method === "GET") return send(res, 200, store.current());
  if (parts[1] !== "appointments") return send(res, 404, { error: "Not found" });

  const [, , id, action] = parts;

  if (!id && req.method === "GET") return send(res, 200, store.list());

  if (!id && req.method === "POST") {
    const { name, mobile } = await readJson(req);
    if (!name?.trim()) return send(res, 400, { error: "Name is required" });
    if (!/^\d{10}$/.test(String(mobile ?? ""))) return send(res, 400, { error: "Mobile must be 10 digits" });
    const row = store.create({ name: name.trim(), mobile: String(mobile) });
    broadcast();
    return send(res, 201, row);
  }

  if (id && !action && req.method === "GET") {
    const row = store.get(id);
    return row ? send(res, 200, row) : send(res, 404, { error: "Not found" });
  }

  if (id && !action && req.method === "DELETE") {
    if (!store.remove(id)) return send(res, 404, { error: "Not found" });
    broadcast();
    return send(res, 200, { ok: true });
  }

  // POST /api/appointments/:id/call  — shortcut for status = Called
  if (id && action === "call" && req.method === "POST") return setStatus(res, id, "Called");

  // PUT /api/appointments/:id/status  { status }
  if (id && action === "status" && req.method === "PUT") {
    const { status } = await readJson(req);
    if (!STATUSES.includes(status)) return send(res, 400, { error: "Status must be one of " + STATUSES.join(", ") });
    return setStatus(res, id, status);
  }

  send(res, 404, { error: "Not found" });
}

function setStatus(res, id, status) {
  const row = store.setStatus(id, status);
  if (!row) return send(res, 404, { error: "Not found" });
  // "called" tells displays a NEW call happened (so they play the sound)
  broadcast(status === "Called" ? row.id : null);
  send(res, 200, row);
}

// ---- Static files -------------------------------------------------------
function serveStatic(res, pathname) {
  const rel = pathname === "/" ? "/index.html" : pathname;
  const file = path.join(publicDir, path.normalize(rel));
  if (!file.startsWith(publicDir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404);
    return res.end("Not found");
  }
  res.writeHead(200, { "Content-Type": MIME[path.extname(file)] ?? "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
}

export const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  try {
    if (url.pathname.startsWith("/api/")) return await api(req, res, url);
    serveStatic(res, url.pathname);
  } catch (err) {
    send(res, 400, { error: err.message });
  }
});

// ---- WebSocket: pushes state to every doctor/display screen ---------------
const wss = new WebSocketServer({ server, path: "/ws" });

const snapshot = (calledId = null) =>
  JSON.stringify({ type: "state", payload: { current: store.current(), appointments: store.list(), calledId } });

function broadcast(calledId = null) {
  const msg = snapshot(calledId);
  for (const client of wss.clients) if (client.readyState === 1) client.send(msg);
}

// a freshly connected screen (or a refreshed page) immediately gets the current state
wss.on("connection", (socket) => socket.send(snapshot()));

const PORT = Number(process.env.PORT ?? 3000);
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  server.listen(PORT, () => {
    console.log(`Doctor:  http://localhost:${PORT}/doctor.html`);
    console.log(`Display: http://localhost:${PORT}/display.html`);
  });
}
