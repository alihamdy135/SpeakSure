import { timingSafeEqual } from "node:crypto";
import { predictBenchmark } from "../../../../lib/benchmark.js";
export const runtime = "nodejs";
export async function POST(request, { params }) {
  const key = process.env.GRADER_API_KEY;
  const expected = Buffer.from("Bearer " + (key || ""));
  const received = Buffer.from(request.headers.get("authorization") || "");
  if (!key || expected.length !== received.length || !timingSafeEqual(expected, received))
    return Response.json({ error: "Invalid model access key." }, { status: 401 });
  const { kind } = await params;
  if (!["count", "completeness"].includes(kind)) return Response.json({ error: "Not found." }, { status: 404 });
  if (Number(request.headers.get("content-length")) > 20000) return Response.json({ error: "Request too large." }, { status: 413 });
  try {
    const raw = await request.text();
    if (raw.length > 20000) return Response.json({ error: "Request too large." }, { status: 413 });
    const body = JSON.parse(raw);
    const fields = kind === "count" ? ["premise", "hypothesis"] : ["reference", "answer"];
    if (!fields.every(key => typeof body[key] === "string" && body[key].trim() && body[key].length <= 2000)) throw new Error();
    return Response.json(predictBenchmark(kind, body));
  } catch { return Response.json({ error: "Provide the required benchmark text fields." }, { status: 422 }); }
}
