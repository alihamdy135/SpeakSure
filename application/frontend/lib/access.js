import { timingSafeEqual } from "node:crypto";
export function authorized(request, key) {
  if (!key) return false;
  const a = Buffer.from(request.headers.get("authorization") || "");
  const b = Buffer.from("Bearer " + key);
  return a.length === b.length && timingSafeEqual(a, b);
}
