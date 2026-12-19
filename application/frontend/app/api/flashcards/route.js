import { randomUUID, randomInt } from "node:crypto";
import { authorized } from "../../../lib/access.js";
import { categories, flashcardDay } from "../../../lib/flashcard-clock.js";
import { generateFlashcards, AssessmentError } from "../../../lib/models.js";
import { flashcardCollection, latestFlashcardMistake } from "../../../lib/store.js";

export const runtime = "nodejs";
export const maxDuration = 45;
const reply = (body, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const dashboard = request => authorized(request, process.env.DASHBOARD_TOKEN);

async function deck(collection, day, category) {
  const id = day + ":" + category;
  const existing = await collection.findOne({ _id: id });
  if (existing?.schemaVersion === 3 && Array.isArray(existing.cards) && existing.cards.length === 10) return existing.cards;
  if (existing?.cards || existing?.schemaVersion) {
    // Remove a stale/incomplete deck so it can be regenerated under the normal lease.
    await collection.updateOne({ _id: id, ...(existing.cards ? { cards: existing.cards } : {}), ...(existing.schemaVersion ? { schemaVersion: existing.schemaVersion } : {}) }, { $unset: { cards: "", schemaVersion: "" } });
  }
  const lease = randomUUID();
  try {
    const owner = await collection.findOneAndUpdate(
      { _id: id, cards: { $exists: false }, $or: [{ leaseUntil: { $exists: false } }, { leaseUntil: { $lt: new Date() } }] },
      { $set: { lease, leaseUntil: new Date(Date.now() + 60000) } },
      { upsert: true, returnDocument: "after" }
    );
    if (owner?.lease !== lease) return null;
  } catch (error) {
    if (error.code !== 11000) throw error;
    return (await collection.findOne({ _id: id }))?.cards ?? null;
  }
  try {
    const cards = await generateFlashcards(categories[category], await latestFlashcardMistake());
    for (let i = cards.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    await collection.updateOne({ _id: id, lease }, { $set: { cards, schemaVersion: 3 }, $unset: { lease: "", leaseUntil: "" } });
    return cards;
  } catch (error) {
    await collection.deleteOne({ _id: id, lease });
    throw error;
  }
}

export async function GET(request) {
  if (!dashboard(request) && !authorized(request, process.env.DEVICE_TOKEN)) return reply({ error: "Invalid access key." }, 401);
  try {
    const collection = await flashcardCollection();
    const day = flashcardDay();
    const settings = await collection.findOne({ _id: "settings" });
    const category = settings?.category ?? null;
    const cards = category ? await deck(collection, day, category) : null;
    return reply({ day, category, cards, serverTime: Date.now() });
  } catch (error) {
    return reply({ error: error instanceof AssessmentError ? error.message : "Daily flashcards are temporarily unavailable." }, 503);
  }
}

export async function PUT(request) {
  if (!dashboard(request)) return reply({ error: "Invalid dashboard access key." }, 401);
  const data = await request.json().catch(() => null);
  if (typeof data?.category !== "string" || !Object.hasOwn(categories, data.category)) {
    return reply({ error: "Choose one of the five topics." }, 400);
  }
  try {
    const collection = await flashcardCollection();
    await collection.updateOne({ _id: "settings" }, { $set: { category: data.category } }, { upsert: true });
    return reply({ category: data.category });
  } catch {
    return reply({ error: "The topic could not be saved." }, 503);
  }
}
