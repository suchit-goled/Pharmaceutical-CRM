import { useEffect, useRef, useState } from "react";
import api from "../../services/api";

import { Bot, User, Send, Sparkles } from "lucide-react";

import { useAppDispatch, useAppSelector } from "../../store/hooks";
import { updateField } from "./interactionSlice";
import { addMessage } from "../../store/chatSlice";

interface ChatMessage {
  role: "user" | "assistant";
  text: string;
}

export default function PharmaAIAssistant() {
  const dispatch = useAppDispatch();

  const interaction = useAppSelector(
    (state) => state.interaction
  );

  const history = useAppSelector(
    (state)=>state.chat.messages
);
  const [loading, setLoading] = useState(false);

  const [message, setMessage] = useState("");

  const chatContainerRef = useRef<HTMLDivElement>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      text:
        "Hi, I'm PharmaAI Assistant.\n\nI can edit CRM fields, rewrite summaries, explain AI decisions, and generate follow-up content.",
    },
  ]);

  useEffect(() => {
    if (messages.length <= 1) return;
    const container = chatContainerRef.current;
    if (!container) return;
    container.scrollTo({
      top: container.scrollHeight,
      behavior: "smooth",
    });
  }, [messages.length, loading]);

  const quickActions = [
    "Rewrite Summary",
    "Explain Sentiment",
    "Generate Follow-up Email",
    "Check Missing Fields",
    "Generate Next Visit Plan",
    "Improve Notes",
  ];

  async function send(text: string) {
  if (!text.trim()) return;

  // Add user message to UI
  setMessages((prev) => [
    ...prev,
    {
      role: "user",
      text,
    },
  ]);

  // Save user message in Redux history
  dispatch(
    addMessage({
      role: "user",
      content: text,
    })
  );

  setLoading(true);
  setMessage("");

  try {
    console.log({
      interaction,
      message: text,
      history,
    });

    const res = await api.post(
      "/assistant",
      {
        interaction,
        message: text,
        history,
      }
    );

    const assistant = res.data;
    console.log("Assistant Response:", assistant);

    // Prefer generated content (email, WhatsApp, etc.)
    const generated =
  typeof assistant.generated === "string"
    ? assistant.generated
    : "";

const reply =
  generated.trim().length > 0
    ? generated
    : assistant.reply;

    // Add AI reply to UI
    setMessages((prev) => [
      ...prev,
      {
        role: "assistant",
        text: reply,
      },
    ]);

    // Save AI reply in Redux history
    dispatch(
      addMessage({
        role: "assistant",
        content: reply,
      })
    );

    // Apply AI field updates
    if (
      assistant.updates &&
      assistant.updates.length > 0
    ) {
      assistant.updates.forEach((u: any) => {
        dispatch(
          updateField({
            field: u.field,
            value: u.value,
          })
        );
      });
    }
  } catch (err) {
    console.error(err);

    setMessages((prev) => [
      ...prev,
      {
        role: "assistant",
        text: "Something went wrong.",
      },
    ]);
  } finally {
    setLoading(false);
  }
}
  return (
    <div className="flex flex-col h-full min-h-0 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)]">

      {/* Header */}
      <div className="flex items-center justify-between border-b border-[var(--color-border)] px-4 py-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
            <Bot size={18} />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
              PharmaAI Assistant
            </h2>
            <p className="text-xs text-[var(--color-text-secondary)]">
              AI-powered visit documentation & CRM assistant
            </p>
          </div>
        </div>
        <Sparkles size={16} className="text-[var(--color-primary)]" />
      </div>

      {/* Quick Actions */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--color-border)] bg-[var(--color-muted)]/50 px-4 py-2.5 shrink-0">
        {quickActions.map((action) => (
          <button
            key={action}
            type="button"
            onClick={() => send(action)}
            disabled={loading}
            className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1 text-xs font-medium text-[var(--color-text-primary)] transition-colors hover:border-[var(--color-primary)] hover:bg-[var(--color-primary-soft)] hover:text-[var(--color-primary)] disabled:opacity-50"
          >
            {action}
          </button>
        ))}
      </div>

      {/* Chat Messages */}
      <div
        ref={chatContainerRef}
        className="flex-1 min-h-0 overflow-y-auto bg-[var(--color-background)] p-4 space-y-4"
      >
        {messages.map((msg, index) => (
          <div
            key={index}
            className={`flex ${
              msg.role === "user" ? "justify-end" : "justify-start"
            }`}
          >
            <div
              className={`max-w-[85%] rounded-[var(--radius-lg)] px-3.5 py-2.5 text-sm ${
                msg.role === "user"
                  ? "bg-[var(--color-primary)] text-white"
                  : "bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-primary)]"
              }`}
            >
              <div className="mb-1.5 flex items-center gap-1.5">
                {msg.role === "assistant" ? (
                  <Bot size={14} className="text-[var(--color-primary)]" />
                ) : (
                  <User size={14} className="text-white/90" />
                )}
                <span className="text-[11px] font-semibold opacity-80">
                  {msg.role === "assistant" ? "PharmaAI" : "You"}
                </span>
              </div>
              <p className="whitespace-pre-wrap text-sm leading-relaxed">
                {msg.text}
              </p>
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex justify-start">
            <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2.5">
              <div className="flex items-center gap-2 text-xs font-medium text-[var(--color-text-secondary)]">
                <Bot size={14} className="text-[var(--color-primary)]" />
                <span>PharmaAI is thinking...</span>
              </div>
              <div className="mt-2 flex gap-1.5">
                <div className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--color-primary)]" />
                <div className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--color-primary)] [animation-delay:0.2s]" />
                <div className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--color-primary)] [animation-delay:0.4s]" />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Input Composer */}
      <div className="border-t border-[var(--color-border)] bg-[var(--color-surface)] p-3 shrink-0">
        <div className="flex gap-2">
          <input
            type="text"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(message);
              }
            }}
            placeholder="Ask PharmaAI to edit fields, rewrite summary, or draft follow-up..."
            className="h-10 flex-1 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-background)] px-3 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-secondary)] outline-none focus:border-[var(--color-primary)] focus:ring-2 focus:ring-[var(--color-primary)]/20"
          />
          <button
            type="button"
            onClick={() => send(message)}
            disabled={loading || !message.trim()}
            className="inline-flex h-10 items-center gap-1.5 rounded-[var(--radius-md)] bg-[var(--color-primary)] px-4 text-sm font-medium text-white transition-colors hover:bg-[var(--color-primary-hover)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send size={15} />
            Send
          </button>
        </div>
        <p className="mt-2 text-[11px] text-[var(--color-text-secondary)]">
          Try: <span className="font-medium text-[var(--color-text-primary)]">"Change hospital to Apollo Hospital"</span> or <span className="font-medium text-[var(--color-text-primary)]">"Generate a follow-up email"</span>
        </p>
      </div>
    </div>
  );
}