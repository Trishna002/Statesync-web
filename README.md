# StateSync Web: websites that resume themselves
SNH'26, Web Development track, problem statement SNH-WD-01.

Most apps restore *saved data*. StateSync rebuilds the user's *working state*: the step they were on, what was selected, the note they hadn't saved, a half-finished publish, and what changed while they were away. It works across devices, survives crashes, and keeps working offline.

## Run it (no install, no dependencies, Node 18+)
```
node server.js        # http://localhost:3000, also prints a Network URL for your tablet/phone
node --test           # engine + server tests
```
Open the site (landing page), click **Open the app**, then **Create workspace**. On a second browser or device open the same site, enter the **Editor** or **Viewer** code shown in the invite card.
For judges: deploy the folder to any Node host (Render, Railway, Fly) for an HTTPS link. HTTPS also enables the service worker, so the app shell loads offline.

## Requirement map
| Required output | Where it lives |
|---|---|
| State capture | Every UI action becomes a field edit: workflow step, open view, selected widgets, accent, growth slider, unsaved note, publish progress (`public/engine.js` `E.DEF`) |
| State synchronization | REST push + Server-Sent Events fan-out (`server.js`); each device holds a full replica |
| Conflict resolution | Hybrid logical clock, last-writer-wins per field, conflict reported with both values and a one-click "use the other" (`E.merge`). Widgets are one field each, so two people adding different widgets never conflict |
| Cross-device recovery | New device joins by code and rebuilds the exact step, selections and note; banner states it in words |
| Offline/online transition | Edits apply locally, queue in `localStorage`, flush on reconnect; "Simulate no connection" switch for demos; service worker caches the shell |
| Unfinished workflows | Publish is a 3-step workflow stored as state; resume continues at the step it stopped on |
| Permissions (listed state) | Owner / editor / viewer, enforced **on the server**. Viewers can't write; only the owner can run "Go live" |
| Return after several days | Server remembers when each device was last connected and tells it what others changed meanwhile |
| Crash recovery | Close or kill the tab: pending edits and session are restored from local storage and re-synced |

## Architecture
```
Browser (replica + pending queue + localStorage)  <-- SSE: live changes, presence
        |  POST /api/push {changes:[{k,x,hlc,base}]}
        v
Node server: merge(fields, role) -> conflicts/denied -> JSON file -> broadcast
```
- Field = `{x: value, hlc: hybrid clock, by: device}`. `base` is the clock the device last saw for that field, so the server can tell a true concurrent edit from a normal update.
- Conflict policy is per field LWW with an explicit report, so nothing is silently lost.
- No framework or database on purpose: the demo starts with one command and the sync logic is short enough to explain line by line.

## 3-minute demo script
1. Laptop: create workspace, rename the dashboard, pick widgets, go to **Style**, type a scratch note.
2. Tablet (second browser/phone): join with the Editor code. It lands on Style with the note in place and says what you were doing.
3. Switch both to **Simulate no connection**, rename the dashboard differently on each, reconnect: conflict card appears, flip it.
4. Close the laptop tab with edits queued, reopen: edits recovered and synced.
5. On the tablet open Publish: "Go live" is locked to the owner (server-enforced). Show the viewer code: read-only.

## Third-party tools and AI disclosure (edit before submitting)
Node.js standard library only. Google Fonts (Bricolage Grotesque, Figtree) for typography. Built with AI assistance (Claude) for code generation; I reviewed, tested and can explain every part.

## Known limits and next steps
Clocks come from devices (a skewed clock can win ties; production would validate server-side). Text fields merge whole-value, not character by character, so a CRDT such as Yjs is the next step for the note. Data lives in one JSON file; swap for Postgres to scale.
