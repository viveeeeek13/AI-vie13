# API Documentation

This document describes all API endpoints exposed by the AI Writing Assistant Backend.

The base URL for all endpoints is `http://localhost:3000` (or as configured in `.env`).

---

## 1. System Endpoints

### 1.1 Server Status
Check if the server is running and get configuration status.

- **Route**: `/`
- **Method**: `GET`
- **Headers**: None
- **Query Params**: None
- **Request Body**: None
- **Example Request**:
  ```bash
  curl http://localhost:3000/
  ```
- **Example Response (Success - 200 OK)**:
  ```json
  {
    "message": "AI-Vie13 writing Assistant server is running",
    "apiKey": "publickey",
    "streamChatConfigured": true,
    "openAIConfigured": true,
    "tavilyConfigured": true
  }
  ```

---

### 1.2 Discover Endpoints
Retrieve metadata schemas for all endpoints. Used by the frontend for auto-discovery.

- **Route**: `/api/endpoints`
- **Method**: `GET`
- **Headers**: None
- **Query Params**: None
- **Request Body**: None
- **Example Request**:
  ```bash
  curl http://localhost:3000/api/endpoints
  ```
- **Example Response (Success - 200 OK)**:
  ```json
  [
    {
      "id": "get-status",
      "name": "Server Status",
      "group": "System",
      "path": "/",
      "method": "GET",
      "description": "Check if the AI Writing Assistant server is running and get configuration status.",
      "headers": [],
      "queryParams": [],
      "body": null
    }
    // ...other endpoints
  ]
  ```

---

## 2. Agent Management Endpoints

### 2.1 Create/Watch Agent
Initialize a Stream Chat agent bot for a specific user and channel. Once created, the bot watches the channel and responds to new messages.

- **Route**: `/api/agents`
- **Method**: `POST`
- **Headers**: 
  - `Content-Type: application/json`
- **Query Params**: None
- **Request Body**:
  ```json
  {
    "userId": "test-user",
    "platform": "openai",
    "channelType": "messaging",
    "channelId": "test-channel"
  }
  ```
- **Example Request**:
  ```bash
  curl -X POST http://localhost:3000/api/agents \
    -H "Content-Type: application/json" \
    -d '{"userId": "test-user", "platform": "openai", "channelType": "messaging", "channelId": "test-channel"}'
  ```
- **Example Response (Success - 200 OK)**:
  ```json
  {
    "success": true,
    "message": "Agent created and initialized successfully",
    "agent": {
      "userId": "test-user",
      "channelId": "test-channel",
      "platform": "OpenAIAgent"
    }
  }
  ```
- **Error Responses**:
  - `400 Bad Request`: If required parameters are missing.
    ```json
    { "error": "Missing required fields: userId, platform, channelType, channelId" }
    ```
  - `500 Internal Server Error`: Stream Chat connection issues or missing credentials.
    ```json
    { "error": "OpenAI API key is required" }
    ```

---

### 2.2 List Active Agents
List all currently running chatbot agent connections.

- **Route**: `/api/agents`
- **Method**: `GET`
- **Headers**: None
- **Query Params**: None
- **Request Body**: None
- **Example Request**:
  ```bash
  curl http://localhost:3000/api/agents
  ```
- **Example Response (Success - 200 OK)**:
  ```json
  [
    {
      "userId": "test-user",
      "channelId": "test-channel",
      "platform": "OpenAIAgent",
      "lastInteraction": "2026-06-23T05:45:00.000Z"
    }
  ]
  ```

---

### 2.3 Stop/Dispose Agent
Stop a chatbot agent, disconnect it, and free its memory resources.

- **Route**: `/api/agents/:userId/:channelId`
- **Method**: `DELETE`
- **Headers**: None
- **Query Params/Path Parameters**:
  - `userId` (Path Param - required)
  - `channelId` (Path Param - required)
- **Request Body**: None
- **Example Request**:
  ```bash
  curl -X DELETE http://localhost:3000/api/agents/test-user/test-channel
  ```
- **Example Response (Success - 200 OK)**:
  ```json
  {
    "success": true,
    "message": "Agent for user test-user on channel test-channel stopped and disposed"
  }
  ```
- **Error Responses**:
  - `444 Not Found / 404 Not Found`: If no agent matches the userId-channelId.
    ```json
    { "error": "Agent not found" }
    ```

---

## 3. Chat and Communication Endpoints

### 3.1 Generate Chat Token
Generate a Stream Chat user token so a client-side frontend Chat UI can connect.

- **Route**: `/api/chat-token`
- **Method**: `POST`
- **Headers**:
  - `Content-Type: application/json`
- **Query Params**: None
- **Request Body**:
  ```json
  {
    "userId": "test-user"
  }
  ```
- **Example Request**:
  ```bash
  curl -X POST http://localhost:3000/api/chat-token \
    -H "Content-Type: application/json" \
    -d '{"userId": "test-user"}'
  ```
- **Example Response (Success - 200 OK)**:
  ```json
  {
    "userId": "test-user",
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
  ```
- **Error Responses**:
  - `500 Internal Server Error`: If Stream Chat is disabled due to missing keys.
    ```json
    { "error": "Stream Chat is not configured (missing keys)." }
    ```

---

### 3.2 Send Message to Channel
Send a message to a channel on behalf of a user to trigger watched agents.

- **Route**: `/api/chat/message`
- **Method**: `POST`
- **Headers**:
  - `Content-Type: application/json`
- **Query Params**: None
- **Request Body**:
  ```json
  {
    "channelType": "messaging",
    "channelId": "test-channel",
    "userId": "test-user",
    "text": "Hello, write a short poem about coding.",
    "writingTask": "Code poetry."
  }
  ```
- **Example Request**:
  ```bash
  curl -X POST http://localhost:3000/api/chat/message \
    -H "Content-Type: application/json" \
    -d '{"channelType": "messaging", "channelId": "test-channel", "userId": "test-user", "text": "Hello, write a short poem about coding."}'
  ```
- **Example Response (Success - 200 OK)**:
  ```json
  {
    "success": true,
    "message": "Message sent to channel successfully",
    "data": {
      "id": "msg-123456",
      "text": "Hello, write a short poem about coding.",
      "user": { "id": "test-user" }
      // ...other details
    }
  }
  ```

---

## 4. Direct AI Streaming Endpoints

### 4.1 Direct AI Chat Stream (SSE)
Submit a prompt to the AI and receive a streamed completion via Server-Sent Events (SSE).

- **Route**: `/api/chat/stream`
- **Method**: `POST`
- **Headers**:
  - `Content-Type: application/json`
- **Query Params**: None
- **Request Body**:
  ```json
  {
    "message": "Who was the first person on the moon?",
    "context": "General trivia."
  }
  ```
- **Example Request**:
  ```bash
  curl -X POST http://localhost:3000/api/chat/stream \
    -H "Content-Type: application/json" \
    -d '{"message": "Who was the first person on the moon?"}'
  ```
- **Example Response Stream (Success - 200 OK)**:
  ```text
  data: {"status":"connected"}

  data: {"text":"Neil"}

  data: {"text":" Armstrong"}

  data: {"text":" was"}

  data: {"text":" the"}

  data: {"text":" first"}

  data: {"text":" person"}

  data: {"text":" on"}

  data: {"text":" the"}

  data: {"text":" moon."}

  data: [DONE]
  ```

---

## 5. File Upload Endpoints

### 5.1 Upload File
Upload document or image file to the backend server. Files are stored in `backEnd/uploads/`.

- **Route**: `/api/files/upload`
- **Method**: `POST`
- **Headers**:
  - `Content-Type: multipart/form-data`
- **Query Params**: None
- **Request Body**: Multipart form data with key `file` containing the file attachment.
- **Example Request**:
  ```bash
  curl -X POST http://localhost:3000/api/files/upload \
    -F "file=@/path/to/my-document.txt"
  ```
- **Example Response (Success - 200 OK)**:
  ```json
  {
    "success": true,
    "message": "File uploaded successfully",
    "file": {
      "originalName": "my-document.txt",
      "filename": "1719123456789-987654321-my-document.txt",
      "size": 1284,
      "mimetype": "text/plain",
      "path": "/Users/vivek13/AI-vie13/backEnd/uploads/1719123456789-987654321-my-document.txt"
    }
  }
  ```
- **Error Responses**:
  - `400 Bad Request`: If the field name is not `file` or if no file is sent.
    ```json
    { "error": "No file uploaded. Make sure key is 'file'." }
    ```
