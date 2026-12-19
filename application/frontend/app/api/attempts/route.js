import { randomUUID, timingSafeEqual } from "node:crypto";
import { exercises } from "../../../lib/exercises.js";
import { AssessmentError, assessMeaning, transcribe } from "../../../lib/models.js";
import { deviceCollection, findAttempt, listAttempts, saveAttempt, storageReady } from "../../../lib/store.js";

export const runtime = "nodejs";
export const maxDuration = 90;
const maxUpload = 3_900_000;
const reply = (body, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const validId = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
const numberWords = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];

function normalizeEnglish(value) {
  return value.toLowerCase()
    .replace(/\b[0-9](?::00)?\b/g, token => numberWords[Number(token[0])])
    .replace(/[^a-z0-9]/g, "");
}

function authorized(request, ...keys) {
  const received = request.headers.get("authorization");
  if (!received?.startsWith("Bearer ")) return false;
  const value = Buffer.from(received.slice(7));
  return keys.some(key => {
    if (!key) return false;
    const expected = Buffer.from(key);
    return expected.length === value.length && timingSafeEqual(expected, value);
  });
}

export async function GET(request) {
  if (!storageReady()) return reply({ mode: "preview", attempts: [] });
  if (!authorized(request, process.env.DASHBOARD_TOKEN)) return reply({ error: "Enter your dashboard access key." }, 401);
  try {
    return reply({ mode: "live", attempts: await listAttempts() });
  } catch {
    return reply({ error: "The attempt history is temporarily unavailable." }, 503);
  }
}

export async function POST(request) {
  if (!storageReady()) return reply({ error: "Connect a database before saving attempts." }, 503);
  if (!authorized(request, process.env.DASHBOARD_TOKEN, process.env.DEVICE_TOKEN)) return reply({ error: "Invalid access key." }, 401);
  if (Number(request.headers.get("content-length")) > maxUpload) return reply({ error: "Keep the total audio upload below 3.9 MB." }, 413);
  try {
    const header = request.headers.get("content-type") || "";
    const isAudio = header.startsWith("multipart/form-data");
    if (!isAudio && !header.startsWith("application/json")) return reply({ error: "Submit JSON text or multipart audio." }, 415);
    let data;
    try {
      data = isAudio ? Object.fromEntries(await request.formData()) : await request.json();
    } catch {
      return reply({ error: "Invalid attempt data." }, 400);
    }
    if (!data || typeof data !== "object") return reply({ error: "Invalid attempt data." }, 400);
    const exercise = exercises.find(item => item.id === data.exerciseId);
    if (!exercise && data.exerciseId !== "custom") return reply({ error: "Choose a valid practice prompt." }, 400);
    if (data.attemptId != null && !validId.test(data.attemptId)) return reply({ error: "A supplied attempt ID must be a UUID v4." }, 400);
    const id = data.attemptId || randomUUID();
    const previous = await findAttempt(id);
    if (previous) return reply({ attempt: previous });
    let english = exercise?.english || (typeof data.english === "string" ? data.english.trim() : "");
    if (!exercise && authorized(request, process.env.DEVICE_TOKEN)) {
      const controller = await (await deviceCollection()).findOne({
        _id: "controller", "job.id": id, "job.exerciseId": "custom",
        "job.status": { $in: ["recording", "processing"] }
      });
      if (!controller) return reply({ error: "No active recording request matches this attempt." }, 409);
      english = controller.job.english;
    }
    let answer;
    if (isAudio) {
      if (!(data.answerAudio instanceof File) || !data.answerAudio.size || (data.promptAudio != null && (!(data.promptAudio instanceof File) || !data.promptAudio.size))) {
        return reply({ error: "Attach the Arabic answer and, optionally, the English prompt audio." }, 400);
      }
      if (data.answerAudio.size + (data.promptAudio?.size || 0) > maxUpload) return reply({ error: "Keep the total audio upload below 3.9 MB." }, 413);
      [english, answer] = await Promise.all([
        data.promptAudio ? transcribe(data.promptAudio, "en") : english,
        transcribe(data.answerAudio, "ar")
      ]);
      if (exercise && data.promptAudio && normalizeEnglish(english) !== normalizeEnglish(exercise.english)) {
        return reply({ error: "The English recording did not match the selected exercise. Record the original prompt again." }, 422);
      }
    } else {
      answer = typeof data.answer === "string" ? data.answer.trim() : "";
      if (!answer || answer.length > 1500) return reply({ error: "Enter an Arabic answer of up to 1,500 characters." }, 400);
    }
    if (!english || english.length > 600 || !/[a-z]/i.test(english)) {
      return reply({ error: "Enter an English prompt of up to 600 characters." }, 422);
    }
    if (!/\p{Script=Arabic}/u.test(answer)) return reply({ error: "No Arabic text was detected. Enter or record the Arabic answer again." }, 422);
    const result = await assessMeaning(english, exercise?.arabic, answer);
    const attempt = await saveAttempt({
      id, createdAt: new Date().toISOString(), exerciseId: data.exerciseId, english, answer,
      input: isAudio ? "audio" : "text", ...result
    });
    return reply({ attempt }, 201);
  } catch (error) {
    if (error instanceof AssessmentError) return reply({ error: error.message }, error.status);
    return reply({ error: "The attempt could not be saved. Retry in a moment." }, 503);
  }
}
