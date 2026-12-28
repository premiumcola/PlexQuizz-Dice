<p align="center"><img src="docs/readme/hero.svg" width="100%" alt="Plex Stats, Dice &amp; Quiz on a cinema screen, with the orange logo die"></p>

<p align="center"><b>What have we watched, what do we watch tonight, and who knows it best?</b><br>
One app for your phone's home screen, fed live by your own Plex server.</p>

<table>
<tr>
<td width="33%"><img src="docs/readme/mode-stats.svg" width="100%" alt="Stats: a film reel drawn as a 24-hour viewing clock"></td>
<td width="33%"><img src="docs/readme/mode-dice.svg" width="100%" alt="Dice: a slot machine whose reels show film posters"></td>
<td width="33%"><img src="docs/readme/mode-quiz.svg" width="100%" alt="Quiz: three players at buzzers on a game show stage"></td>
</tr>
<tr>
<td valign="top">Your Seerr wishes: ready, started, watched, on the way or gone. Plus when and what you watch.</td>
<td valign="top">Filter by genre, year, runtime, age rating and score, roll, and open the film in Plex with one tap.</td>
<td valign="top">Posters, genres, casts, plots, series and theme tunes. With rounds, scoreboard and a group photo.</td>
</tr>
</table>

<img src="docs/readme/app-render.webp" width="100%" alt="Three phones on a stage showing Stats, Dice and Quiz, surrounded by dice, popcorn and film posters">

<sub>Every film, person and number in these pictures is invented. The app's interface is in German.</sub>

## Quick start

<img src="docs/readme/quickstart.svg" width="100%" alt="Cinema ticket with three steps: connect Plex, choose libraries, roll">

```bash
cp .env.example .env
docker compose up --build -d
```

Open <http://localhost:8090> and go to the settings:

1. **Plex:** tap **Mit Plex anmelden**, pick your server, then **Verbindung testen** and save.
2. **Bibliotheken:** select your film libraries and tap **Bibliotheken synchronisieren**.
3. **Dice:** roll. 🎲

Do this right after the first start: the settings are open until Plex is connected. From then
on only the owner of the Plex server can change them. To install the app on a phone, open it in the
browser and add it to the home screen.

<details>
<summary><b>Connect Plex without signing in</b></summary>
<br>

Fill `PLEX_URL` and `PLEX_TOKEN` in `.env` before the first start.
[Plex explains how to find the token](https://support.plex.tv/articles/204059436-finding-an-authentication-token-x-plex-token/).
</details>

## Stats

<p align="center"><img src="docs/readme/stats-screens.webp" width="88%" alt="Three app screens: wishes, the viewing clock, and the overview of all users"></p>

Sign in with the Plex account that owns the server, open **Einstellungen → Dienste** and enter the
API keys of Tautulli and Seerr once. The app looks for both addresses by itself.

- **Everyone sees their own data.** Friends with access to your server just sign in with Plex. How they
  compare with the others is shown only as an anonymous average.
- **The owner can look at every user**, sorted by viewing time in the last month.
- **Deleted wishes stay visible.** Seerr forgets them, so the app remembers every wish from the moment
  Seerr is connected.
- **Two sources for what was watched.** Plex's own history fills the gaps in Tautulli's.

Times use `TZ` (default `Europe/Berlin`).

## How it works

<img src="docs/readme/how-it-works.svg" width="100%" alt="Film strip: Plex, Tautulli and Seerr feed PlexDice, which projects onto your phone">

| Part | Built with |
| --- | --- |
| Backend | Python 3.11, Flask, [python-plexapi](https://github.com/pkkid/python-plexapi), gunicorn |
| Frontend | React, Vite, Tailwind, installable as a PWA |
| Storage | Plain JSON files in `/data`, no database |
| Delivery | One Docker image, built by GitHub Actions |

**Keys stay on the server.** The Plex token and API keys are stored in `/data/settings.json`. They are never
sent to the browser, and Plex images are passed through the backend.

**No AI key needed.** Film facts come from your Plex metadata and German Wikipedia. Only the optional
matching of theme tunes for the quiz uses an `ANTHROPIC_API_KEY`.

<details>
<summary><b>Run it on Unraid with automatic updates</b></summary>
<br>

Every push to `main` that changes the app builds `ghcr.io/premiumcola/plexquizz-dice:latest`, and Watchtower
on the server picks it up.

1. If the image is private for you, sign in with a GitHub token that has `read:packages`:
   `docker login ghcr.io -u <github-user>`
2. Copy `docker-compose.unraid.yml` to the server and set the `/data` path to your appdata folder. The file
   brings its own Watchtower. Leave that service out if you already run one.
3. Start it: `docker compose -f docker-compose.unraid.yml up -d`

`/data` is the only thing worth backing up. It holds settings, caches, wishes and quiz results.
</details>

<details>
<summary><b>API overview</b></summary>
<br>

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/library` | Cached films |
| POST | `/api/library/refresh` | Sync films from Plex (owner) |
| GET, POST | `/api/settings` | Read without secrets, save |
| GET | `/api/auth/me` | Who is signed in |
| GET | `/api/stats/wishes` | Wishes and their state |
| GET | `/api/stats/viewing` | Viewing statistics for 7, 30 or 365 days |
| GET | `/api/stats/users` | All users (owner) |
| POST | `/api/movie/info` | Film facts and Wikipedia synopsis |
| POST | `/api/quiz/round/new` | Start a quiz round |
| GET | `/api/quiz/leaderboard` | Best results |
| GET | `/api/series/coverage` | State of the series scan |
| GET | `/api/health/build` | Running since |
</details>

<details>
<summary><b>Icons and names</b></summary>
<br>

The app icons in `frontend/public/icons/` are rendered from `logo.svg`: a die with bars for Stats, a question
mark for Quiz and the Plex chevron. Repo, container and data folder keep the original name `plexdice`.
</details>
