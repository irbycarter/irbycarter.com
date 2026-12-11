# Emerald Reign Poker Academy

The app at `/poker/` uses the original v2.5 React interface and TypeScript game engine. Practice and Tourney Mode run in the browser. Friends tables use the same game engine through a Cloudflare Worker and D1.

## Run locally

From this directory, use Node.js 22.13 or newer and run:

```sh
npm ci
npm run rooms:migrate
npm run rooms:dev
```

In a second terminal, run `npm run dev` and open `http://localhost:5173/poker/`. Vite forwards Friends requests to the local Worker on port 8787. The local database is separate from the hosted tables.

## Edit and build

- `app/` contains the interface and styles. `client/` contains the Vite entry point.
- `lib/` contains the game engine, odds, and tournament logic shared by the app and Worker.
- `server/` contains the Friends API and its database migration.

GitHub Pages serves the generated `index.html`, `favicon.svg`, and `assets/` from this directory. Regenerate them before publishing a frontend change:

```sh
VITE_POKER_ROOM_ENDPOINT=https://emerald-reign-poker-api.irbycarter.chatgpt.site/api/room npm run build:pages
```

The hosted Friends Worker uses the `DB` database binding and sets `FRONTEND_ORIGIN` to `https://irbycarter.com`. Changes to the room handler or shared game engine also need a Worker deployment.
