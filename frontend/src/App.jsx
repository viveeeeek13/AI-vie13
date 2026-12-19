import { useState, useEffect, useRef } from "react";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import {
  ArrowUp,
  BookOpen,
  Copy,
  Download,
  FileText,
  Plus,
  RotateCcw,
  Square,
  Waves,
  Mic,
  Trash2,
  LogOut,
  Menu,
  X,
  MessageCircle,
  Upload,
  ChevronRight,
} from "lucide-react";
import { stream, sample } from "./chat.mjs";
import "./App.css";
const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
async function api(path, data, method = data ? "POST" : "GET") {
  const form = data instanceof FormData;
  const r = await fetch("/api/" + path, {
    method,
    headers: form ? {} : { "Content-Type": "application/json" },
    body: form ? data : JSON.stringify(data),
  });
  if (r.status === 401 && path !== "login" && path !== "home")
    location.reload();
  const result = await r.json();
  if (!r.ok) throw Error(result.error);
  return result;
}
function Brand() {
  return (
    <b className="brand">
      <Waves /> AI-Vie13
    </b>
  );
}
function Gate({ onLogin }) {
  const [register, change] = useState(true),
    [busy, wait] = useState(false),
    [error, warn] = useState("");
  async function login(e) {
    e.preventDefault();
    wait(true);
    try {
      await api(
        register ? "register" : "login",
        Object.fromEntries(new FormData(e.target)),
      );
      onLogin(await api("home"));
    } catch (err) {
      warn(err.message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="gate">
      <div className="intro">
        <Brand />
        <div>
          <small>PERSONAL RESEARCH WORKSPACE</small>
          <h1>
            Ask your papers.
            <br />
            <em>Check the evidence.</em>
          </h1>
          <p>
            Search PDFs by meaning, ask follow-up questions and trace answers
            back to the page.
          </p>
        </div>
        <span>
          AI-Vie13 Advanced &nbsp; / &nbsp; MiniLM &nbsp; / &nbsp; pgvector
        </span>
      </div>
      <form onSubmit={login}>
        <h2>{register ? "Create your workspace" : "Welcome back"}</h2>
        <p>
          Use sample documents only. Chats and extracted text are stored on the
          server. AI answers send excerpts to the selected provider.
        </p>
        <button
          className="primary"
          type="button"
          disabled={busy}
          onClick={async () => {
            wait(true);
            try {
              await api("guest", {});
              onLogin(await api("home"));
            } catch (e) {
              warn(e.message);
            } finally {
              wait(false);
            }
          }}
        >
          Try as guest · 24 hours <ChevronRight />
        </button>
        <label>
          Email
          <input
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder="you@example.com"
          />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            autoComplete={register ? "new-password" : "current-password"}
            minLength="10"
            maxLength="128"
            required
            placeholder="10 or more characters"
          />
        </label>
        <div role="alert">{error}</div>
        <button className="primary" disabled={busy}>
          {busy ? "Please wait…" : register ? "Create account" : "Sign in"}
          <ChevronRight />
        </button>
        <button
          className="plain"
          type="button"
          onClick={() => {
            change(!register);
            warn("");
          }}
        >
          {register ? "Already registered? Sign in" : "Create an account"}
        </button>
      </form>
    </div>
  );
}
export default function App() {
  const [home, setHome] = useState(),
    [fail, setFail] = useState("");
  useEffect(() => {
    api("home")
      .then(setHome)
      .catch((e) => {
        if (e.message === "Sign in to continue.") setHome(null);
        else
          setFail("The service may be waking up. Please refresh in a moment.");
      });
  }, []);
  if (home === undefined)
    return <section>{fail || "Opening workspace…"}</section>;
  return home ? (
    <Workspace home={home} setHome={setHome} />
  ) : (
    <Gate onLogin={setHome} />
  );
}
function Workspace({ home, setHome }) {
  const [doc, setDoc] = useState(""),
    [chat, setChat] = useState(""),
    [turns, setTurns] = useState([]),
    [question, setQ] = useState(""),
    [mode, setMode] = useState(home.providers[0] || "Search");
  const [busy, setBusy] = useState(""),
    [notice, warn] = useState(""),
    [drawer, show] = useState(false),
    [listening, listen] = useState(false);
  const abort = useRef(),
    upload = useRef(),
    end = useRef(),
    voice = useRef();
  const selected = home.docs.find((d) => d.id === doc);
  const locked = !!busy || listening;
  const refresh = async () => setHome(await api("home"));
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [turns]);
  useEffect(() => () => voice.current?.abort(), []);
  async function run(label, fn) {
    if (locked) return;
    setBusy(label);
    warn("");
    try {
      await fn();
    } catch (e) {
      warn(e.message);
    } finally {
      setBusy("");
    }
  }
  function reset(id = "") {
    setDoc(id);
    setTurns([]);
    setQ("");
    setChat("");
    show(false);
    warn("");
  }
  function attach(file) {
    if (!file) return;
    run("Indexing document…", async () => {
      const form = new FormData();
      form.append("file", file);
      const indexed = await api("docs", form);
      await refresh();
      reset(indexed.id);
      warn(
        "Indexed " +
          indexed.pages +
          " page(s) in " +
          indexed.count +
          " passages.",
      );
    });
  }
  function open(id) {
    run("Opening chat…", async () => {
      const saved = await api("chats/" + id);
      const last = saved.at(-1);
      reset(home.docs.find((d) => d.id === last.sources[0]?.doc)?.id || "");
      setChat(id);
      setTurns(saved);
      setMode(
        home.providers.includes(last.provider) || last.provider === "Search"
          ? last.provider
          : home.providers[0] || "Search",
      );
    });
  }
  function remove(type, id) {
    if (
      !confirm(
        type === "docs"
          ? "Delete this document and its vectors? Saved chat excerpts remain until you delete those chats."
          : "Delete this conversation permanently?",
      )
    )
      return;
    run("Deleting…", async () => {
      await api(type + "/" + id, undefined, "DELETE");
      if (id === chat || id === doc) reset();
      await refresh();
    });
  }
  async function send(text) {
    const q = text.trim();
    if (!q || locked) return;
    if (mode === "Search" && !doc)
      return warn("Choose a document before searching.");
    const ctl = new AbortController();
    abort.current = ctl;
    const base = turns.filter((t) => !t.error);
    let answer = "",
      sources = [],
      id;
    const update = (error) =>
      setTurns([
        ...base,
        { question: q, provider: mode, answer, sources, error },
      ]);
    setBusy("Generating…");
    warn("");
    setQ("");
    update();
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        signal: ctl.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat, doc, question: q, provider: mode }),
      });
      if (res.status === 401) return location.reload();
      await stream(
        res,
        (s) => {
          answer += s;
          update();
        },
        (e) => {
          if (e.sources) {
            sources = e.sources;
            update();
          }
          if (e.chat) id = e.chat;
        },
      );
      if (!id) throw Error("Chat was not saved.");
      setChat(id);
      await refresh().catch(() => warn("Refresh to update the sidebar."));
    } catch (e) {
      update(ctl.signal.aborted ? "Stopped." : e.message);
    } finally {
      abort.current = null;
      setBusy("");
    }
  }
  function dictate() {
    if (listening) return voice.current?.stop();
    if (!Speech)
      return warn(
        "Speech recognition unavailable here. Use Chrome with microphone access.",
      );
    if (
      !confirm(
        "Start dictation? Your browser may send audio to its speech service. Review the transcript before sending.",
      )
    )
      return;
    try {
      const recognizer = new Speech();
      voice.current = recognizer;
      recognizer.lang = navigator.language || "en-IN";
      recognizer.onresult = (e) =>
        setQ((q) =>
          (q + " " + e.results[0][0].transcript).trim().slice(0, 4000),
        );
      recognizer.onerror = (e) => {
        warn("Dictation unavailable: " + e.error);
        listen(false);
      };
      recognizer.onend = () => listen(false);
      warn("");
      listen(true);
      recognizer.start();
    } catch {
      listen(false);
      warn("Could not start the microphone.");
    }
  }
  function download() {
    const data = turns
      .map((t) =>
        [
          "## " + t.question,
          t.provider,
          t.answer,
          ...t.sources.map(
            (s, i) =>
              "[" + (i + 1) + "] " + s.name + " p. " + s.page + "\n" + s.text,
          ),
        ].join("\n\n"),
      )
      .join("\n\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([data], { type: "text/markdown" }));
    a.download = "AI-Vie13.md";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <div className="layout">
      {drawer && (
        <button
          aria-label="Close panel"
          className="shade"
          onClick={() => show(false)}
        />
      )}
      <aside className={drawer ? "open" : ""}>
        <div className="tools">
          <Brand />
          <span className="spacer" />
          <button className="mobile" onClick={() => show(false)}>
            <X />
          </button>
        </div>
        <button className="primary" disabled={locked} onClick={() => reset()}>
          <Plus />
          New chat
        </button>
        <div className="library">
          <small>DOCUMENTS</small>
          <input
            hidden
            type="file"
            accept=".pdf,.txt,.md"
            ref={upload}
            onChange={(e) => {
              attach(e.target.files[0]);
              e.target.value = "";
            }}
          />
          <button
            disabled={locked}
            className="add"
            onClick={() => upload.current.click()}
          >
            <Upload />
            Upload file
          </button>
          <p>PDF, TXT or Markdown · 8 MB max</p>
          {home.docs.map((d) => (
            <div
              className={"item " + (d.id === doc ? "active" : "")}
              key={d.id}
            >
              <button
                title={d.name}
                disabled={locked}
                onClick={() => reset(d.id)}
              >
                <FileText />
                <span>{d.name}</span>
              </button>
              <button
                aria-label={"Delete " + d.name}
                disabled={locked}
                onClick={() => remove("docs", d.id)}
              >
                <Trash2 />
              </button>
            </div>
          ))}
          <small>RECENT CHATS</small>
          {!home.chats.length && <p>Saved chats will appear here.</p>}
          {home.chats.map((t) => (
            <div
              className={"item " + (t.id === chat ? "active" : "")}
              key={t.id}
            >
              <button
                title={t.title}
                disabled={locked}
                onClick={() => open(t.id)}
              >
                <MessageCircle />
                <span>{t.title}</span>
              </button>
              <button
                aria-label={"Delete chat " + t.title}
                disabled={locked}
                onClick={() => remove("chats", t.id)}
              >
                <Trash2 />
              </button>
            </div>
          ))}
        </div>
        <div className="item">
          <span>{home.email}</span>
          <button
            aria-label="Sign out"
            disabled={locked}
            onClick={() =>
              run("Signing out", async () => {
                await api("logout", {});
                setHome(null);
              })
            }
          >
            <LogOut />
          </button>
        </div>
      </aside>
      <main>
        <header>
          <button
            className="mobile"
            aria-label="Library"
            onClick={() => show(true)}
          >
            <Menu />
          </button>
          <span className="topic">{selected?.name || "General chat"}</span>
          <span className="spacer" />
          <button
            aria-label="Export Markdown"
            onClick={download}
            disabled={!turns.length || locked}
          >
            <Download />
          </button>
        </header>
        <div className="feed">
          <div className="column">
            {!turns.length && (
              <section>
                <span className="mark">
                  <BookOpen size={32} />
                </span>
                <h1>
                  {selected
                    ? "Ask about this document."
                    : "What are you exploring?"}
                </h1>
                <p>
                  {selected
                    ? selected.pages +
                      " page(s) indexed · Answers include ranked excerpts."
                    : "Start a conversation or search a document with AI."}
                </p>
                {!selected ? (
                  <div className="choices">
                    <button
                      disabled={locked}
                      onClick={() => upload.current.click()}
                    >
                      <Upload />
                      Upload document
                    </button>
                    <button
                      disabled={locked}
                      onClick={() =>
                        attach(new File([sample.text], [sample.name]))
                      }
                    >
                      Try ShiftLab notes
                    </button>
                  </div>
                ) : (
                  <button onClick={() => setQ("What are the main findings?")}>
                    What are the main findings?
                  </button>
                )}
              </section>
            )}
            {turns.map((t, i) => (
              <article key={i}>
                <div className="question">{t.question}</div>
                <h3>
                  <Waves />
                  {t.provider}
                </h3>
                <Markdown
                  remarkPlugins={[gfm]}
                  skipHtml
                  disallowedElements={["img"]}
                >
                  {t.answer}
                </Markdown>
                {!t.answer && !t.error && <p>Reading…</p>}
                {t.sources.length > 0 && (
                  <details open>
                    <summary>Sources · {t.sources.length}</summary>
                    {t.sources.map((s, j) => (
                      <blockquote key={j}>
                        <small>
                          [{j + 1}] {s.name} · PAGE {s.page}
                        </small>
                        {s.text}
                      </blockquote>
                    ))}
                  </details>
                )}
                {t.error && <div role="alert">{t.error}</div>}
                <div className="actions">
                  <button
                    disabled={locked}
                    onClick={() =>
                      navigator.clipboard.writeText(t.answer).then(
                        () => warn("Copied."),
                        () => warn("Copy blocked."),
                      )
                    }
                  >
                    <Copy />
                    Copy
                  </button>
                  {i === turns.length - 1 && (
                    <button disabled={locked} onClick={() => send(t.question)}>
                      <RotateCcw />
                      {t.error ? "Retry" : "Ask again"}
                    </button>
                  )}
                </div>
              </article>
            ))}
            <div ref={end} />
          </div>
        </div>
        <footer className="column">
          <div role="status">{listening ? "Listening…" : busy || notice}</div>
          <div className="composer">
            <textarea
              maxLength="4000"
              rows="2"
              aria-label="Question"
              placeholder={doc ? "Ask about the document…" : "Ask AI-Vie13…"}
              value={question}
              onChange={(e) => setQ(e.target.value)}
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
              <select
                disabled={locked}
                aria-label="Model"
                value={mode}
                onChange={(e) => setMode(e.target.value)}
              >
                {[...home.providers, "Search"].map((p) => (
                  <option key={p} value={p}>
                    {p === "Gemma"
                      ? "Gemma · Local"
                      : p === "Search"
                        ? "Vector search"
                        : p}
                  </option>
                ))}
              </select>
              <span className="spacer" />
              <button
                aria-label={listening ? "Stop dictation" : "Voice input"}
                disabled={!!busy}
                onClick={dictate}
              >
                {listening ? <Square /> : <Mic />}
              </button>
              {busy === "Generating…" ? (
                <button
                  className="send"
                  aria-label="Stop"
                  onClick={() => abort.current?.abort()}
                >
                  <Square />
                </button>
              ) : (
                <button
                  aria-label="Send"
                  className="send"
                  disabled={!question.trim() || locked}
                  onClick={() => send(question)}
                >
                  <ArrowUp />
                </button>
              )}
            </div>
          </div>
          <p>
            {mode === "Search"
              ? "Cosine similarity · No answer generation"
              : mode === "Gemma"
                ? "Local AI · Verify answers against the source text."
                : mode +
                  " receives the question, selected excerpts and recent messages for this provider."}
          </p>
        </footer>
      </main>
    </div>
  );
}
