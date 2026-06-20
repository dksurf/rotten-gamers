// api/igdb.js  — the only place that talks to IGDB.
// GET /api/igdb?type=popular|trending|upcoming|recent|acclaimed|worst
// GET /api/igdb?type=search&q=zelda
// GET /api/igdb?type=detail&id=1234
//
// Secrets stay server-side (read by lib/igdb-client.js from env vars).

import { igdb, mapGame } from "../lib/igdb-client.js";

// Fields pulled for list views (lighter) and detail views (fuller).
const LIST_FIELDS = `
  name, slug, summary, first_release_date,
  cover.image_id,
  genres.name,
  platforms.abbreviation, platforms.name,
  aggregated_rating, aggregated_rating_count,
  rating, rating_count, total_rating, total_rating_count, hypes`;

const DETAIL_FIELDS =
  LIST_FIELDS +
  `, screenshots.image_id,
     involved_companies.developer, involved_companies.publisher,
     involved_companies.company.name`;

const now = () => Math.floor(Date.now() / 1000);
const daysAgo = (d) => now() - d * 86400;

// `category = 0` keeps it to main games (no DLC/bundles/episodes).
// `version_parent = null` drops duplicate editions.
function buildQuery(type, q, id) {
  const base = `where category = 0 & version_parent = null`;
  switch (type) {
    case "popular":
      return `fields ${LIST_FIELDS}; ${base} & total_rating_count > 20; sort total_rating_count desc; limit 48;`;
    case "trending":
      return `fields ${LIST_FIELDS}; ${base} & first_release_date > ${daysAgo(120)} & first_release_date < ${now()} & total_rating_count > 3; sort total_rating_count desc; limit 24;`;
    case "upcoming":
      return `fields ${LIST_FIELDS}; ${base} & first_release_date > ${now()}; sort first_release_date asc; limit 24;`;
    case "recent":
      return `fields ${LIST_FIELDS}; ${base} & first_release_date > ${daysAgo(90)} & first_release_date <= ${now()}; sort first_release_date desc; limit 24;`;
    case "acclaimed": // Hall of Fame
      return `fields ${LIST_FIELDS}; ${base} & total_rating_count > 50 & total_rating != null; sort total_rating desc; limit 24;`;
    case "worst": // Hall of Shame
      return `fields ${LIST_FIELDS}; ${base} & total_rating_count > 50 & total_rating != null; sort total_rating asc; limit 24;`;
    case "search":
      // search can't be combined with sort; IGDB returns by relevance.
      return `search "${(q || "").replace(/"/g, "")}"; fields ${LIST_FIELDS}; ${base}; limit 24;`;
    case "detail":
      return `fields ${DETAIL_FIELDS}; where id = ${parseInt(id, 10)}; limit 1;`;
    default:
      return null;
  }
}

export default async function handler(req, res) {
  // CORS — fine to leave open while developing; lock to your domain in prod.
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  if (req.method === "OPTIONS") return res.status(204).end();

  const { type = "popular", q, id } = req.query || {};

  if (type === "search" && !q) {
    return res.status(400).json({ error: "Search needs a ?q= term." });
  }
  if (type === "detail" && !id) {
    return res.status(400).json({ error: "Detail needs a ?id=." });
  }

  const query = buildQuery(type, q, id);
  if (!query) return res.status(400).json({ error: `Unknown type "${type}".` });

  try {
    const raw = await igdb("games", query);
    const games = raw.map(mapGame);
    // Cache at the edge so we stay well under IGDB's rate limit.
    res.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate=900");
    return res.status(200).json(type === "detail" ? { game: games[0] || null } : { games });
  } catch (err) {
    const missingKeys = /Missing TWITCH/.test(err.message);
    return res.status(missingKeys ? 500 : 502).json({
      error: err.message,
      hint: missingKeys
        ? "Set TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET in your environment variables."
        : undefined,
    });
  }
}
