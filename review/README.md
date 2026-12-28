# Draft PR · Build an offline branching story editor

**Branch** `codex/offline-quest-editor` from `master` at `15400a0e3df9a6f0d8db90fc232d1b40a87e9093`

Questline lets a writer sketch scenes, connect actions, spot structural problems and try a path without leaving the editor. It keeps multiple local projects and opens the existing example on first use. The original site, sample, license and contributor credits are unchanged. No deployment steps are included.

## Review evidence

[Desktop editing](editing.png) · [Playtesting](playtesting.png) · [Phone editing](phone-editing.png) · [Phone playtest](phone-playtesting.png) · [Legacy editor](original-import.png)

- [x] Compared the untouched sample with the map, editor and running [XState export](sample.xstate.json). All 22 relationships matched across 10 reachable scenes. Both the browser and the actor reached `ended` and `gave-up`, repeated the search loop and traversed `sold → bought → sold`.
- [x] Round-tripped legacy JSON with deep equality. Renamed `searched`, undid and redid the change, then opened [renamed.json](renamed.json) in the original compiled editor on loopback. Its form matched every action, including the four links to `looked` from `started`, `read`, `looked` and `lost`.
- [x] Wrote [Harbor](harbor.json) in the UI with Unicode, punctuation and repeated action labels. Exercised changes of start, reordering, deletion and undo. Repaired a separate draft with a missing target, an unreachable ending and a cycle with no exit. Rechecked and played it to the ending.
- [x] Closed the persistent browser, stopped the HTTP server and launched offline at `/quest-driven-development/tools/index.html`. Confirmed a service worker response, continued editing and playing, exported a backup and imported it separately. Checked malformed files, a simulated quota failure, stale tabs, project isolation, Trash and restoration.
- [x] Tested pointer dragging, keyboard movement, viewport persistence, wider writing mode and PNG output. Inspected desktop and phone captures, adjusted arrow routing, label placement and phone spacing, then repeated the tests.

## Reproduce

Tested with Node 24.22.3, npm 11.19.1, Playwright 1.62.0, system Chromium 156.0.8078.79 on Linux and XState 5.33.5. A clean checkout used the prefilled npm cache. Use `npm ci --no-audit` for a normal install.

```sh
npm ci --no-audit --cache /workspace/.qdd-npm-cache --offline
npm run check
npm test
npm run build
npm run test:browser
node scripts/quest.mjs review/sample.xstate.json 1 2
node scripts/quest.mjs review/sample.xstate.json 2 1 1 2 1 1 2 3 2
```

Installation added 49 packages. Static checks found **0 errors and 0 warnings**. **7 unit tests and 8 browser scenarios passed**. Both consumer runs finished with status `done`. Vite served the required URL in development and production. The production JavaScript was about 46 kB gzip. Local browser tests use the published sample directly without importing editor helpers. The browser suite regenerates captures and downloads in `test-results/`.

## Decisions and limits

- **Map.** A Dagre multigraph trial with a self-loop, parallel edges and a return worked. With label space reserved, the example needed 1,575 × 1,046 layout units. A compact, layered SVG map keeps names readable and keyboard focusable. The editor highlights adjacent actions by default. Dense layouts may still have crossings, and long map labels are shortened. The list, action fields and playtest retain the text.
- **Story model.** An XState trial with a dotted state name produced a path-resolution error. Generated keys and event types keep punctuation and repeated labels safe. IDs and prose stay in metadata. XState runs in the tests and external consumer, keeping it out of the editor bundle.
- **Storage.** A single versioned localStorage write keeps the library and viewport together. A failed write left the previous bytes intact and the draft downloadable. This favors modest quests. Very large projects can hit browser quota or slow synchronous saves. Use one editing tab. Conflict detection protects against a stale copy but cannot coordinate truly simultaneous writes.
- **Offline and access.** Svelte 5, TypeScript and Vite bundle the sample, Lucide icons and local DM Sans and Lora fonts. The build includes license notices for Svelte (MIT), icons (ISC and MIT) and fonts (OFL). A scoped service worker checks its cache. A local axe-core 4.14.1 scan of six views found no remaining violations under the tested WCAG 2.0 and 2.1 A/AA rules after contrast and accessible-name fixes. This was an automated spot check. Phone tests used Chromium touch emulation at 390 × 844. Physical devices, other browser engines and hosted CI remain unverified.

Owner input required during implementation and verification was **0**. GitHub returned HTTP 403 for branch creation and tree creation through the integration. The environment also rejected Git HTTPS with HTTP 403. The branch and draft are local. Nothing was merged or deployed.

## Two-minute walkthrough

1. **0:00** Start the production preview and open the example. Search for `searched`. Check the four incoming actions and rename it to `looked`. Undo and redo.
2. **0:30** Playtest the search, continue twice, find the thing, lose it, search again, find it, keep it and end. Step back to try a different path.
3. **1:00** Restart, read and give up. Jump into editing. Add “Try again” without choosing a destination. Follow the error from Checks, link to `looked` and play from here.
4. **1:35** Drag a scene, export a full backup and import it. Change the copy and switch back to verify the original stayed intact.
