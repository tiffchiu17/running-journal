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

1. Put this folder's contents in a GitHub repository, with `index.html` at the top level.
2. In Vercel choose **Add New, Project**, then import the repository.
3. Framework preset: **Other**. Leave the build command and output directory empty. Press **Deploy**.
4. On the iPhone, open the address in Safari, then **Share, Add to Home Screen**. Use that icon from then on: it keeps its own separate data from Safari.

Later changes pushed to the repository go live by themselves.

## Tests

    node --test tests/*.mjs
