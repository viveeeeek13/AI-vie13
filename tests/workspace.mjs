import assert from "node:assert/strict";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
const base = "http://127.0.0.1:5213/api/";
function client() {
  let cookie = "";
  const account = {
    email: randomUUID() + "@example.org",
    password: randomUUID(),
  };
  async function call(
    route,
    data,
    status = 200,
    method = data ? "POST" : "GET",
  ) {
    const form = data instanceof FormData;
    const res = await fetch(base + route, {
      method,
      headers: {
        cookie,
        ...(form ? {} : { "Content-Type": "application/json" }),
      },
      body: form ? data : data ? JSON.stringify(data) : undefined,
    });
    if (res.headers.get("set-cookie"))
      cookie = res.headers.get("set-cookie").split(";")[0];
    if (res.status !== status)
      throw Error(
        route + " " + res.status + " " + (await res.text()).slice(0, 110),
      );
    if (route !== "ask" || status !== 200) return res.json();
    const events = (await res.text())
      .split("\n")
      .filter((l) => l.startsWith("data: ") && !l.includes("[DONE]"))
      .map((l) => JSON.parse(l.slice(6)));
    if (events.at(-1).error) throw Error(events.at(-1).error);
    return {
      sources: events[0].sources,
      chat: events.at(-1).chat,
      answer: events.map((e) => e.text || "").join(""),
    };
  }
  return { account, call };
}
const a = client(),
  b = client();
await a.call("home", null, 401);
for (const c of [a, b]) await c.call("register", c.account);
const f = new FormData();
f.append("file", new Blob([fs.readFileSync(process.argv[2])]), "ShiftLab.pdf");
const doc = await a.call("docs", f);
console.log("Indexed", doc.pages, "pages", doc.count, "chunks");
assert.equal(doc.pages, 4);
const question = "How many neural networks were trained in the study?";
const ask = { question, doc: doc.id, provider: "Search" };
await b.call("ask", ask, 404);
const result = await a.call("ask", ask);
console.log(
  "pages",
  result.sources.map((s) => s.page),
);
assert.ok(result.sources.some((s) => s.text.includes("80 neural networks")));
await b.call("chats/" + result.chat, null, 404);
await b.call("chats/" + result.chat, null, 404, "DELETE");
await b.call("docs/" + doc.id, null, 404, "DELETE");
const generated = await a.call("ask", {
  ...ask,
  provider: "Gemma",
  chat: result.chat,
});
console.log("Answer", generated.answer.slice(0, 280));
assert.match(generated.answer, /\b80\b|eighty/i);
await a.call("logout", {});
await a.call("home", null, 401);
await a.call("login", a.account);
const saved = await a.call("chats/" + result.chat);
assert.equal(saved.length, 2);
assert.equal(saved[1].answer, generated.answer);
await a.call("chats/" + result.chat, null, 200, "DELETE");
await a.call("docs/" + doc.id, null, 200, "DELETE");
assert.equal((await a.call("home")).docs.length, 0);
console.log("PASS");
