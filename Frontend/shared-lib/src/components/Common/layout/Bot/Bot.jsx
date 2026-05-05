import { useState, useRef, useEffect } from "react";
import { MessageCircle, Send, Paperclip, X, Bot as BotIcon, Mic } from "lucide-react";
import axios from "axios";
import api from "../../../../helper/apiInterceptor";
const backendUrl = localStorage.getItem("BACKEND_URL")
export default function Bot() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([
    {
      id: 1,
      text: "Hello 👋 How can I help you today?",
      sender: "bot",
      timestamp: new Date(),
    },
  ]);
  const [inputValue, setInputValue] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const messagesEndRef = useRef(null);
  const messagesContainerRef = useRef(null);
  const inputRef = useRef(null);
  const fileInputRef = useRef(null);
  const chatContainerRef = useRef(null);

  const scrollToBottom = () => {
    if (messagesContainerRef.current) {
      messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
    } else {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping]);

  useEffect(() => {
    if (open) {
      // Scroll to bottom when chat opens
      setTimeout(() => {
        scrollToBottom();
      }, 100);
      // Focus input
      if (inputRef.current) {
        inputRef.current.focus();
      }
    }
  }, [open]);

  // Handle click outside to close
  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event) => {
      if (
        chatContainerRef.current &&
        !chatContainerRef.current.contains(event.target) &&
        !event.target.closest('button[aria-label="Open chat"]')
      ) {
        setOpen(false);
      }
    };

    // Add event listener with a slight delay to avoid immediate closing
    const timeoutId = setTimeout(() => {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("touchstart", handleClickOutside);
    }, 100);

    return () => {
      clearTimeout(timeoutId);
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
    };
  }, [open]);



  const handleSendMessage = async () => {
    if (!inputValue.trim() || isTyping) return;
    const userText = inputValue;

    const userMessage = {
      id: messages.length + 1,
      text: userText,
      sender: "user",
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInputValue("");
    setIsTyping(true);

    try {
      const response = await api.post(
        `${backendUrl}/chatbot/chat`,
        {
          message: userText,
        },
        {
          headers: {
            "Content-Type": "application/json",
            "x-api-key": "dev-key",
          },
        }
      );

      const botMessage = {
        id: messages.length + 2,
        text: response.data?.reply ?? "No reply received",
        sender: "bot",
        timestamp: new Date(),
        confidence: response.data?.confidence, // optional
        sources: response.data?.sources,       // optional
      };
      setMessages((prev) => [...prev, botMessage]);
    } catch (error) {
      console.log("error", error);

      const errorMessage = {
        id: messages.length + 2,
        text: "❌ Failed to connect to server. Please try again.",
        sender: "bot",
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, errorMessage]);
      console.error("Chat API error:", error);
    } finally {
      setIsTyping(false);
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };


  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fileMessage = {
      id: messages.length + 1,
      text: `${file.name}`,
      sender: "user",
      timestamp: new Date(),
      isFile: true,
    };

    setMessages((prev) => [...prev, fileMessage]);
    setIsTyping(true);

    try {
      const formData = new FormData();
      formData.append("file", file); // MUST match backend field name
      const getAccessToken = () => {
        try {
          return localStorage.getItem('access_token') || localStorage.getItem('userJWT');
        } catch (_) {
          return null;
        }
      };
      const accessToken = getAccessToken();

      const headers = {
        "x-api-key": "dev-key",
      };

      // Add Authorization if token exists
      if (accessToken) {
        headers['Authorization'] = `Bearer ${accessToken}`;
      }

      const response = await axios.post(
        `${backendUrl}/chatbot/upload-pdf`,
        formData,
        {
          headers: headers,
          showErrorMessage: true,
        }
      );
      const botMessage = {
        id: messages.length + 2,
        text:
          response.data?.message ||
          response.data?.reply ||
          "✅ PDF processed successfully. You can now ask questions about it.",
        sender: "bot",
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, botMessage]);
    } catch (error) {
      console.error("PDF upload error:", error);

      setMessages((prev) => [
        ...prev,
        {
          id: messages.length + 2,
          text: "❌ Failed to process PDF. Please try again.",
          sender: "bot",
          timestamp: new Date(),
        },
      ]);
    } finally {
      setIsTyping(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };


  const formatTime = (date) => {
    return new Date(date).toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <>
      {/* Bot Window */}
      {open && (
        <div
          ref={chatContainerRef}
          className="fixed right-6 bottom-6 w-96 theme-bg-primary theme-border-primary border rounded-2xl theme-shadow-lg z-50 flex flex-col overflow-hidden animate-in slide-in-from-bottom-4 duration-300"
          style={{
            height: "600px",
            maxHeight: "calc(100vh - 7rem)",
            minHeight: "400px",
          }}
        >
          {/* Header */}
          <div className="flex justify-between items-center p-4 theme-border-secondary border-b">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full theme-accent flex items-center justify-center">
                <BotIcon className="w-5 h-5 text-white" />
              </div>
              <div>
                <h3 className="font-semibold theme-text-primary">CyberSIO AI Assistant</h3>
                {/* <p className="text-xs theme-text-secondary">Online</p> */}
              </div>
            </div>
            <button
              onClick={() => setOpen(false)}
              className="p-2 rounded-lg hover:theme-bg-tertiary transition-colors theme-text-secondary hover:theme-text-primary"
              aria-label="Close chat"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Messages Container */}
          <div ref={messagesContainerRef} className="flex-1 overflow-y-auto p-4 space-y-4 theme-bg-secondary">
            {messages.map((message) => (
              <div
                key={message.id}
                className={`flex ${message.sender === "user" ? "justify-end" : "justify-start"} animate-in fade-in slide-in-from-bottom-2 duration-300`}
              >
                <div
                  className={`max-w-[75%] rounded-2xl px-4 py-2.5 ${message.sender === "user"
                    ? "theme-accent text-white rounded-br-sm"
                    : "theme-bg-primary theme-text-primary theme-border-primary border rounded-bl-sm"
                    }`}
                >
                  <p className="text-sm whitespace-pre-wrap break-words">
                    {message.text}
                  </p>
                  <div className="flex items-center justify-between mt-1 gap-2">
                    <p
                      className={`text-xs ${message.sender === "user"
                        ? "text-white/70"
                        : "theme-text-tertiary"
                        }`}
                    >
                      {formatTime(message.timestamp)}
                    </p>
                    {message.sender === "bot" && message.confidence && (
                      <div className="flex items-center gap-1">
                        <span className="text-xs theme-text-tertiary">Confidence:</span>
                        <span
                          className={`text-xs font-medium px-1.5 py-0.5 rounded ${message.confidence.overall >= 0.7
                            ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300"
                            : message.confidence.overall >= 0.4
                              ? "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-300"
                              : "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300"
                            }`}
                        >
                          {Math.round((message.confidence.overall || 0) * 100)}%
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}

            {/* Typing Indicator */}
            {isTyping && (
              <div className="flex justify-start animate-in fade-in duration-300">
                <div className="theme-bg-primary theme-text-primary theme-border-primary border rounded-2xl rounded-bl-sm px-4 py-2.5">
                  <div className="flex gap-1.5">
                    <span className="w-2 h-2 bg-current rounded-full animate-bounce [animation-delay:-0.3s]"></span>
                    <span className="w-2 h-2 bg-current rounded-full animate-bounce [animation-delay:-0.15s]"></span>
                    <span className="w-2 h-2 bg-current rounded-full animate-bounce"></span>
                  </div>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input Area */}
          <div className="p-4 theme-border-secondary border-t theme-bg-primary">
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                accept="application/pdf"
                onChange={handleFileUpload}
                aria-label="Upload file"
              />

              {/* Upload */}
              <button
                onClick={() => fileInputRef.current?.click()}
                className="h-10 w-10 flex items-center justify-center rounded-lg hover:theme-bg-tertiary transition-colors theme-text-secondary hover:theme-text-primary flex-shrink-0"
                aria-label="Upload file"
              >
                <Paperclip className="w-5 h-5" />
              </button>

              {/* Input */}
              <div className="flex-1 flex items-center">
                <textarea
                  ref={inputRef}
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyPress={handleKeyPress}
                  placeholder="Type your message..."
                  rows={1}
                  className="w-full min-h-[40px] px-4 py-2.5 theme-bg-secondary theme-text-primary theme-border-primary border rounded-xl resize-none focus:outline-none focus:ring-2 focus:ring-blue-500/50 text-sm overflow-y-hidden leading-5"
                  style={{
                    height: "40px",
                  }}
                  onInput={(e) => {
                    e.target.style.height = "auto";
                    e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;
                  }}
                />
              </div>

              {/* Mic */}
              {/* <button
                onClick={handleMicClick}
                className={`h-10 w-10 flex items-center justify-center rounded-xl transition-colors flex-shrink-0 ${
                  isRecording
                    ? "bg-red-500 text-white hover:bg-red-600 animate-pulse"
                    : "theme-text-secondary hover:theme-bg-tertiary hover:theme-text-primary"
                }`}
                aria-label={isRecording ? "Stop recording" : "Start recording"}
              >
                <Mic className="w-5 h-5" />
              </button> */}

              {/* Send */}
              <button
                onClick={handleSendMessage}
                disabled={!inputValue.trim() || isTyping}
                className="h-10 w-10 flex items-center justify-center rounded-xl theme-accent text-white hover:theme-accent-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex-shrink-0"
                aria-label="Send message"
              >
                <Send className="w-5 h-5" />
              </button>
            </div>
          </div>

        </div>
      )}

      {/* Floating Button */}
      <button
        onClick={() => setOpen(!open)}
        className={`fixed bottom-20 right-6 w-14 h-14 rounded-full theme-accent text-white theme-shadow-lg hover:theme-accent-hover transition-all duration-300 flex items-center justify-center z-50 ${open ? "scale-0 opacity-0" : "scale-100 opacity-100"
          }`}
        aria-label="Open chat"
      >
        {open ? (
          <X className="w-6 h-6" />
        ) : (
          <MessageCircle className="w-6 h-6" />
        )}
      </button>

      <style>{`
        @keyframes fade-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes slide-in-from-bottom-2 {
          from { transform: translateY(8px); opacity: 0; }
          to { transform: translateY(0); opacity: 1; }
        }
        @keyframes slide-in-from-bottom-4 {
          from { transform: translateY(16px); opacity: 0; }
          to { transform: translateY(0); opacity: 1; }
        }
        .animate-in {
          animation-fill-mode: both;
        }
        .fade-in {
          animation: fade-in 0.3s ease-out;
        }
        .slide-in-from-bottom-2 {
          animation: slide-in-from-bottom-2 0.3s ease-out;
        }
        .slide-in-from-bottom-4 {
          animation: slide-in-from-bottom-4 0.3s ease-out;
        }
      `}</style>
    </>

  );
}
