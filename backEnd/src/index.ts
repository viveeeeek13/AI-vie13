import express from "express";
import { Request, Response } from "express";
import cors from "cors";
import "dotenv/config";
import multer from "multer";
import path from "path";
import fs from "fs";
import OpenAI from "openai";
import { apiKey, serverClient } from "./serverClient";
import { AgentManager } from "./agents/agentManager";
import { AgentPlatform } from "./agents/types";

const app = express();
app.use(express.json());
app.use(cors({ origin: "*" }));

// Ensure upload directory exists
const uploadDir = path.join(__dirname, "../uploads");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Multer storage configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix + "-" + file.originalname);
  },
});
const upload = multer({ storage });

// Initialize AgentManager
const agentManager = AgentManager.getInstance();

// Endpoint Metadata Schema
const endpoints = [
  {
    id: "get-status",
    name: "Server Status",
    group: "System",
    path: "/",
    method: "GET",
    description: "Check if the AI Writing Assistant server is running and get configuration status.",
    headers: [],
    queryParams: [],
    body: null,
  },
  {
    id: "get-endpoints",
    name: "Discover Endpoints",
    group: "System",
    path: "/api/endpoints",
    method: "GET",
    description: "Retrieve the metadata and schemas for all available API endpoints.",
    headers: [],
    queryParams: [],
    body: null,
  },
  {
    id: "create-agent",
    name: "Create Agent",
    group: "Agents",
    path: "/api/agents",
    method: "POST",
    description: "Initialize and watch a Stream Chat agent for a user and channel.",
    headers: [
      { name: "Content-Type", value: "application/json", required: true }
    ],
    queryParams: [],
    body: {
      userId: { type: "string", required: true, default: "test-user" },
      platform: { type: "string", required: true, default: "openai", description: "openai or writing_assistant" },
      channelType: { type: "string", required: true, default: "messaging" },
      channelId: { type: "string", required: true, default: "test-channel" }
    },
  },
  {
    id: "list-agents",
    name: "List Agents",
    group: "Agents",
    path: "/api/agents",
    method: "GET",
    description: "List all active writing assistant agents.",
    headers: [],
    queryParams: [],
    body: null,
  },
  {
    id: "delete-agent",
    name: "Delete Agent",
    group: "Agents",
    path: "/api/agents/:userId/:channelId",
    method: "DELETE",
    description: "Stop and dispose of an active agent.",
    headers: [],
    queryParams: [
      { name: "userId", required: true, description: "ID of the user to stop the agent for" },
      { name: "channelId", required: true, description: "ID of the channel the agent was watching" }
    ],
    body: null,
  },
  {
    id: "generate-token",
    name: "Generate Chat Token",
    group: "Chat",
    path: "/api/chat-token",
    method: "POST",
    description: "Generate a Stream Chat user token for client-side connection.",
    headers: [
      { name: "Content-Type", value: "application/json", required: true }
    ],
    queryParams: [],
    body: {
      userId: { type: "string", required: true, default: "test-user" }
    },
  },
  {
    id: "send-message",
    name: "Send Message to Channel",
    group: "Chat",
    path: "/api/chat/message",
    method: "POST",
    description: "Send a message to a channel to trigger agent response.",
    headers: [
      { name: "Content-Type", value: "application/json", required: true }
    ],
    queryParams: [],
    body: {
      channelType: { type: "string", required: true, default: "messaging" },
      channelId: { type: "string", required: true, default: "test-channel" },
      userId: { type: "string", required: true, default: "test-user" },
      text: { type: "string", required: true, default: "Hello, write a short poem about coding." },
      writingTask: { type: "string", required: false, default: "" }
    },
  },
  {
    id: "chat-stream",
    name: "Direct AI Chat Stream (SSE)",
    group: "AI",
    path: "/api/chat/stream",
    method: "POST",
    description: "Stream response directly from OpenAI Assistant using Server-Sent Events.",
    headers: [
      { name: "Content-Type", value: "application/json", required: true }
    ],
    queryParams: [],
    body: {
      message: { type: "string", required: true, default: "Who was the first person on the moon?" },
      context: { type: "string", required: false, default: "General history." }
    },
  },
  {
    id: "upload-file",
    name: "Upload File",
    group: "Files",
    path: "/api/files/upload",
    method: "POST",
    description: "Upload a file to the server (supports images and documents).",
    headers: [],
    queryParams: [],
    body: {
      file: { type: "file", required: true }
    },
  }
];

// Root Endpoint
app.get("/", (req, res) => {
  res.json({
    message: "AI-Vie13 writing Assistant server is running",
    apiKey: apiKey || "Not Configured",
    streamChatConfigured: !!serverClient,
    openAIConfigured: !!process.env.OPENAI_API_KEY,
    geminiConfigured: !!process.env.GEMINI_API_KEY,
    tavilyConfigured: !!(process.env.TAVILY_API_KEY || process.env.TAVERN_API_KEY),
  });
});

// Discovery Endpoint
app.get("/api/endpoints", (req, res) => {
  res.json(endpoints);
});

// Agent Management: Create Agent
app.post("/api/agents", async (req, res) => {
  const { userId, platform, channelType, channelId } = req.body;
  if (!userId || !platform || !channelType || !channelId) {
    return res.status(400).json({ error: "Missing required fields: userId, platform, channelType, channelId" });
  }

  if (platform !== AgentPlatform.OPENAI && platform !== AgentPlatform.WRITING_ASSISTANT) {
    return res.status(400).json({ error: `Invalid platform. Must be 'openai' or 'writing_assistant'` });
  }

  try {
    const agent = await agentManager.createOrGetAgent(userId, platform, channelType, channelId);
    res.json({
      success: true,
      message: "Agent created and initialized successfully",
      agent: {
        userId,
        channelId,
        platform: agent.constructor.name,
      }
    });
  } catch (error: any) {
    console.error("Error creating agent:", error);
    res.status(500).json({ error: error.message || "Failed to create agent" });
  }
});

// Agent Management: List Agents
app.get("/api/agents", (req, res) => {
  res.json(agentManager.getActiveAgents());
});

// Agent Management: Delete Agent
app.delete("/api/agents/:userId/:channelId", async (req, res) => {
  const { userId, channelId } = req.params;
  if (!userId || !channelId) {
    return res.status(400).json({ error: "Missing userId or channelId path parameters" });
  }

  try {
    const deleted = await agentManager.disposeAgent(userId, channelId);
    if (deleted) {
      res.json({ success: true, message: `Agent for user ${userId} on channel ${channelId} stopped and disposed` });
    } else {
      res.status(404).json({ error: "Agent not found" });
    }
  } catch (error: any) {
    console.error("Error deleting agent:", error);
    res.status(500).json({ error: error.message || "Failed to delete agent" });
  }
});

// Chat: Generate Token
app.post("/api/chat-token", (req, res) => {
  const { userId } = req.body;
  if (!userId) {
    return res.status(400).json({ error: "Missing userId in body" });
  }

  if (!serverClient) {
    return res.status(500).json({ error: "Stream Chat is not configured (missing keys)." });
  }

  try {
    const token = serverClient.createToken(userId);
    res.json({ userId, token });
  } catch (error: any) {
    console.error("Error creating token:", error);
    res.status(500).json({ error: error.message || "Failed to create token" });
  }
});

// Chat: Send Message
app.post("/api/chat/message", async (req, res) => {
  const { channelType, channelId, userId, text, writingTask } = req.body;
  if (!channelType || !channelId || !userId || !text) {
    return res.status(400).json({ error: "Missing required fields: channelType, channelId, userId, text" });
  }

  if (!serverClient) {
    return res.status(500).json({ error: "Stream Chat is not configured (missing keys)." });
  }

  try {
    const channel = serverClient.channel(channelType, channelId);
    const response = await channel.sendMessage({
      text,
      user_id: userId,
      custom: writingTask ? { writingTask } : undefined,
    });
    res.json({
      success: true,
      message: "Message sent to channel successfully",
      data: response.message,
    });
  } catch (error: any) {
    console.error("Error sending message to channel:", error);
    res.status(500).json({ error: error.message || "Failed to send message" });
  }
});

// AI Chat Stream (SSE)
app.post("/api/chat/stream", async (req, res) => {
  const { message, context } = req.body;
  if (!message) {
    return res.status(400).json({ error: "Missing 'message' in request body" });
  }

  const groqApiKey    = process.env.GROQ_API_KEY;
  const geminiApiKey  = process.env.GEMINI_API_KEY;
  const openaiApiKey  = process.env.OPENAI_API_KEY;

  if (!groqApiKey && !geminiApiKey && !openaiApiKey) {
    return res.status(500).json({
      error: "No AI API key configured. Get a FREE Groq key (no billing needed) at https://console.groq.com/keys and add GROQ_API_KEY=gsk_... to your backEnd/.env file."
    });
  }

  // Provider priority: Groq (free) → Gemini → OpenAI
  let baseURL: string | undefined;
  let apiKey: string;
  let modelName: string;

  if (groqApiKey) {
    apiKey    = groqApiKey;
    baseURL   = "https://api.groq.com/openai/v1";
    modelName = "llama-3.3-70b-versatile";
  } else if (geminiApiKey) {
    apiKey    = geminiApiKey;
    baseURL   = "https://generativelanguage.googleapis.com/v1beta/openai/";
    modelName = "gemini-2.0-flash";
  } else {
    apiKey    = openaiApiKey as string;
    baseURL   = undefined;
    modelName = "gpt-4o";
  }

  try {
    const openai = new OpenAI({ apiKey, ...(baseURL ? { baseURL } : {}) });

    const systemPrompt = `You are an expert AI Writing Assistant.
Context: ${context || "General writing assistance."}
Provide a professional, direct, and helpful response. Use markdown where helpful.`;

    const stream = await openai.chat.completions.create({
      model: modelName,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: message },
      ],
      stream: true,
    });

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.write(`data: ${JSON.stringify({ status: "connected" })}\n\n`);

    for await (const chunk of stream) {
      const text = chunk.choices[0]?.delta?.content || "";
      if (text) {
        res.write(`data: ${JSON.stringify({ text })}\n\n`);
      }
    }

    res.write("data: [DONE]\n\n");
    res.end();
  } catch (error: any) {
    console.error("Error in AI streaming:", error);
    const userMsg = error?.status === 429
      ? "Rate limit exceeded. If using Groq free tier, wait a moment and retry."
      : error?.status === 401
      ? "Invalid API key. Check your key in backEnd/.env."
      : error?.status === 404
      ? "Model not found. Your API key may not support this model."
      : error.message || "Failed to stream AI response";
    if (!res.headersSent) {
      res.status(500).json({ error: userMsg });
    } else {
      res.write(`data: ${JSON.stringify({ error: userMsg })}\n\n`);
      res.end();
    }
  }
});

// File Upload Endpoint
app.post("/api/files/upload",upload.single("file") as express.RequestHandler,(req: Request, res: Response) => {
  if (!req.file) {
    return res.status(400).json({ error: "No file uploaded. Make sure key is 'file'." });
  }

  res.json({
    success: true,
    message: "File uploaded successfully",
    file: {
      originalName: req.file.originalname,
      filename: req.file.filename,
      size: req.file.size,
      mimetype: req.file.mimetype,
      path: req.file.path,
    },
  });
});

// Handle server shutdown to cleanup agents
const cleanup = async () => {
  console.log("Shutting down agent manager...");
  await agentManager.shutdown();
};

process.on("SIGTERM", async () => {
  await cleanup();
  process.exit(0);
});

process.on("SIGINT", async () => {
  await cleanup();
  process.exit(0);
});

const port = process.env.PORT || 3000;

app.listen(port, () => {
  console.log(`Server is running at http://localhost:${port}\n`);
});