import { useEffect, useRef, useState } from "react";
import { sendChatMessage } from "./api/chatApi";
import {
  getNotifications,
  markNotificationReadApi,
} from "./api/notificationApi";
import TasksDashboard from "./component/TaskDashboard.jsx";
import { useAuth } from "./context/AuthContext";

function App() {
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const audioRef = useRef(null);
  const audioUrlRef = useRef(null);
  const ttsRequestIdRef = useRef(0);
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [activeView, setActiveView] = useState("chat");
  const [failedRequest, setFailedRequest] = useState(null);
  const previousNotificationIds = useRef(new Set());
  const notificationsInitialized = useRef(false);
  const recognitionRef = useRef(null);
  const voiceRequestSentRef = useRef(false);
  const transcriptRef = useRef("");
  const wakeSocketRef = useRef(null);

  const { user, logout } = useAuth();
  const conversationActiveRef = useRef(false);
  const restartListeningRef = useRef(false);

  const startListening = () => {
    if (recognitionRef.current) return;

    const SpeechRecognition =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      alert("Speech recognition is not supported in this browser.");
      return;
    }

    // Stop the assistant's current audio if it is playing.
    stopSpeaking();

    const recognition = new SpeechRecognition();
    recognitionRef.current = recognition;

    recognition.lang = "en-US";
    recognition.interimResults = true;
    recognition.continuous = false;

    transcriptRef.current = "";
    voiceRequestSentRef.current = false;

    recognition.onstart = () => {
      setListening(true);
    };

    recognition.onresult = (event) => {
      let transcript = "";

      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript + " ";
      }

      transcript = transcript.trim();
      transcriptRef.current = transcript;

      if (transcript) {
        setMessage(transcript);
      }
    };

    recognition.onerror = (event) => {
      console.error("Speech recognition error:", event.error);
    };

    recognition.onend = () => {
      setListening(false);

      if (recognitionRef.current === recognition) {
        recognitionRef.current = null;
      }

      const transcript = transcriptRef.current.trim();

      if (transcript && !voiceRequestSentRef.current) {
        voiceRequestSentRef.current = true;

        // Wait for the AI response before resuming listening.
        restartListeningRef.current = false;
        sendMessage(transcript);
        return;
      }

      // Restart after an empty recognition session,
      // but only when conversation mode is active.
      if (
        conversationActiveRef.current &&
        restartListeningRef.current
      ) {
        restartListeningRef.current = false;

        setTimeout(() => {
          if (
            conversationActiveRef.current &&
            !recognitionRef.current
          ) {
            startListening();
          }
        }, 300);
      }
    };

    try {
      recognition.start();
    } catch (error) {
      recognitionRef.current = null;
      setListening(false);
      console.error("Could not start speech recognition:", error);
    }
  };

  const cleanSpeechText = (text) => {
    return String(text ?? "")
      // Remove Markdown code blocks but preserve their readable content
      .replace(/```[\s\S]*?```/g, (match) =>
        match.replace(/```[\w-]*\n?/g, "").replace(/```/g, "")
      )
      // Remove Markdown images and links, keeping link text
      .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      // Remove HTML tags
      .replace(/<[^>]*>/g, " ")
      // Remove Markdown heading, bold, italic and strikethrough markers
      .replace(/^\s{0,3}#{1,6}\s*/gm, "")
      .replace(/(\*\*|__|~~|\*|_)/g, "")
      // Speak common technical identifiers naturally
      .replace(/\btask_id\b/gi, "task ID")
      .replace(/\buser_id\b/gi, "user ID")
      .replace(/\bapi\b/gi, "A P I")
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      // Replace common separators with pauses
      .replace(/[|*_`~#=]+/g, " ")
      .replace(/[:;]+/g, ", ")
      .replace(/([.!?])\s*/g, "$1 ")
      // Remove other symbols while preserving letters, numbers and punctuation
      .replace(/[^\p{L}\p{N}\s.,!?'-]/gu, " ")
      .replace(/\s+/g, " ")
      .trim();
  };

  const stopSpeaking = () => {
    // Invalidate pending TTS requests
    ttsRequestIdRef.current++;

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current.src = "";
      audioRef.current = null;
    }

    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }

    sendAssistantSpeakingState(false);

    setSpeaking(false);
  };

  const speakResponse = async (text) => {
    const cleanText = cleanSpeechText(text);
    if (!cleanText) return;

    stopSpeaking();

    const requestId = ++ttsRequestIdRef.current;
    setSpeaking(true);

    try {
      const response = await fetch("http://127.0.0.1:5001/tts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ text: cleanText }),
      });

      if (!response.ok) {
        throw new Error(`Kokoro TTS failed: ${response.status}`);
      }

      const audioBlob = await response.blob();

      // If stopped while generating audio, don't play it.
      if (requestId !== ttsRequestIdRef.current) return;

      const audioUrl = URL.createObjectURL(audioBlob);
      const audio = new Audio(audioUrl);
      audio.onended = () => {
        sendAssistantSpeakingState(false);
        setSpeaking(false);
      };

      audioRef.current = audio;
      audioUrlRef.current = audioUrl;

      const cleanup = () => {
        if (audioRef.current === audio) {
          audioRef.current = null;
          audioUrlRef.current = null;
          setSpeaking(false);
        }

        sendAssistantSpeakingState(false);
        URL.revokeObjectURL(audioUrl);

        // Resume listening after the response finishes.
        if (conversationActiveRef.current) {
          restartListeningRef.current = true;

          setTimeout(() => {
            if (
              conversationActiveRef.current &&
              !recognitionRef.current
            ) {
              startListening();
            }
          }, 300);
        }
      };

      audio.onended = cleanup;
      audio.onerror = cleanup;

      sendAssistantSpeakingState(true);
      await audio.play();
    } catch (error) {
      if (requestId === ttsRequestIdRef.current) {
        setSpeaking(false);
        console.error("Kokoro TTS error:", error);
      }
    }
  };

  const fetchNotifications = async () => {
    try {
      const data = await getNotifications();

      const currentNotifications =
        data.notifications || [];

      const newNotifications = currentNotifications.filter(
        (notification) =>
          !previousNotificationIds.current.has(notification.id)
      );

      if (notificationsInitialized.current) {
        newNotifications.forEach((notification) => {
          speakResponse(
            `You have a reminder. ${notification.message}`
          );
        });
      }

      previousNotificationIds.current = new Set(
        currentNotifications.map((notification) => notification.id)
      );

      notificationsInitialized.current = true;

      setNotifications(currentNotifications);

    } catch (error) {
      console.error("Notification fetch error:", error);
    }
  };

  const sendAssistantSpeakingState = (isSpeaking) => {
    const socket = wakeSocketRef.current;

    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(
        JSON.stringify({
          type: "assistant_speaking",
          speaking: isSpeaking,
        })
      );
    }
  };

  useEffect(() => {
    fetchNotifications();

    const interval = setInterval(() => {
      fetchNotifications();
    }, 30000);

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    let socket;
    let reconnectTimer;
    let disposed = false;

    const connect = () => {
      if (disposed) return;

      socket = new WebSocket("ws://127.0.0.1:4000");
      wakeSocketRef.current = socket;

      socket.onopen = () => {
        console.log("Connected to Voxara wake-word WebSocket");
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);

          if (data.type === "wake_word_detected") {
            conversationActiveRef.current = true;
            restartListeningRef.current = true;
            startListening();
          }

          if (data.type === "speech_started") {
            // Ignore speech events until the wake word activates a conversation.
            if (!conversationActiveRef.current) return;

            console.log("Speech detected:", data.probability);

            // Stop Voxara only if audio is currently playing.
            if (audioRef.current) {
              stopSpeaking();
            }

            // Start recognition if it isn't already running.
            if (!recognitionRef.current) {
              restartListeningRef.current = true;
              startListening();
            }
          }

        } catch (error) {
          console.error("Invalid wake-word event:", error);
        }
      };

      socket.onerror = () => {
        // The close handler will retry if the connection fails.
      };

      socket.onclose = () => {
        if (!disposed) {
          reconnectTimer = setTimeout(connect, 2000);
        }
      };
    };

    connect();

    return () => {
      disposed = true;
      clearTimeout(reconnectTimer);

      if (socket) {
        socket.onclose = null;

        if (wakeSocketRef.current === socket) {
          wakeSocketRef.current = null;
        }

        socket.close();
      }
    };
  }, []);

  const markNotificationRead = async (id) => {
    try {
      await markNotificationReadApi(id);

      setNotifications((prev) =>
        prev.filter((notification) => notification.id !== id)
      );
    } catch (error) {
      console.error("Mark notification read error:", error);
    }
  };

  const renderMessage = (content) => {
    const lines = content
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    const tableHeaderIndex = lines.findIndex(
      (line) =>
        line.includes("| ID |") &&
        line.includes("Title") &&
        line.includes("Priority") &&
        line.includes("Status")
    );

    // Normal AI response
    if (tableHeaderIndex === -1) {
      return content;
    }

    // Find table rows
    const tableRows = lines
      .slice(tableHeaderIndex + 2)
      .filter((line) => line.startsWith("|"));

    const tasks = tableRows.map((row) => {
      const columns = row
        .split("|")
        .map((item) => item.trim())
        .filter(Boolean);

      return {
        id: columns[0],
        title: columns[1],
        priority: columns[2],
        status: columns[3],
        dueDate: columns[4] || "—",
      };
    });

    // Text before and after table
    const beforeTable = lines.slice(0, tableHeaderIndex);
    const afterTableStart =
      tableHeaderIndex + 2 + tableRows.length;

    const afterTable = lines.slice(afterTableStart);

    return (
      <div className="space-y-4">

        {/* Text before table */}
        {beforeTable.length > 0 && (
          <div className="space-y-1">
            {beforeTable.map((line, index) => (
              <p key={index}>{line}</p>
            ))}
          </div>
        )}

        {/* Task cards */}
        <div className="space-y-3">
          {tasks.map((task) => (
            <div
              key={task.id}
              className="rounded-2xl border border-slate-800 bg-slate-950/80 p-4 hover:border-slate-700 transition"
            >
              <div className="flex items-start gap-3">

                {/* Task ID */}
                <div className="w-9 h-9 shrink-0 rounded-xl bg-white text-slate-950 flex items-center justify-center text-sm font-bold">
                  #{task.id}
                </div>

                <div className="flex-1 min-w-0">

                  {/* Title */}
                  <h3 className="font-semibold text-slate-100 truncate">
                    {task.title}
                  </h3>

                  {/* Metadata */}
                  <div className="flex flex-wrap gap-2 mt-3">

                    {/* Priority */}
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-medium ${task.priority === "high"
                        ? "bg-red-500/10 text-red-400 border border-red-500/20"
                        : task.priority === "medium"
                          ? "bg-yellow-500/10 text-yellow-400 border border-yellow-500/20"
                          : "bg-slate-800 text-slate-400 border border-slate-700"
                        }`}
                    >
                      {task.priority}
                    </span>

                    {/* Status */}
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-medium ${task.status === "completed"
                        ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                        : "bg-blue-500/10 text-blue-400 border border-blue-500/20"
                        }`}
                    >
                      {task.status}
                    </span>

                    {/* Due date */}
                    {task.due_date && (
                      <span className="px-2.5 py-1 rounded-full text-xs bg-slate-800 text-slate-400 border border-slate-700">
                        Due: {new Date(task.due_date).toLocaleString()}
                      </span>
                    )}

                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Text after table */}
        {afterTable.length > 0 && (
          <div className="space-y-1">
            {afterTable.map((line, index) => (
              <p key={index}>{line}</p>
            ))}
          </div>
        )}

      </div>
    );
  };


  const sendMessage = async (voiceText) => {
    if (loading) return;

    // Reuse the failed request if the user retries the same message.
    const isRetry =
      failedRequest && message.trim() === failedRequest.message;

    const inputMessage = typeof voiceText === "string"
      ? voiceText
      : message;

    if (!inputMessage.trim() && !failedRequest) return;

    const userMessage = isRetry
      ? failedRequest.message
      : inputMessage.trim();

    const conversationHistory = isRetry
      ? failedRequest.conversationHistory
      : messages.map((msg) => ({
        role: msg.role,
        content: msg.content,
      }));

    const requestId = isRetry
      ? failedRequest.requestId
      : crypto.randomUUID();

    if (!isRetry) {
      setMessages((prev) => [
        ...prev,
        { role: "user", content: userMessage },
      ]);
      setMessage("");
    }

    setLoading(true);

    try {
      const data = await sendChatMessage(
        userMessage,
        conversationHistory,
        requestId
      );

      setFailedRequest(null);
      setNotifications(data.notifications || []);

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: data.response,
          tasks: data.tasks,
        },
      ]);

      speakResponse(data.response);
    } catch (error) {
      console.error(error);

      // Preserve the original ID for the next attempt.
      setFailedRequest({
        message: userMessage,
        conversationHistory,
        requestId,
      });

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content:
            "The request failed. Please reconnect and retry the same message.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };


  const suggestion = (text) => {
    setMessage(text);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col">

      {/* Header */}
      <header className="border-b border-slate-800 bg-slate-950/90">
        <div className="max-w-5xl mx-auto px-6 py-5 flex items-center justify-between">

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white text-slate-950 flex items-center justify-center font-bold text-lg">
              V
            </div>

            <div>
              <h1 className="font-bold text-lg">
                Voxara
              </h1>

              <p className="text-xs text-slate-500">
                AI Work Assistant
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveView("chat")}
              className={`rounded-lg px-3 py-2 text-sm transition ${activeView === "chat"
                ? "bg-white text-slate-950"
                : "bg-slate-900 text-slate-400 hover:text-white"
                }`}
            >
              Chat
            </button>

            <button
              onClick={() => setActiveView("tasks")}
              className={`rounded-lg px-3 py-2 text-sm transition ${activeView === "tasks"
                ? "bg-white text-slate-950"
                : "bg-slate-900 text-slate-400 hover:text-white"
                }`}
            >
              Tasks
            </button>

          </div>

          <div>
            <button
              onClick={async () => {
                try {
                  await logout();
                } catch (error) {
                  console.error("Logout failed:", error);
                }
              }}
              className="rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800"
            >
              Logout
            </button>
          </div>

          <div className="relative">
            {/* button */}
            <button
              onClick={() => setShowNotifications(!showNotifications)}
              className="relative w-10 h-10 rounded-full border border-slate-700 bg-slate-900 flex items-center justify-center hover:bg-slate-800 transition"
            >
              🔔

              {notifications.length > 0 && (
                <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-red-500 text-white text-xs flex items-center justify-center">
                  {notifications.length}
                </span>
              )}
            </button>

            {/* dropdown */}
            {showNotifications && (
              <div className="absolute right-0 top-12 w-[calc(100vw-2rem)] sm:w-80 rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden z-50">

                <div className="px-4 py-3 border-b border-slate-700 flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold text-white">
                      Notifications
                    </h3>
                    <p className="text-xs text-slate-500 mt-1">
                      {notifications.length === 0
                        ? "You're all caught up"
                        : `${notifications.length} unread`}
                    </p>
                  </div>

                  {notifications.length > 0 && (
                    <span className="w-2 h-2 rounded-full bg-red-400 animate-pulse" />
                  )}
                </div>

                <div className="max-h-80 overflow-y-auto">

                  {notifications.length === 0 ? (
                    <div className="p-6 text-center text-slate-400">
                      No notifications
                    </div>
                  ) : (
                    notifications.map((notification) => (
                      <div
                        key={notification.id}
                        onClick={() => markNotificationRead(notification.id)}
                        className="px-4 py-4 border-b border-slate-800 hover:bg-slate-800/60 transition cursor-pointer"
                      >
                        <div className="flex gap-3">

                          <div className="w-9 h-9 rounded-xl bg-red-500/10 text-red-400 flex items-center justify-center shrink-0 border border-red-500/10">
                            🔔
                          </div>

                          <div>
                            <p className="text-sm text-slate-200">
                              {notification.message}
                            </p>

                            {notification.due_date && (
                              <p className="text-xs text-slate-500 mt-1">
                                Due:{" "}
                                {new Date(
                                  notification.due_date
                                ).toLocaleString()}
                              </p>
                            )}
                          </div>

                        </div>
                      </div>
                    ))
                  )}

                </div>
              </div>
            )}
          </div>

        </div>
      </header>

      {/* Main */}
      <main
        className={`flex-1 max-w-4xl w-full mx-auto px-6 py-8 ${activeView === "tasks" ? "hidden" : ""
          }`}
      >

        {/* Voxara Voice Status - ALWAYS VISIBLE */}
        <div className="text-center mb-3">

          {/* V Icon */}
          <div
            className={`relative mx-auto w-20 h-20 rounded-full flex items-center justify-center
        transition-all duration-500
        ${listening
                ? "bg-red-500 shadow-[0_0_50px_rgba(239,68,68,0.5)]"
                : speaking
                  ? "bg-emerald-500 shadow-[0_0_50px_rgba(16,185,129,0.45)]"
                  : loading
                    ? "bg-slate-300 shadow-[0_0_40px_rgba(148,163,184,0.35)]"
                    : "bg-white"}
      `}
          >
            <span className="text-2xl font-bold text-slate-950">
              V
            </span>

            {/* Listening animation */}
            {listening && (
              <>
                <span className="absolute inset-0 rounded-full border-2 border-red-400 animate-ping" />
                <span className="absolute inset-[-8px] rounded-full border border-red-400/40 animate-pulse" />
              </>
            )}

            {/* Speaking animation */}
            {speaking && (
              <>
                <span className="absolute inset-0 rounded-full border-2 border-emerald-400 animate-pulse" />
                <span className="absolute -inset-2 rounded-full border border-emerald-400/30 animate-ping" />
              </>
            )}
          </div>

          {/* Status heading */}
          <h2 className="text-2xl font-bold mt-4 text-white">
            {listening
              ? "I'm listening..."
              : speaking
                ? "I'm speaking..."
                : loading
                  ? "I'm thinking..."
                  : "Voxara"}
          </h2>

          {/* Status subtitle */}
          <p className="text-slate-500 mt-1">
            {listening
              ? "Tell me what you need."
              : speaking
                ? "Here's what I found."
                : loading
                  ? "Working on your request..."
                  : "Your AI work assistant"}
          </p>

        </div>

        {messages.length === 0 && (
          <div className="mt-2">

            <h3 className="text-center text-lg font-semibold text-slate-200 mb-1">
              You neede to say "Hey Jarvis" to start the Voxara tasK assistant
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl mx-auto">

              <button
                onClick={() => suggestion("Show my pending tasks")}
                className="text-left p-4 rounded-2xl border border-slate-800 bg-slate-900/70 hover:bg-slate-800 hover:border-slate-700 transition"
              >
                <div className="text-lg mb-2">📋</div>
                <p className="font-medium text-slate-200">
                  Show my pending tasks
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  See what still needs to be done
                </p>
              </button>

              <button
                onClick={() => suggestion("Create a new task")}
                className="text-left p-4 rounded-2xl border border-slate-800 bg-slate-900/70 hover:bg-slate-800 hover:border-slate-700 transition"
              >
                <div className="text-lg mb-2">➕</div>
                <p className="font-medium text-slate-200">
                  Create a new task
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Add something to your work list
                </p>
              </button>

              <button
                onClick={() => suggestion("Check my reminders")}
                className="text-left p-4 rounded-2xl border border-slate-800 bg-slate-900/70 hover:bg-slate-800 hover:border-slate-700 transition"
              >
                <div className="text-lg mb-2">🔔</div>
                <p className="font-medium text-slate-200">
                  Check my reminders
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  See your pending reminders
                </p>
              </button>

              <button
                onClick={() => suggestion("Show my high priority tasks")}
                className="text-left p-4 rounded-2xl border border-slate-800 bg-slate-900/70 hover:bg-slate-800 hover:border-slate-700 transition"
              >
                <div className="text-lg mb-2">⚡</div>
                <p className="font-medium text-slate-200">
                  High priority tasks
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Focus on your most important work
                </p>
              </button>

            </div>
          </div>
        )}

        {/* Existing chat */}
        {messages.length > 0 && (
          <div className="space-y-6 pb-32">

            {messages.map((msg, index) => (
              <div
                key={index}
                className={`flex gap-3 animate-in fade-in slide-in-from-bottom-2 duration-300 ${msg.role === "user"
                  ? "justify-end"
                  : "justify-start"
                  }`}
              >

                {msg.role === "assistant" && (
                  <div className="w-9 h-9 shrink-0 rounded-xl bg-white text-slate-950 flex items-center justify-center font-bold">
                    V
                  </div>
                )}

                <div
                  className={`w-full sm:max-w-[75%] rounded-2xl px-4 py-3 leading-7 whitespace-pre-wrap shadow-sm transition-all duration-300 ${msg.role === "user"
                    ? "bg-white text-slate-950 shadow-white/5"
                    : "bg-slate-900/90 border border-slate-800 text-slate-200 shadow-black/20"
                    }`}
                >
                  <div className="space-y-4">

                    <p>{msg.content}</p>

                    {msg.tasks && msg.tasks.length > 0 && (
                      <div className="space-y-3 mt-4">

                        {msg.tasks.map((task) => (
                          <div
                            key={task.id}
                            className="rounded-xl border border-slate-700 bg-slate-950/70 p-4"
                          >
                            <div className="flex items-start gap-3">

                              <div className="w-8 h-8 shrink-0 rounded-lg bg-white text-slate-950 flex items-center justify-center text-sm font-bold">
                                {task.id}
                              </div>

                              <div className="flex-1">

                                <h3 className="font-semibold text-slate-100">
                                  {task.title}
                                </h3>

                                <div className="flex flex-wrap gap-2 mt-3">

                                  <span
                                    className={`px-2.5 py-1 rounded-full text-xs ${task.priority === "high"
                                      ? "bg-red-500/10 text-red-400"
                                      : task.priority === "medium"
                                        ? "bg-yellow-500/10 text-yellow-400"
                                        : "bg-slate-800 text-slate-400"
                                      }`}
                                  >
                                    {task.priority}
                                  </span>

                                  <span
                                    className={`px-2.5 py-1 rounded-full text-xs ${task.status === "completed"
                                      ? "bg-emerald-500/10 text-emerald-400"
                                      : "bg-blue-500/10 text-blue-400"
                                      }`}
                                  >
                                    {task.status}
                                  </span>

                                  {task.due_date && (
                                    <span className="px-2.5 py-1 rounded-full text-xs bg-slate-800 text-slate-400">
                                      Due: {task.due_date}
                                    </span>
                                  )}

                                </div>

                              </div>
                            </div>
                          </div>
                        ))}

                      </div>
                    )}

                  </div>
                </div>

              </div>
            ))}

            {/* Thinking */}
            {loading && (
              <div className="flex items-center gap-3">

                <div className="w-9 h-9 rounded-xl bg-white text-slate-950 flex items-center justify-center font-bold">
                  V
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-2xl px-5 py-3 text-slate-400 flex items-center gap-2">
                  <span>Voxara is thinking</span>

                  <span className="flex gap-1">
                    <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce [animation-delay:0ms]" />
                    <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce [animation-delay:150ms]" />
                    <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce [animation-delay:300ms]" />
                  </span>
                </div>
              </div>
            )}

          </div>
        )}
      </main>

      {activeView === "tasks" && <TasksDashboard />}

      {/* Input */}
      {activeView === "chat" && (
        <div className="fixed bottom-0 left-0 right-0 bg-slate-950/95 backdrop-blur border-t border-slate-800">

          <div className="max-w-4xl mx-auto px-6 py-4">

            <div className="flex gap-3">

              <input
                type="text"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    sendMessage();
                  }
                }}
                placeholder="Ask Voxara anything about your tasks..."
                disabled={loading}
                className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-4 py-3.5 outline-none text-white placeholder:text-slate-600 focus:border-slate-600 disabled:opacity-50"
              />

              <button
                onClick={sendMessage}
                disabled={loading || !message.trim()}
                className="px-6 rounded-xl bg-white text-slate-950 font-semibold hover:bg-slate-200 transition disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {loading ? "..." : "Send"}
              </button>

              {speaking && (
                <button
                  onClick={stopSpeaking}
                  className="px-4 rounded-xl bg-red-500 text-white font-semibold hover:bg-red-600 transition"
                  aria-label="Stop speaking"
                >
                  ⏹ Stop
                </button>
              )}

              <button
                onClick={startListening}
                disabled={loading || listening}
                className={`px-4 rounded-xl font-semibold transition ${listening
                  ? "bg-red-500 text-white"
                  : "bg-slate-800 text-white hover:bg-slate-700"
                  }`}
              >
                {listening ? "🔴" : "🎙️"}
              </button>

            </div>

            <p className="text-center text-xs text-slate-600 mt-3">
              Voxara can manage your tasks using AI + MCP
            </p>

          </div>

        </div>
      )}

    </div>
  );
}

export default App;