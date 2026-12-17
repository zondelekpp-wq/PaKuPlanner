# MaZuZoPlanner · The 60% Planner

Free, offline planner app from MaZuZoFamily, the companion of the paper planner The 60% Planner (Hieronim Tyszko, MaZuZo Guides). Start any month, light/dark/high-contrast with three colours, 8 languages. Anchor it to a habit you already have, fill about 60% and count it as a win.

Open: https://zondelekpp-wq.github.io/PaKuPlanner/

© 2026 MaZuZoFamily. All rights reserved. Copying, modifying or redistributing without written permission is not allowed.

## Layout

- Root: the PWA (index.html, app.js, i18n.js, sw.js, manifest, icons). Bump the cache name in sw.js on every update.
- `inserts/`: free printable inserts (PDF) linked from the paper planner.
- The Android add-on that opens the planner by itself lives in the MaZuZoBraveVoice repo (`planner-alarm/`), so it is signed with the MaZuZo family key. The APK is published at https://zondelekpp-wq.github.io/PaKuBraveVoice/planner-addon/PaKuPlanner-Alarm.apk
