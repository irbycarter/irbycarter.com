# irbycarter.com

GitHub Pages publishes the `main` branch. Each game has its own URL and source folder. The game list lives in `arcade/index.html`.

| URL | Source | How it runs |
| --- | --- | --- |
| `/poker/` | `poker/app/`, `poker/lib/`, `poker/server/` | The browser app builds with Vite. Friends tables use a hosted Cloudflare Worker with D1. See [the poker README](poker/README.md). |
| `/spades/` | `spades/` | Native HTML, CSS, and JavaScript modules. The table and progress live in the browser. |
| `/blackjack/` | `blackjack/` | Native HTML, CSS, and JavaScript modules. The play-money session and odds run in the browser. |
| `/jump/` | `jump/` | Native HTML, CSS, and Canvas. `engine.js` handles movement, obstacles, collision, and scoring. `game.js` handles input and rendering. |

To preview the Arcade, Spades, Blackjack, and Harbor Hop, serve the repository root and visit `http://localhost:8000/arcade/`.

```sh
python3 -m http.server 8000
```

For a new browser-only game, add a folder with an `index.html` and its assets. Link to the folder from `arcade/index.html`.
