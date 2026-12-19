import test from "node:test";
import assert from "node:assert/strict";
import { history, search, stream, sample } from "../frontend/src/chat.mjs";

test("ranks matching passages and preserves original passage numbers", () => {
  assert.equal(search(sample, "Adult accuracy")[0].part, 2);
  assert.deepEqual(search(sample, "unrelated"), []);
  assert.equal(search({ text: "first\n\nनमस्ते दुनिया" }, "दुनिया")[0].part, 2);
});
test("scopes history to completed turns on the selected provider", () => {
  const turn = { provider: "Groq", question: "Q", answer: "A", complete: true };
  assert.deepEqual(
    history(
      [turn, { ...turn, complete: false }, { ...turn, provider: "OpenAI" }],
      "Groq",
    ),
    [
      { role: "user", content: "Q" },
      { role: "assistant", content: "A" },
    ],
  );
  assert.equal(history(Array(8).fill(turn), "Groq").length, 10);
});
test("handles split UTF-8 and final event without newline", async () => {
  const bytes = new TextEncoder().encode(
    'data: {"text":"📚"}\r\n\r\ndata: [DONE]',
  );
  const chunks = new ReadableStream({
    start(c) {
      for (const b of bytes) c.enqueue(Uint8Array.of(b));
      c.close();
    },
  });
  let output = "";
  await stream(new Response(chunks), (s) => (output += s));
  assert.equal(output, "📚");
});
test("surfaces provider errors and truncated streams", async () => {
  await assert.rejects(
    stream(new Response('data: {"error":"quota"}\n'), () => {}),
    /quota/,
  );
  await assert.rejects(
    stream(new Response('data: {"text":"partial"}\n'), () => {}),
    /interrupted/,
  );
});

test("stream forwards sources and saved chat IDs before finishing", async () => {
  const events = [];
  await stream(
    new Response(
      'data: {"sources":[{"page":1}]}\n\ndata: {"chat":"saved"}\n\ndata: [DONE]\n',
    ),
    () => {},
    (d) => events.push(d),
  );
  assert.deepEqual(events, [{ sources: [{ page: 1 }] }, { chat: "saved" }]);
});
