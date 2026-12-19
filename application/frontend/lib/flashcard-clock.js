export const categories = {
  restaurant: "Restaurant",
  foods: "Foods",
  sports: "Sports",
  educational: "Education",
  bio: "Biology"
};
export const slotMs = 10000;
const cairoDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Africa/Cairo" });
export const flashcardDay = (time = Date.now()) => cairoDate.format(time);

export function cardForSlot(cards, slot) {
  const order = cards.slice();
  let seed = (Math.floor(slot / cards.length) + 1) >>> 0;
  for (let i = order.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = (seed >>> 8) % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order[slot % order.length];
}
