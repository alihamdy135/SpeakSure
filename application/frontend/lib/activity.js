import { grades } from "./exercises.js";

const dayKey = date => [date.getFullYear(), date.getMonth() + 1, date.getDate()].join("-");
const emptyCounts = () => Object.fromEntries(grades.map(grade => [grade, 0]));

export function summarizeAttempts(attempts) {
  const totals = emptyCounts();
  let latest;
  for (const attempt of attempts) {
    totals[attempt.grade]++;
    const date = new Date(attempt.createdAt);
    if (!latest || date > latest) latest = date;
  }
  if (!latest) return { totals, days: [] };

  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(latest.getFullYear(), latest.getMonth(), latest.getDate() - 6 + index);
    return { key: dayKey(date), date, count: 0, grades: emptyCounts() };
  });
  const byDate = new Map(days.map(day => [day.key, day]));
  for (const attempt of attempts) {
    const day = byDate.get(dayKey(new Date(attempt.createdAt)));
    if (day) {
      day.count++;
      day.grades[attempt.grade]++;
    }
  }
  return { totals, days };
}
