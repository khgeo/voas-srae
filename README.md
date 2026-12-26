# វាស់ស្រែ (Rice Field Meter)

A phone app for rice harvester drivers: measure a field, work out the pay, keep every field for next season. No login. Works offline after the first visit.

## Put it online

1. Create a GitHub repository named `voas-srae` and upload everything in this folder.
2. Settings, Pages, Deploy from a branch, `main`, `/ (root)`.
3. Open `https://khgeo.github.io/voas-srae/` in Chrome on the phone, allow location, then menu, Add to Home screen.

GPS only works from an https address, not by opening `index.html` from a folder.
When you change a file, also change `app-1` at the top of `sw.js` to `app-2` and so on, so phones pick up the new version.

## Automatic backup to your Google Sheet (optional)

1. Make a new Google Sheet. Extensions, Apps Script. Paste `cloud/Code.gs`. Run `setup` and approve access.
2. Deploy, New deployment, Web app. Execute as: Me. Who has access: Anyone.
3. Paste the Web app URL into `WEB_APP_URL` in `makeLink`, run it, and copy the link from the log.
4. Open the link on the driver's phone, or paste it in the app under Settings, and press Connect.

Keep that link private and saved somewhere safe: anyone who has it can read and change the backup. Opening it on a new phone brings everything back. Do not put the filled-in URL or the key in the public repository.
The `harvests` tab is a readable table. It is rebuilt at each backup, so make changes in the app.
