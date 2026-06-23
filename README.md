# AI-Vie13 Writing Assistant & API Tester

This repository contains a full-stack development environment for the **AI Writing Assistant** and an interactive, Postman-like **API Testing Dashboard**.

## Project Architecture

The project consists of two main folders:
1. **`backEnd/`**: A Node.js + Express + TypeScript service that manages Stream Chat agents, generates user auth tokens, processes multipart file uploads, and streams direct completions from OpenAI via Server-Sent Events (SSE).
2. **`frontend/`**: A React + Vite SPA built from scratch using premium vanilla CSS styles, dynamic API discovery (inspects backend schemas on load), and raw stream chunk-by-chunk reader integrations.

---

## Prerequisites

- **Node.js**: Version 20.0.0 or higher
- **NPM**: Version 10.0.0 or higher

---

## Setup & Configuration

### 1. Environment Variables

Create a `.env` file in the `backEnd/` folder. You can use `backEnd/.env.example` as a template:

```env
# Stream Chat API Credentials
STREAM_API_KEY=your_stream_api_key
STREAM_API_SECRET=your_stream_api_secret

# OpenAI API Key for AI Agents & SSE direct chat stream
OPENAI_API_KEY=your_openai_api_key

# Tavily API Key for Agent Web Search functionality
TAVILY_API_KEY=your_tavily_api_key
```

*Note: The server will boot and let you test configuration status or file uploads even if keys are missing (it logs warnings instead of crashing).*

### 2. Frontend Configuration

Create a `.env` file in the `frontend/` folder. It defaults to the local backend port:

```env
VITE_API_URL=http://localhost:3000
```

---

## Installation & Run Instructions

To start developing, follow these steps:

### Phase A: Start the Backend

1. Navigate to the `backEnd` directory:
   ```bash
   cd backEnd
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the TypeScript compilation watch loop and Nodemon dev server:
   ```bash
   npm run dev
   ```
The backend server runs at **`http://localhost:3000`**.

### Phase B: Start the Frontend

1. Open a new terminal and navigate to the `frontend` directory:
   ```bash
   cd frontend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the Vite development server:
   ```bash
   npm run dev
   ```
The frontend dashboard will be available at **`http://localhost:5173`**.

---

## API Testing Dashboard Features

- **Auto-Discovery**: On boot, the frontend queries `/api/endpoints` to dynamically build its sidebar categories, method colors, and request builder schemas.
- **SSE Stream Terminal**: Streams responses from `/api/chat/stream` using a fetch stream reader, updating token-by-token.
- **Drag-and-Drop File Uploads**: Allows picking or dragging document/image files to test upload workflows to `/api/files/upload`.
- **Key-Value Form Builders**: Add, edit, enable, or disable headers and query parameters on the fly.
