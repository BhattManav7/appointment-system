// Browser-only "demo mode" used when the app is hosted on GitHub Pages (static files, no Node server).
// It mimics server.js + store.js: data lives in localStorage and the doctor/display tabs
// stay in sync through a BroadcastChannel. The real app (npm start) does not use this file.
const KEY = "appointment-demo";
const channel = new BroadcastChannel("appointment-demo");
const listeners = new Set();

export const isDemo = () =>
  location.hostname.endsWith("github.io") || new URLSearchParams(location.search).has("demo");

const load = () => JSON.parse(localStorage.getItem(KEY) || "[]");
const save = (rows) => localStorage.setItem(KEY, JSON.stringify(rows));

const current = () =>
  load()
    .filter((a) => a.status !== "Waiting" && a.calledAt)
    .sort((a, b) => b.calledAt.localeCompare(a.calledAt))[0] ?? null;

const snapshot = (calledId = null) => ({ current: current(), appointments: load(), calledId });

function broadcast(calledId = null) {
  const state = snapshot(calledId);
  channel.postMessage(state); // other tabs
  listeners.forEach((fn) => fn(state)); // this tab
}

const reply = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function handle(url, method, body) {
  // path looks like /api/appointments[/:id[/:action]]
  const parts = new URL(url, location.href).pathname.split("/").filter(Boolean);
  const [, , id, action] = parts.slice(parts.indexOf("api"));
  const rows = load();

  if (!id && method === "POST") {
    const { name, mobile } = body;
    if (!name?.trim()) return reply(400, { error: "Name is required" });
    if (!/^\d{10}$/.test(String(mobile ?? ""))) return reply(400, { error: "Mobile must be 10 digits" });
    const newId = rows.reduce((m, a) => Math.max(m, a.id), 0) + 1;
    const row = {
      id: newId, appointmentNo: "A-" + String(newId).padStart(3, "0"), name: name.trim(), mobile: String(mobile),
      status: "Waiting", createdAt: new Date().toISOString(), calledAt: null,
    };
    save([...rows, row]);
    broadcast();
    return reply(201, row);
  }

  const row = rows.find((a) => a.id === Number(id));
  if (!row) return reply(404, { error: "Not found" });

  if (method === "DELETE") {
    save(rows.filter((a) => a !== row));
    broadcast();
    return reply(200, { ok: true });
  }

  let status = null;
  if (action === "call") status = "Called";
  if (action === "status") {
    status = body.status;
    if (!["Waiting", "Called", "Completed"].includes(status)) return reply(400, { error: "Invalid status" });
  }
  if (!status) return reply(404, { error: "Not found" });

  row.status = status;
  if (status === "Called") row.calledAt = new Date().toISOString();
  save(rows);
  broadcast(status === "Called" ? row.id : null);
  return reply(200, row);
}

// route /api/appointments/... calls to the local handler instead of the network
export function installDemoFetch() {
  const realFetch = window.fetch.bind(window);
  window.fetch = async (url, options = {}) => {
    if (!String(url).includes("/api/appointments")) return realFetch(url, options);
    return handle(String(url), (options.method ?? "GET").toUpperCase(), options.body ? JSON.parse(options.body) : {});
  };
}

export function demoConnect({ onState, onStatus }) {
  const bar = document.createElement("div");
  bar.textContent = "Demo mode — data is stored in this browser only. Open the Display page in another tab to see live updates.";
  bar.style.cssText = "background:#fef3c7;color:#7a4b00;text-align:center;font:13px system-ui;padding:6px 10px";
  document.body.prepend(bar);

  listeners.add(onState);
  channel.onmessage = (e) => onState(e.data);
  onStatus("Live");
  onState(snapshot());
}
