# Ride Around Surat · સુરત

The real streets of Surat as a browser game. Arrive by plane, train or bus, ride a scooter,
auto, cycle or car, run timed missions, crash into things, eat locho and stamp 16 spots.

Developed by **Aniket Aslaliya**. three.js, with models built by a Blender Python script.

## Before you launch

1. **Your details:** UPI ID and links live in [`src/config.js`](src/config.js).
2. **Deploy:** on [vercel.com/new](https://vercel.com/new), import this repository. It is detected as Vite.
3. **Live rider count (optional):** in the Vercel project, Storage → add **Upstash for Redis**, then
   redeploy. Without it the counter is simply not shown.
4. **Traffic analytics (optional):** enable Web Analytics in Vercel, and add
   `<script defer src="/_vercel/insights/script.js"></script>` to `index.html`.

## Run locally

```sh
npm install
npm run dev        # http://localhost:5173
npm run build      # static site in dist/
```

## Change things

| What | Where | Then |
|---|---|---|
| Spots, food stops, their text | `src/places.js` | reload |
| Onboarding questions | `src/onboarding.js` | reload |
| Missions and scoring | `src/game.js` | reload |
| 3D models | `blender/build_assets.py` | `npm run models` |
| City data (buildings, roads, water) | `tools/build_city.py` | delete `cache/`, `npm run map` |

The two Python steps need Python 3.11 and separate environments:

```sh
py -3.11 -m venv .venv      && .venv\Scripts\python -m pip install bpy
py -3.11 -m venv .venv-data && .venv-data\Scripts\python -m pip install overturemaps shapely
```

## Data and credits

Buildings, streets, water and names come from [OpenStreetMap](https://www.openstreetmap.org/copyright)
contributors and the [Overture Maps Foundation](https://overturemaps.org) (which includes Google Open
Buildings and Microsoft building footprints), under ODbL. Keep the credit visible.

Building heights are mostly estimated, landmark shapes are stylised, and the Dumas coastline is
approximate. Inspired by [Ride Around Ahmedabad](https://ridearoundahmedabad.vercel.app/) by Gaurav Makwana.
