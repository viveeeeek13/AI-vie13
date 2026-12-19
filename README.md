# AI-Vie13 Advanced

A local research workspace built with React, TypeScript, Express, PostgreSQL 16, pgvector, PDF.js, Transformers.js and Ollama. Create an account, upload a text-based PDF and inspect page-numbered evidence alongside streamed answers. The Vector search option retrieves excerpts without generation.

## Start on macOS

Install Node.js 22.13+ with npm, Docker Desktop with Compose, and Ollama. Start Docker Desktop. In the extracted directory run

```sh
ollama pull gemma3:1b
npm start
```

If your main Ollama server isn't running, open the Ollama app before the pull. The workspace uses its own loopback Ollama listener on port 11439 and the shared model cache. Visit http://127.0.0.1:5213. The first launch downloads dependencies, the pgvector image and pinned MiniLM weights. The start script creates a private .env for the database. Keep it with the named Docker volume. Ctrl+C stops the app. Use docker compose -p vie13 down to stop the database without deleting its volume.

The database is bound to 127.0.0.1:55439. Use one installation per Mac with these defaults. A fresh extraction alongside an existing installation must use the original private root .env file for the existing database. Never publish that file. Optional Groq, Gemini or OpenAI credentials and model overrides belong in backEnd/.env. The local workflow needs no external API key.

## Try it

1. Register with a demo email and a unique password of at least ten characters. No email verification or recovery is configured.
2. Choose Try ShiftLab notes or upload a PDF, TXT or Markdown file. The limit is 8 MiB, 80 PDF pages and 350 chunks. Scanned images need OCR elsewhere. The original file bytes are discarded after parsing.
3. Ask a question. Expand Sources to compare the answer with the retrieved passages. Switch to Vector search for retrieval alone. New chat starts without a document. Selecting a document starts a fresh thread against that file.
4. Use the microphone in a supported browser, allow access, review the editable transcript and press Send. Dictation may use an external browser speech service. AI-Vie13 does not record or store audio.
5. Reload or sign out and back in. Saved chats include the excerpts used. Deleting a document removes its index but does not erase excerpts in saved conversations. Delete those chats separately. The download icon exports a Markdown transcript.

## Architecture

- backEnd/src/workspace.ts is the active same-origin server. The original index.ts and Stream Chat routes are retained for compatibility tests only. Legacy documentation predates this edition.
- Scrypt password hashing, random HttpOnly SameSite=Strict sessions stored as hashes, seven-day expiry, login throttling and account-scoped SQL protect the local workspace. Postgres stores extracted text and chats in plaintext. This is a local demo, not a public multi-tenant deployment.
- backEnd/src/retrieval.ts extracts pages, chunks text at up to 720 characters with 100-character overlap, and computes normalized 384-dimensional embeddings using quantized Xenova/all-MiniLM-L6-v2. Exact cosine distance in pgvector selects up to eight candidate chunks from one authorized document. Sentence reranking combines embedding similarity with a keyword overlap bonus. Up to three excerpts are shown. English text works best.
- Gemma 3 1B generates answers locally. A remote provider receives the selected excerpts, prompt and up to four previous exchanges with that provider in the same chat. The browser streams updates over SSE. Successful turns are committed atomically. Generated claims and citations can be wrong. Similar passages can be irrelevant.
- The browser uses the Web Speech API. Voice recognition depends on device support, connectivity and permission.

## Verification

Run npm test for the unit and simulated provider checks. Run npm run lint --prefix frontend for lint. With the app running, run the following test using the original ShiftLab Advanced four-page report.

```sh
node tests/workspace.mjs /path/to/ShiftLab.pdf
```

It registers two disposable accounts, indexes the PDF, checks isolation, retrieves a passage, checks the local model's answer, signs out and back in, verifies persistence and deletes the test document and chat. Test accounts remain. Model responses may vary. The CI workflow covers builds and simulated checks only.
