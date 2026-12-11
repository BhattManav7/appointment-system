// JSON-file CRUD for appointments (data/appointments.json).
import fs from "node:fs";
import path from "node:path";

export const STATUSES = ["Waiting", "Called", "Completed"];

export function createStore(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (!fs.existsSync(file)) fs.writeFileSync(file, "[]");

  const load = () => JSON.parse(fs.readFileSync(file, "utf8") || "[]");
  // write to a temp file then rename, so a crash never leaves half-written JSON
  const save = (rows) => {
    fs.writeFileSync(file + ".tmp", JSON.stringify(rows, null, 2));
    fs.renameSync(file + ".tmp", file);
  };

  return {
    list: load,

    get: (id) => load().find((a) => a.id === Number(id)),

    create({ name, mobile }) {
      const rows = load();
      const id = rows.reduce((max, a) => Math.max(max, a.id), 0) + 1;
      const row = {
        id,
        appointmentNo: "A-" + String(id).padStart(3, "0"),
        name,
        mobile,
        status: "Waiting",
        createdAt: new Date().toISOString(),
        calledAt: null,
      };
      rows.push(row);
      save(rows);
      return row;
    },

    setStatus(id, status) {
      const rows = load();
      const row = rows.find((a) => a.id === Number(id));
      if (!row) return undefined;
      row.status = status;
      if (status === "Called") row.calledAt = new Date().toISOString();
      save(rows);
      return row;
    },

    remove(id) {
      const rows = load();
      const next = rows.filter((a) => a.id !== Number(id));
      if (next.length === rows.length) return false;
      save(next);
      return true;
    },

    // the "current" appointment is the most recently called one (Called, or Completed
    // afterwards so the display shows its latest status). Derived from the file, so it
    // survives server restarts and browser refreshes.
    current() {
      return load()
        .filter((a) => a.status !== "Waiting" && a.calledAt)
        .sort((a, b) => b.calledAt.localeCompare(a.calledAt))[0] ?? null;
    },
  };
}
