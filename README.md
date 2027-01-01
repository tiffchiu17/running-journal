# Running Journal

A small, private running diary: live 3D route, speed, diary pages, photos, playlist and heatmap.
Plain HTML, CSS and JavaScript. There is no build step. It works without an account; syncing between devices is optional.

- **Maps:** [MapLibre GL JS](https://maplibre.org) with [OpenFreeMap](https://openfreemap.org) tiles (OpenStreetMap data). No API key.
- **Data:** kept in the browser on the phone (IndexedDB). Use "Back up or restore" on the home screen, or turn on sync.
- **Font:** Grandstander (SIL Open Font License).

## Try it on a computer

    python3 -m http.server 4173

Open http://localhost:4173. Location needs `localhost` or HTTPS, so a phone must use the deployed address.

## Put it online with Vercel (free)

Quickest: sign in at Vercel, open https://vercel.com/drop, drop in the zip, name the project and deploy.

To update later, save a backup in the app, then drop the new folder onto the existing project in the Vercel dashboard. Using vercel.com/drop again makes a new project with a new address, and runs do not move between addresses.

With GitHub: put these files in a repository with `index.html` at the top level, then in Vercel import it as a new project. Framework preset **Other**, no build command.

On the iPhone, open the address in Safari, then **Share, Add to Home Screen**. Use that icon from then on. Runs are stored per web address and the icon keeps its own data, so save a backup before changing either.

With GitHub, later changes pushed to the repository go live by themselves.

## Tests

    node --test tests/*.mjs

## Sync between devices (optional)

`api/sync.js` keeps one private copy in Vercel Blob. Each item carries the time it last changed, and the newest copy wins. Songs are not synced.

1. In the Vercel project: **Storage**, create a **Private** Blob store and connect it to the project.
2. **Settings, Environment Variables:** add `JOURNAL_PASSWORD` (10 characters or more). Never put it in this repository.
3. Redeploy, then open **Sync with my computer** in the app on each device and type the password.
