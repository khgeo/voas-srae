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

## Google satellite map (optional)

Without a key, Google satellite opens the same spot in Google Maps. To show it inside the app, use Google's official Map Tiles API with your own key.

1. In Google Cloud Console, choose a project with billing, and enable **Map Tiles API**.
2. Credentials, Create credentials, API key. Under Application restrictions choose Websites and add `https://khgeo.github.io/*`. Under API restrictions choose Map Tiles API only.
3. Under the API's Quotas, lower the 2D tiles limit to 3,000 a day. That keeps a month below the 100,000 free tiles.
4. In the app: map layers button, the gear beside Google satellite, paste the key. The same gear can send the setup link to another phone.

Never put the key in this repository. Google does not allow its pictures to be saved for offline use or traced into new map data, so corners are tapped on the Esri picture. GPS measuring works on either map.
