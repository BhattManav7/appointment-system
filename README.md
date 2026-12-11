# Appointment Registration & Notification System

A small two-screen app: a **Registration / Doctor** interface and a **Display** interface that updates live when the doctor calls an appointment.

## Live demo

https://bhattmanav7.github.io/appointment-system/

- Doctor: https://bhattmanav7.github.io/appointment-system/doctor.html
- Display: https://bhattmanav7.github.io/appointment-system/display.html

GitHub Pages only serves static files, so the hosted version runs in **demo mode** (`public/demo.js`): data is kept in the browser's `localStorage` and the two pages sync through a `BroadcastChannel`. Open the Display page in a second tab of the same browser and call an appointment from the Doctor tab. The full Node.js + WebSocket + JSON-file version runs locally with `npm start` (below).

## Install & run

Requires Node.js 20+.

```bash
npm install
npm start
```

- Doctor / registration: http://localhost:3000/doctor.html
- Display screen: http://localhost:3000/display.html (open on any number of screens)

Tests: `npm test`

On the display page click **Enable sound** once (browsers block audio until a click), then every new call plays a chime.

## Features

| Requirement | Where |
| --- | --- |
| Register patient (name + mobile, validated) | `public/doctor.html`, `POST /api/appointments` |
| Appointment number (`A-001`, `A-002`, ...) | `store.js` `create()` |
| Saved in a JSON file | `data/appointments.json` |
| List appointments | table in `doctor.html` |
| Call via button | **Call** button → `POST /api/appointments/:id/call` |
| Status Waiting / Called / Completed | dropdown → `PUT /api/appointments/:id/status` |
| Display shows current patient, number, latest status | `public/display.html` |
| Live update | WebSocket `/ws` |
| Notification sound (bonus) | Web Audio chime on a new call |
| Refresh recovery (bonus) | current appointment is derived from the JSON file and sent on connect |
| Multiple displays (bonus) | every connected socket receives each broadcast |

## Architecture

```
 doctor.html ──REST──▶ server.js ──▶ store.js ──▶ data/appointments.json
      ▲                    │
      └──── WebSocket ─────┴────▶ display.html (any number)
```

- `store.js` – JSON-file CRUD (list / get / create / setStatus / remove / current). Writes go to a temp file then rename, so the JSON is never half-written.
- `server.js` – plain Node `http` server: REST API, static files, and a WebSocket server. Every change calls `broadcast()`, which pushes `{type:"state", payload:{current, appointments, calledId}}` to all screens. `calledId` is set only on a fresh call, so the display plays the sound for new calls and not on refresh/reconnect.
- `public/ws-client.js` – connects the browser to the socket with KeshavSoft's `bindWs` (a declarative `bindings` list mapping socket events/message types to named actions). Reconnects automatically.
- `public/doctor.html`, `public/display.html` – the two interfaces (HTML/CSS/vanilla JS).

## KeshavSoft libraries used

- **[ws-primitive-bindings](https://github.com/keshavsoft/ws-primitive-bindings)** (v1.0.0) – declarative WebSocket event/message-type bindings (`bindWs`). A copy of its published bundle (`https://keshavsoft.github.io/ws-primitive-bindings/dist/v1/min.js`) is vendored in `public/vendor/` so the app works offline.

The KeshavSoft repos `json-to-dom-table`, `json-to-dom-form`, `json-api-builder` and `appointment-notifier*` were reviewed. The `appointment-notifier*` repos are ready-made appointment applications, which the assessment rules forbid, so none of their code is used.

## Additional dependencies

- **[ws](https://www.npmjs.com/package/ws)** – Node.js has no built-in WebSocket *server*; `ws` is the standard minimal implementation, and it is what KeshavSoft's WebSocket client bindings talk to.

## Screenshots

**Registration / Doctor interface** (`/doctor.html`)

![Doctor interface](docs/doctor.png)

**Display interface** (`/display.html`) – showing A-002 just called, with the queue on the right

![Display interface](docs/display.png)
