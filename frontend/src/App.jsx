import React, { useState, useEffect, useRef } from "react";
import { 
  Send, 
  Trash2, 
  Copy, 
  Check, 
  AlertCircle,
  RefreshCw 
} from "lucide-react";

export default function App() {
  const [apiUrl] = useState(
    import.meta.env.VITE_API_URL || "http://localhost:3000"
  );
  
  // Connection states
  const [isOnline, setIsOnline] = useState(false);
  const [checkingConnection, setCheckingConnection] = useState(true);
  
  // Message states
  const [messages, setMessages] = useState([]);
  const [inputVal, setInputVal] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [copiedIndex, setCopiedIndex] = useState(null);

  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);

  // Auto-scroll logic
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading]);

  // Check connection to backend
  const checkConnection = async () => {
    setCheckingConnection(true);
    try {
      const res = await fetch(`${apiUrl}/`);
      if (res.ok) {
        setIsOnline(true);
      } else {
        setIsOnline(false);
      }
    } catch (e) {
      setIsOnline(false);
    } finally {
      setCheckingConnection(false);
    }
  };

  useEffect(() => {
    checkConnection();
    // Poll connection state every 10 seconds
    const interval = setInterval(checkConnection, 10000);
    return () => clearInterval(interval);
  }, [apiUrl]);

  // Handle textarea autosize
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
    }
  }, [inputVal]);

  // Clear chat
  const clearChat = () => {
    setMessages([]);
    setErrorMsg("");
  };

  // Copy response content
  const copyToClipboard = (text, index) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  // Submit request
  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (!inputVal.trim() || isLoading) return;

    const userPrompt = inputVal.trim();
    setInputVal("");
    setErrorMsg("");
    setIsLoading(true);

    // Append user message
    const userMessage = { role: "user", text: userPrompt, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) };
    setMessages((prev) => [...prev, userMessage]);

    // Setup placeholder for AI streaming response
    const aiPlaceholder = { 
      role: "ai", 
      text: "", 
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) 
    };
    
    // Create reference to index we are writing to
    let aiMsgIndex = messages.length + 1;
    
    setMessages((prev) => [...prev, aiPlaceholder]);

    try {
      const response = await fetch(`${apiUrl}/api/chat/stream`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: userPrompt,
          context: "Conversational assistant chat."
        }),
      });

      if (!response.ok) {
        const textErr = await response.text();
        let errMsg = `Failed to get response (Status ${response.status})`;
        try {
          const parsed = JSON.parse(textErr);
          if (parsed.error) errMsg = parsed.error;
        } catch (e) {}
        throw new Error(errMsg);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let done = false;
      let buffer = "";

      while (!done) {
        const { value, done: readerDone } = await reader.read();
        done = readerDone;
        if (value) {
          // Accumulate decoded bytes into buffer to handle chunk boundaries
          buffer += decoder.decode(value, { stream: true });
        }

        // Process all complete lines from the buffer
        const lines = buffer.split("\n");
        // Keep the last (potentially incomplete) line in the buffer
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          const cleaned = line.trim();
          if (cleaned.startsWith("data: ")) {
            const jsonStr = cleaned.substring(6).trim();
            if (jsonStr === "[DONE]") {
              // Completed stream
            } else {
              try {
                const parsed = JSON.parse(jsonStr);
                if (parsed.text) {
                  setMessages((prev) => {
                    const updated = [...prev];
                    if (updated[aiMsgIndex]) {
                      updated[aiMsgIndex].text += parsed.text;
                    }
                    return updated;
                  });
                } else if (parsed.error) {
                  throw new Error(parsed.error);
                }
              } catch (e) {
                // Ignore parse errors from half-formed SSE boundaries
              }
            }
          }
        }
      }

      // Flush any remaining bytes in the decoder
      decoder.decode();
    } catch (error) {
      console.error("AI chat streaming error:", error);
      setErrorMsg(error.message || "Failed to communicate with AI agent.");
      // Clean up placeholder if empty
      setMessages((prev) => {
        const updated = [...prev];
        if (updated[aiMsgIndex] && !updated[aiMsgIndex].text) {
          return updated.filter((_, i) => i !== aiMsgIndex);
        }
        return updated;
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Submit on Enter
  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div className="chat-app">
      {/* Header */}
      <header className="chat-header">
        <div className="brand-section">
          <h1 className="brand-title">Writing Assistant</h1>
          <div className="status-badge">
            <span className={`status-dot ${checkingConnection ? "" : (isOnline ? "online" : "offline")}`} />
            <span>
              {checkingConnection ? "checking..." : (isOnline ? "online" : "offline")}
            </span>
          </div>
        </div>

        <div className="header-actions">
          {messages.length > 0 && (
            <button 
              className="action-icon-btn" 
              onClick={clearChat}
              title="Clear chat"
            >
              <Trash2 size={16} />
            </button>
          )}
          <button 
            className="action-icon-btn" 
            onClick={checkConnection}
            title="Refresh connection"
            disabled={checkingConnection}
          >
            <RefreshCw size={16} className={checkingConnection ? "spin" : ""} />
          </button>
        </div>
      </header>

      {/* Main chat viewport */}
      <main className="chat-messages">
        {errorMsg && (
          <div className="error-banner">
            <AlertCircle size={16} />
            <span>{errorMsg}</span>
          </div>
        )}

        {messages.length === 0 ? (
          <div className="welcome-container">
            <div className="welcome-logo">Assistant</div>
            <p className="welcome-subtitle">
              Ask anything, write essays, draft copy, or brainstorm topics. Your writing partner is online and ready to collaborate.
            </p>
          </div>
        ) : (
          messages.map((msg, index) => (
            <div key={index} className={`message-row ${msg.role}`}>
              <div className="message-meta">
                {msg.role === "user" ? "You" : "AI Assistant"} • {msg.timestamp}
              </div>
              <div className="message-bubble">
                {msg.text}
                {msg.role === "ai" && msg.text && (
                  <div className="bubble-actions">
                    <button 
                      className="bubble-action-btn"
                      onClick={() => copyToClipboard(msg.text, index)}
                    >
                      {copiedIndex === index ? (
                        <>
                          <Check size={12} style={{ color: "#10b981" }} />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy size={12} />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))
        )}

        {/* Dynamic Typing indicator */}
        {isLoading && !messages[messages.length - 1]?.text && (
          <div className="loading-row">
            <span className="typing-dot" />
            <span className="typing-dot" />
            <span className="typing-dot" />
          </div>
        )}

        <div ref={messagesEndRef} />
      </main>

      {/* Fixed bottom input */}
      <div className="input-area">
        <form onSubmit={handleSubmit} className="input-container">
          <textarea
            ref={textareaRef}
            rows={1}
            value={inputVal}
            onChange={(e) => setInputVal(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type a message..."
            className="chat-input"
          />
          <button 
            type="submit" 
            className="send-btn"
            disabled={!inputVal.trim() || isLoading}
          >
            <Send size={14} />
          </button>
        </form>
        <div className="input-helper-text">
          Press Enter to send. Shift + Enter for newline.
        </div>
      </div>
    </div>
  );
}
