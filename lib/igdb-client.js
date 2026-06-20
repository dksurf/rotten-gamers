// lib/igdb-client.js
// Talks to Twitch (for the access token) and IGDB (for game data).
// The Twitch token is fetched once, cached in memory, and auto-refreshed
// before it expires or whenever IGDB rejects it. Secrets are read from
// environment variables ONLY — they never reach the browser.

const TOKEN_URL = "https://id.twitch.tv/oauth2/token";
const IGDB_BASE = "https://api.igdb.com/v4";

// Module-scope cache. On a warm serverless instance this is reused across
// requests, so we hit Twitch for a token only rarely (tokens last ~60 days).
let cachedToken = null;
let tokenExpiresAt = 0;

function creds() {
  const id = process.env.TWITCH_CLIENT_ID;
  const secret = process.env.TWITCH_CLIENT_SECRET;
  if (!id || !secret) {
    throw new Error(
      "Missing TWITCH_CLIENT_ID and/or TWITCH_CLIENT_SECRET environment variables."
    );
  }
  return { id, secret };
}

async function fetchToken() {
  const { id, secret } = creds();
  const params = new URLSearchParams({
    client_id: id,
    client_secret: secret,
    grant_type: "client_credentials",
  });
  const r = await fetch(`${TOKEN_URL}?${params.toString()}`, { method: "POST" });
  if (!r.ok) {
    throw new Error(`Twitch token request failed (${r.status}): ${await r.text()}`);
  }
  const data = await r.json();
  cachedToken = data.access_token;
  // Refresh a minute early to avoid edge-of-expiry races.
  tokenExpiresAt = Date.now() + data.expires_in * 1000 - 60_000;
  return cachedToken;
}

async function getAccessToken() {
  if (cachedToken && Date.now() < tokenExpiresAt) return cachedToken;
  return fetchToken();
}

// Run an Apicalypse query against an IGDB endpoint (e.g. "games").
// Retries exactly once with a fresh token if IGDB returns 401.
export async function igdb(endpoint, query) {
  const { id } = creds();

  const run = async (token) =>
    fetch(`${IGDB_BASE}/${endpoint}`, {
      method: "POST",
      headers: {
        "Client-ID": id,
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        "Content-Type": "text/plain",
      },
      body: query,
    });

  let token = await getAccessToken();
  let r = await run(token);

  if (r.status === 401) {
    cachedToken = null; // force refresh
    token = await fetchToken();
    r = await run(token);
  }

  if (!r.ok) {
    throw new Error(`IGDB ${endpoint} failed (${r.status}): ${await r.text()}`);
  }
  return r.json();
}

// Build an IGDB image URL from an image_id.
// sizes: cover_big | cover_small | screenshot_big | screenshot_huge | 720p | 1080p
export function img(imageId, size = "cover_big") {
  return imageId
    ? `https://images.igdb.com/igdb/image/upload/t_${size}/${imageId}.jpg`
    : null;
}

// Normalize a raw IGDB game into the shape the Rotten Gamers UI expects.
// Crown  = aggregated_rating  (critics)
// Control = rating            (users)
export function mapGame(g) {
  const companies = g.involved_companies || [];
  const dev = companies.find((c) => c.developer)?.company?.name;
  const pub = companies.find((c) => c.publisher)?.company?.name;

  return {
    id: g.id,
    slug: g.slug || String(g.id),
    title: g.name,
    dev: dev || pub || "Unknown studio",
    pub: pub || dev || "Unknown publisher",
    year: g.first_release_date
      ? new Date(g.first_release_date * 1000).getFullYear()
      : null,
    released: g.first_release_date
      ? new Date(g.first_release_date * 1000).toLocaleDateString("en-US", {
          year: "numeric",
          month: "short",
          day: "numeric",
        })
      : "TBA",
    genres: (g.genres || []).map((x) => x.name),
    genre: (g.genres || [])[0]?.name || "Game",
    platforms: (g.platforms || [])
      .map((p) => p.abbreviation || p.name)
      .filter(Boolean),
    // Crown = critic score, Controller = user score. null when IGDB has none.
    crown: g.aggregated_rating != null ? Math.round(g.aggregated_rating) : null,
    controller: g.rating != null ? Math.round(g.rating) : null,
    criticCount: g.aggregated_rating_count || 0,
    userCount: g.rating_count || 0,
    total: g.total_rating_count || 0,
    blurb: g.summary || "No description available yet.",
    cover: img(g.cover?.image_id, "cover_big"),
    screenshots: (g.screenshots || [])
      .slice(0, 6)
      .map((s) => img(s.image_id, "screenshot_big")),
  };
}
