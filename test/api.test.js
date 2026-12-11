import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { WebSocket } from "ws";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "appt-")), "appointments.json");
const { server } = await import("../server.js");

await new Promise((r) => server.listen(0, r));
const base = `http://localhost:${server.address().port}`;
const call = (url, method = "GET", body) =>
  fetch(base + url, { method, headers: { "Content-Type": "application/json" }, body: body && JSON.stringify(body) })
    .then(async (r) => ({ status: r.status, body: await r.json() }));

test("register, call, complete, delete", async () => {
  const a = await call("/api/appointments", "POST", { name: "Asha", mobile: "9876543210" });
  assert.equal(a.status, 201);
  assert.equal(a.body.appointmentNo, "A-001");
  assert.equal(a.body.status, "Waiting");

  const b = await call("/api/appointments", "POST", { name: "Ravi", mobile: "9123456780" });
  assert.equal(b.body.appointmentNo, "A-002");

  assert.equal((await call("/api/appointments", "POST", { name: "", mobile: "1" })).status, 400);
  assert.equal((await call("/api/appointments")).body.length, 2);
  assert.equal((await call("/api/current")).body, null);

  // a display connected before the call receives the push with calledId
  const ws = new WebSocket(base.replace("http", "ws") + "/ws");
  const messages = [];
  ws.on("message", (m) => messages.push(JSON.parse(m)));
  await new Promise((r) => ws.on("open", r));
  await new Promise((r) => setTimeout(r, 50));

  const called = await call(`/api/appointments/${b.body.id}/call`, "POST");
  assert.equal(called.body.status, "Called");
  await new Promise((r) => setTimeout(r, 100));
  const push = messages.at(-1).payload;
  assert.equal(push.calledId, b.body.id);
  assert.equal(push.current.appointmentNo, "A-002");

  assert.equal((await call(`/api/appointments/${b.body.id}/status`, "PUT", { status: "Bogus" })).status, 400);
  const done = await call(`/api/appointments/${b.body.id}/status`, "PUT", { status: "Completed" });
  assert.equal(done.body.status, "Completed");
  assert.equal((await call("/api/current")).body.status, "Completed");

  assert.equal((await call(`/api/appointments/${a.body.id}`, "DELETE")).status, 200);
  assert.equal((await call(`/api/appointments/${a.body.id}`)).status, 404);

  ws.close();
  server.close();
});
