import { authorized } from "../../../lib/access.js";
import { AssessmentError, transcribe } from "../../../lib/models.js";

export const runtime = "nodejs";
export const maxDuration = 30;
const maxUpload = 3_900_000;

export async function POST(request) {
  if (!authorized(request, process.env.DASHBOARD_TOKEN)) {
    return Response.json({ error: "Invalid dashboard key." }, { status: 401 });
  }
  if (Number(request.headers.get("content-length")) > maxUpload) {
    return Response.json({ error: "Keep the recording below 3.9 MB." }, { status: 413 });
  }
  try {
    const audio = (await request.formData()).get("audio");
    if (!(audio instanceof File) || !audio.size || audio.size > maxUpload) {
      return Response.json({ error: "Send a recording smaller than 3.9 MB." }, { status: 422 });
    }
    return Response.json({ transcript: await transcribe(audio, "en") });
  } catch (error) {
    if (error instanceof AssessmentError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json({ error: "The English recording could not be read." }, { status: 400 });
  }
}
