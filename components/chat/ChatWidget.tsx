"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { MessageCircle, Send, X } from "lucide-react";
import { FormattedReply } from "./FormattedReply";

// The Worker allows localhost for development; production stays opt-in via NEXT_PUBLIC_CHAT_URL.
const chatUrl =
  process.env.NEXT_PUBLIC_CHAT_URL ??
  (process.env.NODE_ENV === "development" ? "https://portfolio-chat.dnyaneshnerkar6.workers.dev" : "");

type Message = { role: "user" | "assistant"; content: string };

const SUGGESTIONS = ["What does Dnyanesh do now?", "Which MDM tools has he used?", "Tell me about his projects"];
const MAX_CHARS = 1000; // matches the Worker's limit
const HISTORY = 20; // messages sent with each question; the Worker drops anything older

export function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Show the start of a new answer (long lists would otherwise open at their last line); otherwise stay at the bottom.
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const last = Array.from(list.querySelectorAll<HTMLElement>("[data-message]")).at(-1);
    const answerJustArrived = !pending && messages.at(-1)?.role === "assistant" && last;
    list.scrollTo({ top: answerJustArrived ? last.offsetTop - 12 : list.scrollHeight });
  }, [messages, pending]);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!chatUrl) return null;

  async function ask(text: string) {
    const question = text.trim();
    if (!question || pending) return;
    const history = messages;
    const next: Message[] = [...history, { role: "user", content: question }];
    setMessages(next);
    setInput("");
    setError("");
    setPending(true);
    try {
      const response = await fetch(chatUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next.slice(-HISTORY) }),
      });
      const data = (await response.json().catch(() => ({}))) as { reply?: string; error?: string };
      if (!response.ok || !data.reply) {
        throw new Error(response.status === 429 ? "busy" : data.error === "timeout" ? "timeout" : "failed");
      }
      setMessages([...next, { role: "assistant", content: data.reply }]);
    } catch (err) {
      // Put the question back so the visitor can retry without retyping it.
      setMessages(history);
      setInput(question);
      setError(
        err instanceof Error && err.message === "busy"
          ? "Lots of questions right now. Please wait a minute and try again."
          : err instanceof Error && err.message === "timeout"
            ? "That's taking longer than expected. Please try again in a moment."
          : "Sorry, I couldn't answer just now. Please try again.",
      );
    } finally {
      setPending(false);
      inputRef.current?.focus();
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void ask(input);
  }

  return (
    <>
      {open && (
        <div
          id="profile-chat"
          role="dialog"
          aria-label="Ask about Dnyanesh"
          className="fixed bottom-24 right-4 z-40 flex h-[min(34rem,calc(100dvh-8rem))] w-[min(26rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-card border border-border bg-bg shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-border bg-surface px-4 py-3">
            <div>
              <p className="font-heading font-bold">Ask about Dnyanesh</p>
              <p className="text-xs text-muted">AI answers from his résumé. Can make mistakes.</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                buttonRef.current?.focus();
              }}
              aria-label="Close chat"
              className="grid size-11 place-items-center rounded-lg hover:bg-surface-2"
            >
              <X aria-hidden className="size-5" />
            </button>
          </div>

          <div ref={listRef} aria-live="polite" className="relative flex-1 space-y-3 overflow-y-auto px-4 py-4">
            <p className="max-w-[85%] rounded-lg border border-border bg-surface px-3 py-2 text-sm">
              Hi! Ask me about Dnyanesh&apos;s experience, skills, projects or education.
            </p>
            {messages.length === 0 && (
              <div className="flex flex-wrap gap-2">
                {SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => void ask(suggestion)}
                    className="min-h-11 rounded-lg border border-border px-3 py-1.5 text-left text-sm hover:border-accent"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            )}
            {messages.map((message, index) =>
              message.role === "user" ? (
                <p
                  key={index}
                  data-message
                  className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap rounded-lg bg-accent px-3 py-2 text-sm text-on-accent"
                >
                  <span className="sr-only">You: </span>
                  {message.content}
                </p>
              ) : (
                <div
                  key={index}
                  data-message
                  className="w-fit max-w-[92%] rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm leading-relaxed"
                >
                  <span className="sr-only">Assistant: </span>
                  <FormattedReply text={message.content} />
                </div>
              ),
            )}
            {pending && <p className="text-sm text-muted">Thinking…</p>}
          </div>

          <form onSubmit={onSubmit} className="border-t border-border p-3">
            {error && (
              <p role="alert" className="mb-2 text-sm text-muted">
                {error}
              </p>
            )}
            <div className="flex gap-2">
              <label htmlFor="profile-chat-input" className="sr-only">
                Your question
              </label>
              <input
                id="profile-chat-input"
                ref={inputRef}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                maxLength={MAX_CHARS}
                autoComplete="off"
                placeholder="Ask a question…"
                className="min-h-11 flex-1 rounded-lg border border-border bg-surface px-3 text-base text-text placeholder:text-muted focus:border-accent focus:outline-none"
              />
              <button
                type="submit"
                disabled={pending || !input.trim()}
                aria-label="Send question"
                className="grid size-11 place-items-center rounded-lg bg-accent text-on-accent transition hover:brightness-110 disabled:opacity-60"
              >
                <Send aria-hidden className="size-4" />
              </button>
            </div>
          </form>
        </div>
      )}

      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls="profile-chat"
        aria-label={open ? "Close chat" : "Ask about Dnyanesh"}
        className="fixed bottom-4 right-4 z-40 inline-flex min-h-14 items-center gap-2 rounded-full bg-accent px-5 font-medium text-on-accent shadow-lg transition hover:brightness-110"
      >
        {open ? <X aria-hidden className="size-5" /> : <MessageCircle aria-hidden className="size-5" />}
        <span className="hidden sm:inline">{open ? "Close" : "Ask about me"}</span>
      </button>
    </>
  );
}
