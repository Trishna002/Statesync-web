# StateSync Web

**Websites that resume themselves.** Switch device, lose signal or crash a tab, and StateSync puts you back exactly where you were, unsaved work included.

- **Live demo:** https://statesync-web-toqo.onrender.com
- **Source code:** https://github.com/Trishna002/Statesync-web
- **Built for:** SpectoV National Hackathon 2026 (SNH'26), Web Development track, problem statement WD-01 (StateSync Web)
- **Author:** Trishna Verma (individual participant)

> The demo runs on a free Render plan. If nobody has opened it for a while it goes to sleep, so the first load can take up to a minute.

## The problem

Most websites restore only what a user *saved*. If you move from a laptop to a tablet, lose your connection, or a tab crashes, everything in progress disappears: the step you were on, a note you had half typed, what you had selected, a publish that stopped halfway. People repeat work and lose time.

## What StateSync does

StateSync treats the whole working state as data and keeps it in sync across devices.

| What it covers | How |
|---|---|
| **State capture** | Every action becomes a small change: workflow step, open tab, selected widgets, accent colour, growth slider, unsaved note and publish progress |
| **Synchronization** | Each device keeps its own copy and pushes changes to the server, which sends them to every other device live |
| **Conflict resolution** | If two devices edit the same field, the newer edit wins and a card shows both versions with a one-click "use the other". Widgets are stored one field each, so adding different widgets on two devices never clashes |
| **Cross-device recovery** | A new device joins with a code and opens on the exact step, with the same selections and unsaved note. A banner explains what you were doing |
| **Offline and online** | Edits apply instantly on the device, queue in the browser while offline, and sync when the connection returns |
| **Crash recovery** | Close or crash a tab with unsynced edits and they are restored from local storage and synced on reopen |
| **Unfinished workflows** | Publishing is a three-step flow. It resumes at the step it stopped on |
| **Permissions** | Owner, editor and viewer roles, checked on the server. Viewers are read-only and only the owner can run "Go live" |
| **Returning after days** | The server remembers when each device was last connected and tells it what changed while it was away |

Also included: a landing page, a light and dark theme toggle, a device list showing who is online, an activity feed, and a service worker so the app can load offline on HTTPS.

## Try it in two minutes

1. Open the live demo, click **Open the app**, then **Create workspace** in one browser (this is "Laptop A").
2. Open the same link in a second browser or a private window. Join with the **Editor** code shown in the invite card (this is "Tablet B").
3. In the first window rename the dashboard, pick widgets, go to **Style** and type a scratch note. Watch the second window follow, or join it after the edits and see it land on the same step.
4. Turn on **Simulate no connection** in both windows, rename the dashboard differently in each, then turn it off. A conflict card appears.
5. On the second window open **Publish**. "Go live" is locked because only the owner can run it.

Tip: use two different browsers, or a normal and a private window. Two tabs in the same browser share one session and behave like one device.

## How it works

```
Browser: local copy + queue of unsent edits (localStorage)
   |   POST /api/push   -> send changed fields
   |   GET  /api/events <- live updates (Server-Sent Events)
   v
Node.js server: check role -> merge fields -> save to JSON file -> broadcast
```

- Every field is stored as `{ value, clock, device }`. The clock is a hybrid logical clock, so ordering works even when device clocks differ slightly.
- Each edit also carries the clock the device last saw for that field. That lets the server tell a real concurrent edit (a conflict) from an ordinary update.
- Merging is last-writer-wins per field, and conflicts are always reported, never dropped silently.
- Permissions are enforced in `public/engine.js` on the server side, not only in the interface.

## Tech stack

| Part | Technology |
|---|---|
| Frontend | HTML, CSS and JavaScript, no framework |
| Backend | Node.js using only built-in modules (`http`, `fs`, `crypto`) |
| Real-time | Server-Sent Events |
| Storage | JSON file on the server, plus `localStorage` and a service worker in the browser |
| Tests | Node's built-in test runner |
| Third party | Google Fonts (Bricolage Grotesque, Figtree). No external APIs or datasets |

There are no npm dependencies, so there is nothing to install.

## Project structure

```
server.js            HTTP server, REST endpoints, live events, JSON storage
test.js              Automated tests for permissions, conflicts and the "while you were away" report
package.json        Start and test scripts
public/
  index.html         Landing page
  app.html           The app (dashboard builder, devices, activity)
  engine.js          Shared logic: clock, field list, merge and permission rules
  sw.js              Service worker (offline app shell)
  theme.js           Light and dark theme toggle
```

## Run it locally

Needs Node.js 18 or newer.

```
node server.js
```

Open http://localhost:3000. The terminal also prints a Network address you can open on a phone or tablet on the same wifi.

Run the tests:

```
node --test
```

Settings (optional environment variables): `PORT` (default 3000) and `DATA_FILE` (where data is saved, default `data.json`).

## API

| Endpoint | Purpose |
|---|---|
| `POST /api/space` | Create a workspace and become its owner |
| `POST /api/join` | Join a workspace with an editor or viewer code |
| `GET /api/state` | Current fields, devices, recent activity and what changed while this device was away |
| `POST /api/push` | Send changed fields. Returns applied changes, conflicts and anything denied |
| `GET /api/events` | Live stream of changes and device presence |
| `GET /api/health` | Simple health check |

## Known limitations and next steps

- Text fields are merged as whole values, not character by character. A CRDT library such as Yjs is the next step for the note.
- Device clocks decide ties. A production version would validate timestamps on the server.
- Data lives in one JSON file. On a free host it resets when the service restarts or redeploys. A database such as PostgreSQL is the next step for real use.
- Joining is by code and has no user accounts or login.

## Third-party tools and AI disclosure

The app uses only the Node.js standard library and Google Fonts. I used an AI assistant (Claude by Anthropic) while building it, mainly for writing and formatting code. I reviewed and tested the result and can explain how each part works.
