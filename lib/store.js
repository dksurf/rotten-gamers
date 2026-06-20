// lib/store.js
// Storage adapter for Rotten Gamers' OWN reviews (separate from IGDB).
//
// The default adapter keeps reviews in memory. That is enough to develop
// against and to prove the API end to end, but it is EPHEMERAL on
// serverless — data resets when the instance cools down. For production
// persistence, swap `store` for one of the adapters sketched at the bottom
// (Vercel KV, Postgres, or Supabase). Nothing else in the codebase changes:
// every consumer only uses store.list() / store.add().

const mem = new Map(); // key: String(gameId) -> Review[]

export const store = {
  async list(gameId) {
    return mem.get(String(gameId)) || [];
  },
  async add(review) {
    const key = String(review.gameId);
    const arr = mem.get(key) || [];
    arr.push(review);
    mem.set(key, arr);
    return review;
  },
};

// Aggregate Rotten Gamers' own reviews into Crown (critic) and Controller
// (user) scores. Returns nulls when there aren't enough reviews yet, so the
// frontend can fall back to IGDB's numbers.
export function aggregate(reviews) {
  const critics = reviews.filter((r) => r.type === "critic");
  const users = reviews.filter((r) => r.type === "user");
  const avg = (arr) =>
    arr.length ? Math.round(arr.reduce((s, r) => s + r.score, 0) / arr.length) : null;
  return {
    crown: avg(critics),
    controller: avg(users),
    criticCount: critics.length,
    userCount: users.length,
  };
}

/* ---------------------------------------------------------------------------
   PRODUCTION ADAPTERS — pick one, install it, replace `store` above.

   // ---- Vercel KV (Redis) ----  npm i @vercel/kv
   import { kv } from "@vercel/kv";
   export const store = {
     async list(gameId) { return (await kv.get(`reviews:${gameId}`)) || []; },
     async add(review) {
       const k = `reviews:${review.gameId}`;
       const arr = (await kv.get(k)) || [];
       arr.push(review);
       await kv.set(k, arr);
       return review;
     },
   };

   // ---- Postgres (Vercel Postgres / Neon / Supabase) ----  npm i @vercel/postgres
   import { sql } from "@vercel/postgres";
   // one-time: CREATE TABLE reviews (
   //   id text primary key, game_id text, type text, author text, outlet text,
   //   score int, title text, body text, recommend text, hours int,
   //   platform text, created_at timestamptz default now()
   // );
   export const store = {
     async list(gameId) {
       const { rows } = await sql`SELECT * FROM reviews WHERE game_id=${String(gameId)} ORDER BY created_at DESC`;
       return rows;
     },
     async add(r) {
       await sql`INSERT INTO reviews (id,game_id,type,author,outlet,score,title,body,recommend,hours,platform)
                 VALUES (${r.id},${String(r.gameId)},${r.type},${r.author},${r.outlet||null},
                         ${r.score},${r.title},${r.body},${r.recommend},${r.hoursPlayed||null},${r.platform||null})`;
       return r;
     },
   };
--------------------------------------------------------------------------- */
