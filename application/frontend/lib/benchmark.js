import count from "../models/count.json" with { type: "json" };
import completeness from "../models/completeness.json" with { type: "json" };

function counts(text) {
  const words = text.replace(/[\u064b-\u065f\u0670]/g, "").toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  const result = new Map();
  for (const word of words) result.set(word, (result.get(word) || 0) + 1);
  return { result, length: words.length };
}
export function predictBenchmark(kind, record) {
  let model, values;
  if (kind === "count") {
    model = count;
    const pattern = /^العدد المسجّل للفئة «([^»]+)» هو (\d+)\./u;
    const first = record.premise.match(pattern);
    const second = record.hypothesis.match(/^العدد المسجّل للفئة «([^»]+)» هو (\d+)\.$/u);
    if (!first || !second) throw new Error("Use the structured count benchmark statements.");
    values = [Number(first[1] === second[1]), Number(first[2] === second[2])];
  } else if (kind === "completeness") {
    model = completeness;
    const reference = counts(record.reference), answer = counts(record.answer);
    let common = 0;
    for (const [word, n] of reference.result) common += Math.min(n, answer.result.get(word) || 0);
    values = [common / Math.max(1, reference.length), common / Math.max(1, answer.length), answer.length / Math.max(1, reference.length)];
  } else throw new Error("Unknown benchmark model.");
  values = values.map(Math.fround);
  let node = 0;
  for (let i = 0; i < model.nodes.length; i++) {
    const entry = model.nodes[node];
    if (entry.feature < 0) return { grade: entry.label, scope: model.scope };
    node = values[entry.feature] <= entry.threshold ? entry.left : entry.right;
  }
  throw new Error("Invalid model tree.");
}
