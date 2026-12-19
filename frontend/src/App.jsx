import { useState, useEffect, useRef } from "react";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import {
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  Copy,
  Download,
  FileText,
  Paperclip,
  Plus,
  RotateCcw,
  Square,
  Waves,
  X,
} from "lucide-react";
import { sample, search, history, stream } from "./chat.mjs";

const api = (import.meta.env.VITE_API_URL || "http://localhost:3000").replace(
  /\/$/,
  "",
);
const LOCAL = "Local search";
const prompts = [
  "What did ShiftLab compare?",
  "How high was Adult accuracy?",
  "What were the study limitations?",
];
const iconProps = { size: 17, strokeWidth: 1.8 };

export default function App() {
  const [providers, setProviders] = useState([]);
  const [status, setStatus] = useState("Checking server");
  const [provider, setProvider] = useState(LOCAL);
  const [doc, setDoc] = useState(sample);
  const [turns, setTurns] = useState([]);
  const [question, setQuestion] = useState("");
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [reset, setReset] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const controller = useRef(null),
    end = useRef(null),
    file = useRef(null);
  useEffect(() => {
    const abort = new AbortController();
    fetch(api + "/", {
      signal: AbortSignal.any([abort.signal, AbortSignal.timeout(45000)]),
    })
      .then((r) => r.json())
      .then((d) => {
        const available = ["Groq", "Gemini", "OpenAI"].filter(
          (k) =>
            d[
              k === "OpenAI"
                ? "openAIConfigured"
                : k.toLowerCase() + "Configured"
            ],
        );
        setProviders(available);
        setProvider((old) => (available.includes(old) ? old : LOCAL));
        setStatus(
          available.length
            ? available.length + " providers available"
            : "Local only · no keys",
        );
      })
      .catch(() => {
        if (!abort.signal.aborted) setStatus("Server offline");
      });
    return () => abort.abort();
  }, [refresh]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [turns]);
  function start() {
    setTurns([]);
    setQuestion("");
    setDoc(null);
    setNotice("");
    setReset(false);
  }
  async function attach(e) {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    if (!/\.(md|txt)$/i.test(f.name) || f.size > 512000)
      return setNotice("Choose a .txt or .md file up to 500 KB.");
    try {
      const text = await f.text();
      if (!text.trim()) throw Error();
      setDoc({ name: f.name, text });
      setNotice("");
      setProvider(LOCAL);
    } catch {
      setNotice("Could not read this file. Choose a nonempty text document.");
    }
  }
  async function send(value, base = turns) {
    const q = value.trim();
    if (!q || controller.current) return;
    if (provider === LOCAL && !doc)
      return setNotice("Attach notes or load the example first.");
    const refs = search(doc, q);
    const turn = {
      question: q,
      answer: "",
      refs,
      name: doc?.name,
      provider,
      complete: false,
    };
    const update = (patch) => setTurns([...base, { ...turn, ...patch }]);
    setQuestion("");
    setNotice("");
    setReset(false);
    if (doc && !refs.length)
      return update({
        answer:
          "No matching passages. Try a keyword that appears in the document.",
      });
    if (provider === LOCAL) return update({ answer: "", complete: true });
    const abort = new AbortController();
    controller.current = abort;
    setPending(true);
    update({});
    let answer = "";
    try {
      const res = await fetch(api + "/api/chat/stream", {
        method: "POST",
        signal: AbortSignal.any([abort.signal, AbortSignal.timeout(90000)]),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: q,
          provider,
          history: history(base, provider),
          sources: refs.map((r) => r.text),
        }),
      });
      await stream(res, (t) => {
        answer += t;
        update({ answer });
      });
      if (!answer) throw Error("No text returned. Try again.");
      update({ answer, complete: true });
    } catch (e) {
      update({ answer, error: abort.signal.aborted ? "Stopped." : e.message });
    } finally {
      controller.current = null;
      setPending(false);
    }
  }
  function download() {
    const text = turns
      .map((t) =>
        [
          "## " + t.question,
          t.provider,
          t.answer,
          t.error,
          ...t.refs.map(
            (s, i) =>
              "[" +
              (i + 1) +
              "] " +
              t.name +
              " / passage " +
              s.part +
              "\n" +
              s.text,
          ),
        ]
          .filter(Boolean)
          .join("\n\n"),
      )
      .join("\n\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
    a.download = "ai-vie13.md";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  async function copy(t) {
    try {
      await navigator.clipboard.writeText(
        t.answer || t.refs.map((r) => r.text).join("\n\n"),
      );
      setNotice("Copied.");
    } catch {
      setNotice("Clipboard blocked. Select the text to copy it.");
    }
  }
  return (
    <main>
      <header>
        <b>
          <Waves /> AI-Vie13
        </b>
        <span className="spacer" />
        <button
          title="Check server again"
          onClick={() => setRefresh(refresh + 1)}
        >
          <RotateCcw {...iconProps} />
          <span className="desktop">{status}</span>
        </button>
        <button
          aria-label="Export Markdown"
          disabled={!turns.length || pending}
          onClick={download}
        >
          <Download {...iconProps} />
        </button>
        <button
          disabled={pending}
          onClick={() => (turns.length ? setReset(true) : start())}
        >
          <Plus {...iconProps} />
          New chat
        </button>
      </header>
      <div className="feed">
        <div className="column">
          {reset && (
            <div className="confirm">
              Clear this chat? <button onClick={start}>Clear</button>
              <button onClick={() => setReset(false)}>Cancel</button>
            </div>
          )}
          {!turns.length && (
            <section>
              <span className="mark">
                <Waves size={36} />
              </span>
              <h1>
                {provider === LOCAL
                  ? "Explore your notes."
                  : "What are you working on?"}
              </h1>
              <p>
                {provider === LOCAL
                  ? "Find passages in a document without sending it to a server."
                  : doc
                    ? "Ask a question using the attached notes, or remove them for general chat."
                    : "Ask a question or attach notes to ground your answer."}
              </p>
              {doc === sample ? (
                <div className="cards">
                  {prompts.map((p) => (
                    <button key={p} onClick={() => setQuestion(p)}>
                      {p}
                      <ArrowUpRight {...iconProps} />
                    </button>
                  ))}
                </div>
              ) : (
                !doc && (
                  <button onClick={() => setDoc(sample)}>
                    <BookOpen {...iconProps} />
                    Load ShiftLab example
                  </button>
                )
              )}
            </section>
          )}
          {turns.map((t, i) => (
            <article key={i}>
              <div className="question">{t.question}</div>
              <h3>
                <Waves size={20} />
                {t.provider}
              </h3>
              {t.answer && (
                <Markdown
                  remarkPlugins={[gfm]}
                  skipHtml
                  disallowedElements={["img"]}
                >
                  {t.answer}
                </Markdown>
              )}
              {pending && i === turns.length - 1 && !t.answer && (
                <p role="status">Waiting for response…</p>
              )}
              {t.error && <div role="alert">{t.error}</div>}
              {t.refs.length > 0 && (
                <details open={t.provider === LOCAL}>
                  <summary>
                    {t.refs.length} matching passages · {t.name}
                  </summary>
                  {t.refs.map((r, j) => (
                    <blockquote key={r.part}>
                      <small>
                        [{j + 1}] PASSAGE {r.part}
                      </small>
                      {r.text}
                    </blockquote>
                  ))}
                </details>
              )}
              <div className="actions">
                <button disabled={pending} onClick={() => copy(t)}>
                  <Copy {...iconProps} />
                  Copy
                </button>
                {i === turns.length - 1 && t.provider !== LOCAL && (
                  <button
                    disabled={pending}
                    onClick={() => send(t.question, turns.slice(0, -1))}
                  >
                    <RotateCcw {...iconProps} />
                    Retry
                  </button>
                )}
              </div>
            </article>
          ))}
          <div ref={end} />
        </div>
      </div>
      <footer className="column">
        {notice && <div role="status">{notice}</div>}
        <div className="composer">
          {doc && (
            <button
              className="file"
              disabled={pending}
              aria-label={"Remove " + doc.name}
              onClick={() => {
                setDoc(null);
                setNotice("");
              }}
            >
              <FileText {...iconProps} />
              <span>{doc.name}</span>
              <X size={14} />
            </button>
          )}
          <textarea
            aria-label="Question"
            maxLength={6000}
            rows="2"
            placeholder={
              provider === LOCAL ? "Search for a topic…" : "Ask AI-Vie13…"
            }
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                send(question);
              }
            }}
          />
          <div className="tools">
            <input
              type="file"
              hidden
              ref={file}
              accept=".txt,.md"
              onChange={attach}
            />
            <button
              disabled={pending}
              aria-label="Attach text or Markdown"
              title="Attach .txt or .md up to 500 KB"
              onClick={() => file.current.click()}
            >
              <Paperclip {...iconProps} />
            </button>
            <select
              disabled={pending}
              aria-label="Provider"
              value={provider}
              onChange={(e) => {
                setProvider(e.target.value);
                setNotice("");
              }}
            >
              {[LOCAL, ...providers].map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
            <span className="spacer" />
            {pending ? (
              <button
                className="send"
                aria-label="Stop"
                onClick={() => controller.current.abort()}
              >
                <Square size={15} />
              </button>
            ) : (
              <button
                aria-label="Send"
                className="send"
                disabled={!question.trim()}
                onClick={() => send(question)}
              >
                <ArrowUp size={21} />
              </button>
            )}
          </div>
        </div>
        <p>
          {provider === LOCAL
            ? "Keyword search only · Files stay in this tab · TXT or Markdown up to 500 KB"
            : provider +
              " receives your prompt, matching excerpts and up to five prior exchanges with this provider."}
        </p>
      </footer>
    </main>
  );
}
