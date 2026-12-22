# irbycarter.com

GitHub Pages publishes the `main` branch. Each project has its own URL. The game list lives in `arcade/index.html`.

| URL | Source | How it runs |
| --- | --- | --- |
| `/poker/` | `poker/app/`, `poker/lib/`, `poker/server/` | The browser app builds with Vite. Friends tables use a hosted Cloudflare Worker with D1. See [the poker README](poker/README.md). |
| `/spades/` | `spades/` | Native HTML, CSS, and JavaScript modules. The table and progress live in the browser. |
| `/blackjack/` | `blackjack/` | Native HTML, CSS, and JavaScript modules. The play-money session and odds run in the browser. |
| `/jump/` | `jump/` | Native HTML, CSS, and Canvas. `engine.js` handles movement, obstacles, collision, and scoring. `game.js` handles input and rendering. |
| `/hoopsdashboard/` | [Hoops Dashboard](https://github.com/irbycarter/hoops.dashboard) | The React build is served by GitHub Pages and fetches NBA data from a separately hosted Flask API. |

To preview the Arcade, Spades, Blackjack, and Zombie Run, serve the repository root and visit `http://localhost:8000/arcade/`.

```sh
python3 -m http.server 8000
```

For a new browser-only game, add a folder with an `index.html` and its assets. Link to the folder from `arcade/index.html`.

## Hoops Dashboard

Use `render.yaml` in the Hoops repository to deploy Flask. Set `BDL_API_KEY` and `ODDS_API_KEY` on the API host and verify `/api/health` before publishing the frontend. `FRONTEND_ORIGIN` specifies the portfolio origin allowed by the API.

From the sibling Hoops repository's `frontend/` directory, install dependencies with `npm ci` and build the Pages bundle with the hosted API URL:

```sh
VITE_HOOPS_API_BASE_URL=https://irbycarter-hoops-api-io8q.onrender.com/api npm run build -- \
  --base=/hoopsdashboard/ --outDir ../../irbycarter.com/hoopsdashboard --emptyOutDir
```

The build replaces the generated `hoopsdashboard/` directory. Serve the website root to preview it, then publish the generated files with the portfolio link.
