# Quest Driven Development

<!-- ALL-CONTRIBUTORS-BADGE:START - Do not remove or modify this section -->

[![All Contributors](https://img.shields.io/badge/all_contributors-4-orange.svg?style=flat-square)](#contributors-)

<!-- ALL-CONTRIBUTORS-BADGE:END -->

## Questline

Questline is a local editor for branching stories. Sketch what happened in a scene, write the actions that can happen next and play through the result. [Quest Driven Development](https://blog.rendall.dev/posts/2021/3/15/quest-driven-development/) focuses on the events that change the story. An action can be a player choice, a storm breaking or a trap springing.

![The example quest with a scene selected on the map and its actions open for editing](review/editing.png)

### Run locally

Use Node 24 and npm. From the repository root, run

```sh
npm ci --no-audit
npm run dev
```

Open [the editor on the default development port](http://localhost:5173/quest-driven-development/tools/index.html). Use the host and port Vite prints if they differ. For a production build with offline support, run

```sh
npm run build
npm run preview
```

Open [the production preview](http://localhost:4173/quest-driven-development/tools/index.html). Use the same address each time. Browser storage belongs to an origin, including its port. The development server skips service worker registration.

### Two-minute walkthrough

1. **0:00** The first visit opens a copy of *The Quest for That Thing*. On later visits choose **Projects → Open example**. On a phone use **Scenes** to reach Projects. Click **Checks** to see how much of the story is reachable.
2. **0:20** Search for `searched`, select it and read **Incoming**. Rename it to `looked`. The **continue search** action still leads back to this scene. Try Undo and Redo.
3. **0:45** Click **Playtest**. Search, continue searching twice, find the thing, lose it, search again, find it, keep it and end. **Step back** to try selling it. **Restart**, read about the thing and give up.
4. **1:20** Choose **Edit scene**. Add an action called “Change your mind”. Open **Checks** and follow the missing destination back to that action. Choose `looked`. Use the triangle in **Scene editor** to try the new route immediately.
5. **1:50** Move a scene, then choose **Export → Full backup**. Import the file to open a separate project. Use **Projects** to switch back.

### Write and navigate

- Click the title to edit quest details. **Projects** creates a blank quest with one starting scene, duplicates projects and restores items from Trash. The book logo also opens Projects.
- Click a scene on the map or in the list. Press `/` to search names and summaries. On desktop use the expand icon beside the word count for more writing space. On phones switch among **Scenes**, **Map** and **Edit**.
- A flag marks the start. Use the scene’s three dots to change the start or review deletion consequences. A scene with no actions is an ending. A broken action remains visible and disabled in play.
- Add an action, then search for a destination or create one there. The arrow beside a destination jumps to it. Use the action’s three dots to reorder or remove it. Select **Connect** and two map scenes to add the same link visually. Pick the same scene twice for a loop.
- Double-click empty map space or use **+ Scene**. Drag a scene, or tab to it and press the arrow keys. Hold Shift for larger steps. Drag the background to pan, use the wheel or zoom buttons and click Fit to recenter. The tag icon shows every action label. **Auto layout** rearranges the story. The camera exports the whole map.
- Ctrl or ⌘ Z undoes an edit. Add Shift to redo. Up to 80 edits are available in the active session. Leaving the project or reloading clears undo and play history. Testing a path never adds an authoring edit.
- **Checks** lists errors for missing or ambiguous destinations, blank action labels and blank or repeated scene names. Warnings cover unreachable scenes and reachable scenes with no path to an ending. A loop with an exit is valid. You can save and play unfinished work.

### Offline use and recovery

Wait for **Offline ready** in the production editor before disconnecting. The worker checks that the page, scripts, stylesheet and bundled fonts are cached. Reopen the same URL with the same browser profile. **Saved locally** means the browser accepted the current library write. It does not guarantee permanent storage. Private browsing, clearing site data or storage eviction can remove work.

When you open the editor online, it requests fresh HTML so changes from the host appear on the next visit. If you're offline, the request fails or it takes longer than four seconds, the editor uses its saved page. After a service worker update, close all editor tabs and reopen the editor to activate it. There's no need to clear site data.

Export **Full backup** for each quest you care about. If a save fails, download the unsaved backup before closing the page. Free space or re-enable storage and retry. If another tab changed the library, keep the backup, reload and import it as a new project. A damaged library is left untouched. Restore a backup in a fresh profile to avoid overwriting it. Open **Projects → Trash** to restore a deleted project. Erasing from Trash is permanent.

### Files and integrations

| Export | Contents |
| --- | --- |
| Full backup | UTF-8 JSON marked `questline/1` with the story, stable scene and action IDs, explicit start, unresolved links, positions, selection and viewport. Import assigns a fresh project ID. |
| Legacy JSON | The original `{title, description, states}` format. Each scene has `id`, `name`, `summary`, `description` and optional ordered `transitions`. Each pair is `[label, destinationName]`. Import takes the first scene as the start. Export moves the start first and preserves the other scenes’ relative order. No map data is included. |
| XState v5 | A JSON machine configuration. Resolve structural errors first. Use the full backup to restore the editor. |
| Map image | A PNG including offscreen scenes, arrows and labels. Long captions are shortened. |

Legacy names resolve by exact text to unique, nonblank names. Ambiguous and missing references retain the original string and need an explicit choice. Inside the editor links use IDs. Legacy files cannot faithfully distinguish two scenes with the same name. The complete backup preserves the distinction. Import validates field types, IDs and action pairs before changing the library. Text is plain data.

**Run a machine** using the included standalone consumer and the [sample export](review/sample.xstate.json). Numbers are one-based choices in the current scene.

```sh
node scripts/quest.mjs review/sample.xstate.json 1 2
node scripts/quest.mjs review/sample.xstate.json 2 1 1 2 1 1 2 3 2
```

Pass the parsed file to XState v5 `createMachine(config)`, then start an actor. Read `config.states[actor.getSnapshot().value].meta.actions`. Each ordered entry contains the action ID, display label, event type and destination key. Send `actor.send({ type: action.event })`. Keys `s0`, `s1` and so on follow scene order. `CHOOSE_s0_1` denotes the second action in the first scene. Ordinals are zero-based in the file and may change after reordering. Equal labels get different events. Scene IDs and text live in state metadata. The explicit start becomes `initial`. Endings use `type: "final"`.

### Verification and hosting

```sh
npm run check
npm test
npm run build
npm run test:browser
```

Browser tests use Playwright with its installed Chromium or the system `/usr/bin/chromium`. Set `CHROMIUM` to an alternative Chromium executable. If needed, use `npx playwright install chromium`. Tests start temporary loopback servers, produce files in `test-results/` and include an offline restart. [CI](.github/workflows/check.yml) runs the same commands with the hosted runner’s Chrome. See the [review notes](review/README.md) for evidence and design decisions.

The build emits `dist/tools/index.html`, `sw.js`, license notices and hashed `assets/`. Mount `dist/` under `/quest-driven-development/` on HTTPS or localhost. Preserve filenames, serve JavaScript with a JavaScript MIME type and allow the worker to update. The service worker only handles the editor and its listed assets. It reuses cached assets and refreshes the offline page only when the HTML references the same scripts and styles. Opening HTML as a local file will not work.

The original editor in `docs/` and its source under `src/docs/` remain reference material from `15400a0`. The new build uses `src/editor/`, imports the original JSON as data and leaves the published site untouched. The old webpack configuration and XState v4 sketch are historical. The working v5 consumer is `scripts/quest.mjs`.

## Contributors

This repo follows the [all contributors](https://github.com/all-contributors/all-contributors) specification.

<!-- ALL-CONTRIBUTORS-LIST:START - Do not remove or modify this section -->
<!-- prettier-ignore-start -->
<!-- markdownlint-disable -->
<table>
  <tr>
    <td align="center"><a href="https://github.com/dssjoblom"><img src="https://avatars.githubusercontent.com/u/12595797?v=4?s=100" width="100px;" alt=""/><br /><sub><b>dssjoblom</b></sub></a><br /><a href="#ideas-dssjoblom" title="Ideas, Planning, & Feedback">🤔</a></td>
    <td align="center"><a href="https://github.com/toinbis"><img src="https://avatars.githubusercontent.com/u/68685?v=4?s=100" width="100px;" alt=""/><br /><sub><b>Tomas Čerkasas</b></sub></a><br /><a href="#ideas-toinbis" title="Ideas, Planning, & Feedback">🤔</a></td>
    <td align="center"><a href="https://rendall.dev"><img src="https://avatars.githubusercontent.com/u/293263?v=4?s=100" width="100px;" alt=""/><br /><sub><b>Rendall</b></sub></a><br /><a href="#ideas-rendall" title="Ideas, Planning, & Feedback">🤔</a></td>
    <td align="center"><a href="https://01001000.xyz"><img src="https://avatars.githubusercontent.com/u/3887767?v=4?s=100" width="100px;" alt=""/><br /><sub><b>kiwih</b></sub></a><br /><a href="#ideas-kiwih" title="Ideas, Planning, & Feedback">🤔</a></td>
  </tr>
</table>

<!-- markdownlint-restore -->
<!-- prettier-ignore-end -->

<!-- ALL-CONTRIBUTORS-LIST:END -->
