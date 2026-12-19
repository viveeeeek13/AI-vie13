# AI-Vie13 | Research chat

A React and Express workspace for local document search and optional streamed AI answers. The example uses notes from ShiftLab Advanced.

## Run locally

Use Node 22.13+ and npm. From the project root run

```sh
npm ci --prefix frontend
npm ci --prefix backEnd
npm run dev
```

Open the URL printed by Vite. Local search works independently of the backend. Attach a UTF-8 .txt or .md file up to 500 KB, or select a suggested question and press Enter. Expand each result to check the source passage. Shift+Enter inserts a newline. Export Markdown to keep a copy before closing the tab.

## Optional provider setup

Copy backEnd/.env.example to backEnd/.env and set one or more API keys. Never put provider keys into a VITE_ variable. Override the model name if the default isn't available to your account. Restart the backend and refresh the server indicator. Select the provider explicitly. Remove the example file for unrestricted chat. For separate hosting, configure VITE_API_URL on the frontend with the HTTPS backend origin.

Local search uses BM25 keyword ranking (k1 1.2, b 0.75) over paragraph chunks. It returns up to three matching passages and never calls an AI provider. The remote mode sends the question, retrieved text and up to five completed turns from the same provider. Attached files require keyword matches. A provider may cite incorrectly. Check the displayed passages. Use New chat when switching sensitive topics. Removing a file does not erase existing messages. Sessions are in memory.

## Checks

```sh
npm test
npm run lint --prefix frontend
npm run build --prefix frontend
```

The integration test uses a local simulated provider. No paid API calls are needed. GitHub Actions repeats these checks on push and pull requests.

## Scope

This version targets local development. Before public deployment restrict CORS, enforce authentication and rate limits on server-side provider calls, and review the inherited Stream Chat and upload routes. The research interface does not call those routes. LEGACY_README.md, API_DOCUMENTATION.md and TEST_REPORT.md describe the original project.
