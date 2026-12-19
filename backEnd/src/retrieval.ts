import path from "node:path";
import { Pool } from "pg";
export class Issue extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}
let encoder: Promise<any> | undefined;
async function createEncoder() {
  const { env, pipeline } = await import("@huggingface/transformers");
  env.allowRemoteModels = false;
  env.localModelPath = path.resolve(__dirname, "../models") + "/";
  return pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", {
    dtype: "q8",
    session_options: {
      intraOpNumThreads: 1,
      interOpNumThreads: 1,
      enableCpuMemArena: false,
    },
  });
}
export async function embed(text: string[]) {
  const model = await (encoder ??= createEncoder());
  const result = await model(text, { pooling: "mean", normalize: true });
  return result.tolist() as number[][];
}
export async function extract(file: Express.Multer.File) {
  const pages: string[] = [];
  if (/\.pdf$/i.test(file.originalname)) {
    try {
      const pdf = await import("pdfjs-dist/legacy/build/pdf.mjs");
      const task = pdf.getDocument({
        data: new Uint8Array(file.buffer),
        isEvalSupported: false,
        useSystemFonts: true,
      });
      try {
        const doc = await task.promise;
        if (doc.numPages > 80)
          throw new Issue("Choose a PDF of 80 pages or fewer.");
        for (let i = 1; i <= doc.numPages; i++) {
          const page = await doc.getPage(i);
          const content = await page.getTextContent();
          pages.push(
            content.items.map((it) => ("str" in it ? it.str : "")).join(" "),
          );
          page.cleanup();
        }
      } finally {
        await task.destroy();
      }
    } catch (err) {
      if (err instanceof Issue) throw err;
      throw new Issue("Could not read PDF. Use an unlocked, text-based PDF.");
    }
  } else if (/\.(md|txt)$/i.test(file.originalname))
    pages.push(file.buffer.toString("utf8"));
  else throw new Issue("Choose PDF, TXT or Markdown.");
  const chunks: { page: number; body: string }[] = [];
  for (const [i, raw] of pages.entries()) {
    const text = raw.replace(/\0/g, "").replace(/\s+/g, " ").trim();
    for (let start = 0; start < text.length; ) {
      let end = Math.min(start + 720, text.length);
      if (end < text.length) {
        const space = text.lastIndexOf(" ", end);
        if (space > start + 480) end = space;
      }
      chunks.push({ page: i + 1, body: text.slice(start, end) });
      if (chunks.length > 350)
        throw new Issue("Document too long. Split it into smaller files.");
      if (end === text.length) break;
      start = end - 100;
    }
  }
  if (!chunks.length)
    throw new Issue("No readable text. Scans need OCR before upload.");
  return { pages: pages.length, chunks };
}
export async function retrieve(
  db: Pool,
  owner: string,
  doc: string,
  query: string,
) {
  const [vector] = await embed([query]);
  const { rows } = await db.query(
    `SELECT d.id AS doc,d.name,c.page,c.seq,c.body AS text,
 round((1-(c.embedding <=> $3::vector))::numeric,3)::float AS similarity
 FROM chunks c JOIN documents d ON c.doc=d.id
 WHERE d.owner=$1 AND d.id=$2 ORDER BY c.embedding <=> $3::vector,c.seq LIMIT 8`,
    [owner, doc, JSON.stringify(vector)],
  );
  if (!rows.length) throw new Issue("Document unavailable.", 404);
  // Rerank shorter passages so a small local model can copy evidence precisely.
  const spans: {
    doc: string;
    name: string;
    page: number;
    seq: number;
    text: string;
  }[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    const sentences = r.text.split(/(?<=[.!?])\s+(?=[A-Z0-9])/);
    for (let i = 0; i < sentences.length; i++) {
      const text = sentences[i].trim();
      if (text.length < 12 || seen.has(text)) continue;
      seen.add(text);
      spans.push({ doc: r.doc, name: r.name, page: r.page, seq: r.seq, text });
    }
  }
  if (!spans.length) return rows.slice(0, 3);
  const candidates = spans.slice(0, 64);
  const vectors: number[][] = [];
  for (let i = 0; i < candidates.length; i += 4)
    vectors.push(
      ...(await embed(candidates.slice(i, i + 4).map((s) => s.text))),
    );
  const keywords = new Set(query.toLowerCase().match(/[a-z0-9]{4,}/g) || []);
  const ranked = candidates
    .map((s, i) => {
      const similarity = vectors[i].reduce((v, t, j) => v + t * vector[j], 0);
      const terms = new Set(s.text.toLowerCase().match(/[a-z0-9]{4,}/g) || []);
      const shared = [...keywords].filter((k) => terms.has(k)).length;
      return {
        ...s,
        similarity,
        rank: similarity + (0.25 * shared) / Math.max(1, keywords.size),
      };
    })
    .sort((a, b) => b.rank - a.rank);
  return ranked.slice(0, 3);
}
