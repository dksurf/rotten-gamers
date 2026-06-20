# 👑 Rotten Gamers

Community-powered game scores. **Crown Score = critics**, **Controller Score = players** —
real game data from **IGDB** (via Twitch Developer), with Rotten Gamers' own review system
layered on top.

```
rotten-gamers/
├── api/
│   ├── igdb.js        ← serverless IGDB proxy (token mgmt + all queries)
│   └── reviews.js     ← Rotten Gamers' own critic + user reviews
├── lib/
│   ├── igdb-client.js ← Twitch token cache/refresh + IGDB→RG mapper
│   └── store.js       ← review storage adapter (in-memory → swap for a DB)
├── public/
│   └── index.html     ← the full Rotten Gamers UI (calls /api/*)
├── package.json       ← zero dependencies, Node 20, ESM
├── vercel.json
└── .env.example
```

---

## 🔑 Where to put your Twitch Client ID & Secret

You only need two values, and they live **in environment variables — never in the frontend.**

### 1. Get them from Twitch
1. Go to **https://dev.twitch.tv/console/apps** → **Register Your Application**.
2. Name it anything, set OAuth Redirect URL to `http://localhost`, Category = *Website Integration*.
3. Copy the **Client ID**, then **New Secret** → copy the **Client Secret**.

### 2a. Local development
Create a file named **`.env.local`** in the project root (copy `.env.example`):

```bash
TWITCH_CLIENT_ID=your_client_id_here
TWITCH_CLIENT_SECRET=your_client_secret_here
```

### 2b. Production (Vercel)
**Vercel dashboard → your project → Settings → Environment Variables**, add:

| Name                   | Value                |
|------------------------|----------------------|
| `TWITCH_CLIENT_ID`     | your client id       |
| `TWITCH_CLIENT_SECRET` | your client secret   |

That's the only place secrets go. The browser never sees them — it only ever calls
`/api/igdb`, and the server attaches the credentials.

---

## 🚀 Deploy

```bash
npm i -g vercel      # one time
vercel               # preview deploy (prompts you to link the project)
vercel --prod        # production
```

Or push the folder to GitHub and **Import** it at vercel.com — set the two env vars,
deploy, done. No build step, no dependencies to install.

**Local run:** `vercel dev` then open http://localhost:3000.

---

## 🧠 How the data flows

- **Token:** `lib/igdb-client.js` requests a Twitch app token, caches it in memory, and
  auto-refreshes before expiry or on a 401. No cron, no manual refresh.
- **Game data:** the browser calls `/api/igdb?type=...`; the proxy runs an IGDB query and
  maps the result to the Rotten Gamers shape (Crown = `aggregated_rating`, Controller = `rating`).
- **Covers/screenshots:** real IGDB images. A procedural placeholder only appears if a game
  genuinely has no cover on IGDB.

### Endpoints
| Call | Returns |
|------|---------|
| `/api/igdb?type=trending` | recently released, well-reviewed |
| `/api/igdb?type=popular`  | most-reviewed games |
| `/api/igdb?type=upcoming` | future releases, soonest first |
| `/api/igdb?type=recent`   | released in the last 90 days |
| `/api/igdb?type=acclaimed`| Hall of Fame |
| `/api/igdb?type=worst`    | Hall of Shame |
| `/api/igdb?type=search&q=` | search |
| `/api/igdb?type=detail&id=` | full game page |
| `/api/reviews?gameId=` (GET) | Rotten Gamers reviews + aggregate |
| `/api/reviews` (POST) | add a critic/user review |

---

## ⭐ Rotten Gamers' own reviews (built for the future)

IGDB gives you launch-day critic and player numbers. Your *differentiator* is a trusted,
level-gated review layer — and it's already scaffolded.

- `POST /api/reviews` accepts `{ gameId, type: "critic"|"user", author, score (0–100), title, body, recommend, outlet, hoursPlayed, platform }`.
- `aggregate()` turns stored critic reviews into the **Crown** and user reviews into the
  **Controller** score. When Rotten Gamers has its own reviews for a game, the UI prefers
  them and falls back to IGDB otherwise — automatically.

**To persist reviews**, open `lib/store.js` and swap the in-memory `store` for one of the
ready-made adapters (Vercel KV or Postgres) at the bottom of the file. Nothing else changes.

---

## ⚠️ Notes
- IGDB rate limit is ~4 req/sec; responses are edge-cached (`s-maxage`) to stay well under it.
- CORS is open (`*`) for easy dev — lock `Access-Control-Allow-Origin` to your domain before launch.
- Tier bands match the official chart: Zombie 0–19 · Bronze 20–39 · Silver 40–54 · Gold 55–69 · Platinum 70–84 · Diamond 85–94 · Legendary 95–100.
