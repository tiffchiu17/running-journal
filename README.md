# Running Journal

A small, private running diary: live 3D route, speed, diary pages, photos, playlist and heatmap.
Plain HTML, CSS and JavaScript. There is no build step, no server and no account.

- **Maps:** [MapLibre GL JS](https://maplibre.org) with [OpenFreeMap](https://openfreemap.org) tiles (OpenStreetMap data). No API key.
- **Data:** kept in the browser on the phone (IndexedDB). Use "Back up or restore" on the home screen.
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
