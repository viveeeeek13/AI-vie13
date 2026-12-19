import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { stream } from "../frontend/src/chat.mjs";

test(
  "server validates roles and sends context to a simulated provider",
  { timeout: 15000 },
  async (t) => {
    let received;
    const mock = createServer(async (req, res) => {
      let body = "";
      for await (const chunk of req) body += chunk;
      received = JSON.parse(body);
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.end(
        'data: {"choices":[{"delta":{"content":"hello"}}]}\n\ndata: [DONE]\n\n',
      );
    });
    mock.listen(0, "127.0.0.1");
    await once(mock, "listening");
    const child = spawn(process.execPath, ["backEnd/dist/index.js"], {
      env: {
        PATH: process.env.PATH,
        PORT: "4219",
        OPENAI_API_KEY: "fake",
        OPENAI_BASE_URL: "http://127.0.0.1:" + mock.address().port + "/v1",
      },
    });
    t.after(() => {
      child.kill();
      mock.close();
    });
    for await (const chunk of child.stdout)
      if (chunk.toString().includes("Server is running")) break;
    const post = (history) =>
      fetch("http://127.0.0.1:4219/api/chat/stream", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          provider: "OpenAI",
          history,
          message: "follow up",
          sources: ["passage"],
        }),
      });
    assert.equal(
      (await post([{ role: "system", content: "test" }])).status,
      400,
    );
    const reply = await post([{ role: "user", content: "previous" }]);
    let answer = "";
    await stream(reply, (s) => (answer += s));
    assert.equal(answer, "hello");
    assert.equal(received.messages[1].content, "previous");
    assert.match(received.messages[2].content, /passage/);
  },
);
