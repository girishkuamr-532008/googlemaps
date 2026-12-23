import React, { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { ExternalLink, Loader2, MapPin, Send, Trash2 } from 'lucide-react';
import type { ChatMessageRecord, TripItinerary } from '../types/travel.ts';

interface ChatPanelProps {
  messages: ChatMessageRecord[];
  isSending: boolean;
  onSendMessage: (message: string) => void;
  onClearHistory: () => void;
  activeTrip: TripItinerary | null;
  isSignedIn: boolean;
}

const STARTER_QUESTIONS = [
  'Suggest scenic coffee stops along this route',
  'Where should we stop for dinner with local food?',
  'Find quiet viewpoints for sunset photography',
];

export function ChatPanel({
  messages,
  isSending,
  onSendMessage,
  onClearHistory,
  activeTrip,
  isSignedIn,
}: ChatPanelProps) {
  const [input, setInput] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isSending]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isSending) return;
    setInput('');
    onSendMessage(trimmed);
  };

  return (
    <div className="flex flex-col h-full min-h-[420px]">
      <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h3 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
            Travel Agent Chat
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {activeTrip
              ? `Context: ${activeTrip.origin} to ${activeTrip.destination}`
              : 'Ask for stops, restaurants, hotels, or route tips'}
          </p>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto space-y-4 pr-1 planner-scroll max-h-[440px]">
        {messages.length === 0 ? (
          <div className="py-6 space-y-4">
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Ask follow-up questions about your road trip. Responses use Google Maps grounding to
              surface real places and direct map links.
            </p>
            <div className="space-y-2">
              {STARTER_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onSendMessage(q)}
                  disabled={isSending}
                  className="w-full text-left px-3 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100/80 dark:bg-slate-800/70 hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
            {!isSignedIn && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Sign in to save conversation history across sessions.
              </p>
            )}
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[92%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100'
                }`}
              >
                {msg.role === 'user' ? (
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                ) : (
                  <div className="prose prose-sm dark:prose-invert max-w-none prose-p:my-1.5 prose-ul:my-1.5 prose-li:my-0.5">
                    <ReactMarkdown>{msg.content}</ReactMarkdown>
                  </div>
                )}
              </div>

              {msg.role === 'assistant' && msg.places && msg.places.length > 0 && (
                <div className="mt-2 max-w-[92%] space-y-1.5">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Verified Google Maps places
                  </p>
                  <div className="flex flex-col gap-1.5">
                    {msg.places.slice(0, 6).map((place) => (
                      <a
                        key={place.url}
                        href={place.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group flex items-start justify-between gap-2 px-3 py-2 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700/80 rounded-lg hover:border-[#2563EB] transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-900 dark:text-white group-hover:text-[#2563EB] truncate">
                            <MapPin className="w-3 h-3 shrink-0 text-[#14B8A6]" />
                            <span className="truncate">{place.name}</span>
                          </div>
                          {place.reviewSnippets && place.reviewSnippets[0] && (
                            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                              "{place.reviewSnippets[0]}"
                            </p>
                          )}
                        </div>
                        <ExternalLink className="w-3 h-3 shrink-0 text-slate-400 group-hover:text-[#2563EB] mt-0.5" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))
        )}

        {isSending && (
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 py-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2563EB]" />
            <span>Checking routes and places on Google Maps...</span>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about a stop, detour, or restaurant..."
          disabled={isSending}
          className="flex-1 h-10 px-3 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
        />
        <button
          type="submit"
          disabled={isSending || !input.trim()}
          className="h-10 px-4 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors shrink-0 cursor-pointer"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
