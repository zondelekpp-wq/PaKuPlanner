# PaKuPlanner · Anchor Planner

Free, offline planner app from PaKuFamily. Anchor it to a habit you already have, fill about 60% and count it as a win.

Open: https://zondelekpp-wq.github.io/PaKuPlanner/

© 2026 PaKuFamily. All rights reserved. Copying, modifying or redistributing without written permission is not allowed.

## Layout

- Root: the PWA (index.html, app.js, i18n.js, sw.js, manifest, icons). Bump the cache name in sw.js on every update.
- `inserts/`: free printable inserts (PDF) linked from the paper planner.
- `android-alarm/`: the Android add-on that opens the planner by itself at the chosen time. GitHub Actions builds it and publishes `PaKuPlanner-Alarm.apk` as a release. It needs the repository secrets KEYSTORE_BASE64, KEYSTORE_PASSWORD (and KEY_ALIAS if the alias is not `pakuplanner`).
