# CHANGELOG

All notable changes made to the backend codebase to enable compile success, run safety, dynamic API discovery, and frontend communication.

## [1.1.0] - 2026-06-23

### Fixed
- **Compilation & Resolution**: Modified [tsconfig.json](file:///Users/vivek13/AI-vie13/backEnd/tsconfig.json) to set `"module": "CommonJS"` and `"moduleResolution": "node"`. This solves compilation issues with TypeScript imports missing explicit `.js` extensions under ES Module style resolution.
- **Package Metadata**: Corrected duplicate/incorrect package type metadata in [package.json](file:///Users/vivek13/AI-vie13/backEnd/package.json) (changed invalid `"types": "module"` to `"type": "commonjs"`).
- **Startup Protection**: Updated [serverClient.ts](file:///Users/vivek13/AI-vie13/backEnd/src/serverClient.ts) to log a warning instead of throwing an immediate error when `STREAM_API_KEY` or `STREAM_API_SECRET` are not set. This prevents the server from crashing immediately on startup, letting developer environments load routes and status endpoints gracefully.
- **Type Safety**: Patched [createAgent.ts](file:///Users/vivek13/AI-vie13/backEnd/src/agents/createAgent.ts) to throw a descriptive runtime error if `serverClient` is accessed while uninitialized, fulfilling TS `strict` mode compile checks.

### Added
- **Dependencies**: Added `multer` and `@types/multer` to [package.json](file:///Users/vivek13/AI-vie13/backEnd/package.json) to support file uploads.
- **Agent Lifecycle Manager**: Created a new class [agentManager.ts](file:///Users/vivek13/AI-vie13/backEnd/src/agents/agentManager.ts) implementing a thread-safe Singleton to track active Stream Chat bot agents, list active instances, dispose of specific user-channel agents, and run periodic checks to clear inactive agents from memory.
- **Extended Express API Routes**: Updated [index.ts](file:///Users/vivek13/AI-vie13/backEnd/src/index.ts) to include the following endpoints:
  - `GET /api/endpoints`: Exposes metadata schemas of all endpoints for dynamic frontend client discovery.
  - `POST /api/agents`: Instantiates/watches a new bot agent.
  - `GET /api/agents`: Lists all currently running agents.
  - `DELETE /api/agents/:userId/:channelId`: Stops and disposes of a specific active agent.
  - `POST /api/chat-token`: Generates a user token for client-side chat connections.
  - `POST /api/chat/message`: Allows sending a channel message programmatically to trigger bot responses.
  - `POST /api/chat/stream`: Stream completions directly from OpenAI utilizing Server-Sent Events (SSE), enabling instant streaming testing.
  - `POST /api/files/upload`: Multer-based multipart file upload router. Saves files to an `uploads/` folder.
- **Cleanup Handlers**: Added process exit hooks for `SIGINT` and `SIGTERM` in `index.ts` to call the AgentManager cleanup routines, closing websocket connections cleanly.
