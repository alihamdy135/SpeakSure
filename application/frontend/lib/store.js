import { MongoClient } from "mongodb";

let databasePromise;
let database;
async function collection() {
  if (!process.env.MONGODB_URI) throw new Error("MongoDB is not configured.");
  if (!databasePromise) {
    const client = new MongoClient(process.env.MONGODB_URI, {
      maxPoolSize: 3, serverSelectionTimeoutMS: 8000, connectTimeoutMS: 8000,
      socketTimeoutMS: 15000, waitQueueTimeoutMS: 5000
    });
    databasePromise = (async () => {
      try {
        await client.connect();
        database = client.db(process.env.MONGODB_DB || "speaksure");
        const attempts = database.collection("attempts");
        await attempts.createIndex({ createdAt: -1, _id: -1 });
        return attempts;
      } catch (error) {
        await client.close().catch(() => {});
        databasePromise = undefined;
        throw error;
      }
    })();
  }
  return databasePromise;
}
export const storageReady = () => Boolean(process.env.MONGODB_URI);
export async function listAttempts() {
  const rows = await (await collection()).find({}, { projection: { payload: 1 } })
    .sort({ createdAt: -1, _id: -1 }).limit(200).toArray();
  return rows.map(row => row.payload);
}
export async function findAttempt(id) {
  return (await (await collection()).findOne({ _id: id }))?.payload;
}
export async function saveAttempt(attempt) {
  const attempts = await collection();
  try {
    await attempts.updateOne({ _id: attempt.id }, {
      $setOnInsert: { createdAt: new Date(attempt.createdAt), payload: attempt }
    }, { upsert: true });
  } catch (error) {
    // Concurrent retries of the same UUID resolve to the original saved attempt.
    if (error.code !== 11000) throw error;
  }
  return findAttempt(attempt.id);
}

export async function deviceCollection() {
  await collection();
  return database.collection("devices");
}

export async function flashcardCollection() {
  await collection();
  return database.collection("flashcards");
}

export async function latestFlashcardMistake() {
  const row = await (await collection()).findOne({
    "payload.grade": { $in: ["incorrect", "partially_correct"] },
    "payload.english": { $type: "string" },
    "payload.answer": { $type: "string" }
  }, { sort: { createdAt: -1 }, projection: { payload: 1 } });
  if (!row) return null;
  const { english, answer, correction, feedback } = row.payload;
  return { english, answer, correction, feedback };
}
