import { exercises } from "../../../lib/exercises.js";

export function GET() {
  return Response.json({ exercises: exercises.map(({ id, english }) => ({ id, english })) });
}
