# Plex Stats, Dice & Quiz 📊🎲🎯

Plex Stats, Dice & Quiz has three modes built on your Plex library: a **Würfeln** dice
roller that picks a random movie from filters you control — genre, year,
runtime, FSK and rating — with a slot-machine roll and one-tap deep links to
play it in Plex; a **Quiz** game mode (cover→title, actor→movie,
movie→actor, plot→movie) with rounds, scoreboard and group photos; and personal **Stats** (your Seerr
wishes and your viewing habits from Tautulli). It's a PWA,
so you can install it on your iPhone or Android home screen. The catalog is
fetched live from your Plex server via API.

(The repo, Docker container and `/data` layout keep the original `plexdice`
name — only the display name changed.)

## Quick start (local, Docker)

```bash
cp .env.example .env          # optional: pre-fill PLEX_URL/PLEX_TOKEN
docker compose up --build -d
docker logs plexdice --tail 50
```

Then open <http://localhost:8090> and go to **Einstellungen → Plex**:

1. Paste your **Plex token** and tap the server button to load your servers.
2. Pick a server (host/port/SSL auto-fill), tap **Verbindung testen**, then **Speichern**.
3. Switch to **Bibliotheken**, select your movie libraries, and tap
   **Bibliotheken synchronisieren**.
4. Go back to **Würfeln** and roll. 🎬

You can also pre-seed the connection by filling `PLEX_URL` and `PLEX_TOKEN`
in `.env` before the first start — the settings page works either way.

### Stats (Tautulli + Seerr)

Sign in with the Plex account that owns the server, open **Einstellungen →
Dienste** and enter address and API key of Tautulli and Seerr once. Everyone
else with access to the server just signs in with Plex and sees their own data;
the owner can look at every user. Wishes deleted in Seerr are remembered from
the moment Seerr is connected. Times use `TZ` (default `Europe/Berlin`).

### Movie info (keyless)

The "Erzähl mir was über den Film" button needs **no API key**. It builds real
facts (director, cast, writers, studio, country, collection, tagline, rating…)
from the cached Plex metadata, and crawls a synopsis from German Wikipedia's
public REST API per movie. Results are cached in `data/movie_info_cache.json`
for 24h.

## Quick start (Unraid)

Unraid pulls the prebuilt image from GHCR (it does **not** build). Every push
to `main` triggers a GitHub Action that builds the Dockerfile and publishes
`ghcr.io/premiumcola/plexquizz-dice:latest` (plus a commit-sha tag), and
Watchtower on the server auto-deploys it.

**One-time setup on the Unraid host:**

1. Authenticate to the private GHCR package so the image can be pulled. Use a
   GitHub PAT with `read:packages`:

   ```bash
   docker login ghcr.io -u <github-user> -p <PAT-with-read:packages>
   ```

   This writes `~/.docker/config.json`, which both the manual pull and
   Watchtower reuse. The PAT is **never** committed to the repo.

2. Copy `docker-compose.unraid.yml` to the server, edit the placeholders:
   - the `/data` mount → your appdata path (e.g.
     `/mnt/user/appdata/plexdice/data`),
   - `PLEX_URL` / `PLEX_TOKEN` (or leave them and configure via the settings
     page at runtime).

3. Start the stack:

   ```bash
   docker compose -f docker-compose.unraid.yml up -d
   ```

   This launches **plexdice** (host **8090 → 8080**) and a **watchtower**
   service.

**Auto-update loop:** Watchtower is label-scoped — it watches *only* the
`plexdice` container (via the `com.centurylinklabs.watchtower.enable=true`
label) and polls GHCR. When the GitHub Action publishes a new `:latest`,
Watchtower pulls it and recreates the container automatically, so a `git push`
to `main` is all it takes to ship.

## Getting your Plex token

See Plex's official guide:
<https://support.plex.tv/articles/204059436-finding-an-authentication-token-x-plex-token/>

The token is stored only in `data/settings.json` on the server and is never
returned to the browser (the GET `/api/settings` response redacts it, and Plex
thumbnails are proxied through the backend so the token never leaves it).

## Quiz mode

The **Quiz** tab is a group game built from the same Plex library. Set up a
round (players, length, difficulty), then play through mixed question modes —
cover→title, actor→movie, movie→actor, plot→movie, **series** questions, and
audio **Hörprobe** theme samples — with a live scoreboard, leaderboard and
optional group photos. Series posters and theme songs are scanned and cached
in the background so questions load instantly.

Theme-song enrichment (matching a movie/series to its main theme for the
Hörprobe) is **optional** and only runs when an `ANTHROPIC_API_KEY` env var is
set. Everything else in the quiz works without any API key.

## How it works

- **Backend** — Python 3.11 + Flask + [python-plexapi](https://github.com/pkkid/python-plexapi),
  served by gunicorn. Stores everything as JSON in `/data` — `settings.json`,
  `library_cache.json`, `series_cache.json`, `movie_info_cache.json`, theme
  caches/seeds, and quiz state (leaderboard, players, history, stats).
- **Frontend** — Vite + React + Tailwind, built to static files and served by
  Flask in production (SPA fallback for client routes).
- **Docker** — multi-stage build (Node builds the frontend, Python runtime
  serves it).

### API

| Method | Path | Purpose |
| ------ | ---- | ------- |
| GET  | `/api/library` | Cached movies (refresh-on-empty) |
| POST | `/api/library/refresh` | Re-sync movies from Plex |
| GET  | `/api/library/thumb/<key>` | Token-safe Plex poster/art proxy |
| GET/POST | `/api/settings` | Read (redacted) / save settings |
| POST | `/api/plex/discover` | List account servers from plex.tv |
| POST | `/api/plex/test` | Test a connection, list movie sections |
| GET  | `/api/plex/client-id` | Stable client id for Plex deep links |
| POST | `/api/movie/info` | Keyless facts + Wikipedia synopsis (cached 24h) |
| GET  | `/api/series/coverage` | Series scan status / coverage |
| POST | `/api/series/rescan` | Re-scan series + theme assets |
| POST | `/api/themes/enrich` | Optional theme-song enrichment (needs API key) |
| GET  | `/api/quiz/question` | Next quiz question |
| POST | `/api/quiz/answer` | Submit an answer, get score |
| GET  | `/api/health` | Liveness check |

(Quiz blueprints also expose session, leaderboard, photo and reveal
endpoints under `/api/quiz/…`.)

## Icons

App icons under `frontend/public/icons/` are pre-generated from `logo.svg`
(isometric orange die with the Plex chevron). To regenerate after editing the
SVG, render `logo.svg` to `icon-192.png`, `icon-512.png` and `icon-maskable.png`
with any SVG rasterizer (e.g. `rsvg-convert`, Inkscape, or `@resvg/resvg-js`).
