// api/reviews.js — Rotten Gamers' OWN review system (layered on top of IGDB).
// GET  /api/reviews?gameId=1234   -> { reviews, aggregate }
// POST /api/reviews               -> body: a review object (see below)
//
// Crown  = average of "critic" reviews
// Controller = average of "user" reviews
// When Rotten Gamers has its own reviews, the frontend prefers these scores
// and falls back to IGDB's numbers when it doesn't.

import { store, aggregate } from "../lib/store.js";

function uid() {
  return "rv_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(204).end();

  // ----- READ -----
  if (req.method === "GET") {
    const { gameId } = req.query || {};
    if (!gameId) return res.status(400).json({ error: "gameId is required." });
    const reviews = await store.list(gameId);
    return res.status(200).json({ reviews, aggregate: aggregate(reviews) });
  }

  // ----- WRITE -----
  if (req.method === "POST") {
    let body = req.body;
    if (typeof body === "string") {
      try { body = JSON.parse(body); } catch { body = {}; }
    }
    const {
      gameId, type, author, score, title, recommend,
      outlet, body: text, hoursPlayed, platform,
    } = body || {};

    // Validation
    if (!gameId) return res.status(400).json({ error: "gameId is required." });
    if (!["critic", "user"].includes(type))
      return res.status(400).json({ error: 'type must be "critic" or "user".' });
    if (typeof score !== "number" || score < 0 || score > 100)
      return res.status(400).json({ error: "score must be a number 0–100." });
    if (!author) return res.status(400).json({ error: "author is required." });

    const review = {
      id: uid(),
      gameId: String(gameId),
      type,                                   // "critic" | "user"
      author,
      outlet: outlet || null,                 // e.g. "IGN" for critics
      score: Math.round(score),               // 0–100
      title: title || "",
      body: text || "",
      recommend: ["yes", "no", "mixed"].includes(recommend) ? recommend : "mixed",
      hoursPlayed: hoursPlayed || null,
      platform: platform || null,
      createdAt: new Date().toISOString(),
    };

    await store.add(review);
    const reviews = await store.list(gameId);
    return res.status(201).json({ review, aggregate: aggregate(reviews) });
  }

  return res.status(405).json({ error: "Method not allowed." });
}
