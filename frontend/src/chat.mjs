export const sample = {
  name: "ShiftLab notes.md",
  text: `ShiftLab compared four neural network training objectives in PyTorch. The team ran 80 fits across the UCI Adult and Wine Quality datasets with ten random seeds. The methods were pooled ERM, equal ERM, Group DRO and IRMv1.

Adult results: The baseline achieved 85.08% overall accuracy. Among female records its accuracy was 92.14%, but recall on positive cases was just 48.05%. Class imbalance can hide missed positives.

Wine results: IRMv1 improved worst-group accuracy by 0.36 percentage points over pooled training. The paired bootstrap interval ranged from -1.47 to +1.76 points and included zero.

Limitations: Both groups appeared in training and testing. The study used one split per dataset and did not establish performance in unseen populations. Neither robustness method clearly improved worst-group accuracy.`,
};
const stop = new Set(
  "a an and are as at by did do does for from how in is it of on or the to was were what which with".split(
    " ",
  ),
);
const tokens = (s) =>
  (s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter((w) => !stop.has(w));
export function search(doc, query) {
  if (!doc) return [];
  const parts = doc.text
    .split(/\n\s*\n/)
    .flatMap((p) => p.match(/[\s\S]{1,750}/gu) || [])
    .map((p) => p.trim())
    .filter(Boolean);
  const keys = [...new Set(tokens(query))];
  const rows = parts.map((text, i) => {
    const words = tokens(text),
      counts = new Map();
    for (const w of words) counts.set(w, (counts.get(w) || 0) + 1);
    return { text, part: i + 1, counts, len: words.length };
  });
  const n = rows.length,
    avg = rows.reduce((sum, r) => sum + r.len, 0) / n || 1;
  const frequencies = new Map();
  for (const row of rows)
    for (const term of row.counts.keys())
      frequencies.set(term, (frequencies.get(term) || 0) + 1);
  const idf = new Map(
    keys.map((k) => {
      const df = frequencies.get(k) || 0;
      return [k, Math.log(1 + (n - df + 0.5) / (df + 0.5))];
    }),
  );
  return rows
    .map(({ text, part, counts, len }) => ({
      text,
      part,
      score: [...counts.keys()].reduce((v, k) => {
        const f = counts.get(k) || 0;
        return (
          v +
          ((idf.get(k) || 0) * f * 2.2) /
            (f + 1.2 * (0.25 + (0.75 * len) / avg))
        );
      }, 0),
    }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
}
export function history(turns, provider) {
  return turns
    .filter((t) => t.complete && t.provider === provider)
    .slice(-5)
    .flatMap((t) => [
      { role: "user", content: t.question.slice(0, 4000) },
      { role: "assistant", content: t.answer.slice(0, 4000) },
    ]);
}
export async function stream(response, onText, onEvent = () => {}) {
  if (!response.ok)
    throw Error(
      (await response.json().catch(() => null))?.error ||
        "Service unavailable. Retry shortly.",
    );
  const reader = response.body.getReader(),
    decoder = new TextDecoder();
  let buffer = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      const lines = buffer.split("\n");
      buffer = done ? "" : lines.pop();
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (payload === "[DONE]") return;
        const data = JSON.parse(payload);
        if (data.error) throw Error(data.error);
        onEvent(data);
        if (typeof data.text === "string") onText(data.text);
      }
      if (done)
        throw Error("Stream interrupted. Retry to finish the response.");
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}
