import React, { useEffect, useRef, useState } from 'react';
import { Send, Trash2 } from 'lucide-react';

// The right-hand panel shared by tickets and tasks: optional tabs, a
// chronological feed (oldest first, newest at the bottom) mixing comments with
// change-log events, and a composer pinned underneath.

export interface FeedEntry {
  id: string;
  kind: 'comment' | 'event';
  at: string; // ISO timestamp
  author: string;
  mine?: boolean;
  badge?: string; // small label next to the author, e.g. "Client"
  content: React.ReactNode; // comment text, or the event sentence
  tone?: 'default' | 'internal';
  onDelete?: () => void;
}

export function PanelShell({
  title,
  tabs,
  children,
}: {
  title?: string;
  tabs?: { key: string; label: React.ReactNode; active: boolean; onClick: () => void }[];
  children: React.ReactNode;
}) {
  return (
    <div className="flex h-[32rem] flex-col rounded-xl border border-gray-200 bg-white lg:h-full">
      <div className="flex shrink-0 items-center gap-5 border-b border-gray-100 px-5">
        {tabs ? (
          tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={t.onClick}
              className={`-mb-px border-b-2 py-3 text-sm font-semibold transition-colors ${
                t.active ? 'border-brand-700 text-brand-700' : 'border-transparent text-gray-400 hover:text-gray-600'
              }`}
            >
              {t.label}
            </button>
          ))
        ) : (
          <h3 className="py-3 text-sm font-semibold text-brand-700">{title}</h3>
        )}
      </div>
      {children}
    </div>
  );
}

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

const dayKey = (iso: string) => new Date(iso).toDateString();

function dayLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');
}

export function FeedList({ entries, emptyText }: { entries: FeedEntry[]; emptyText: string }) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const lastCount = useRef(0);

  // Jump to the newest entry on first load and whenever the feed grows
  useEffect(() => {
    if (entries.length !== lastCount.current) {
      bottomRef.current?.scrollIntoView({ behavior: lastCount.current === 0 ? 'auto' : 'smooth', block: 'end' });
      lastCount.current = entries.length;
    }
  }, [entries.length]);

  return (
    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4">
      {entries.length === 0 && <p className="py-8 text-center text-sm text-gray-400">{emptyText}</p>}
      {entries.map((e, i) => {
        const newDay = i === 0 || dayKey(entries[i - 1].at) !== dayKey(e.at);
        return (
          <React.Fragment key={e.id}>
            {newDay && (
              <div className="flex items-center gap-3 pt-1 text-[11px] font-medium text-gray-400">
                <span className="h-px flex-1 bg-gray-100" />
                {dayLabel(e.at)}
                <span className="h-px flex-1 bg-gray-100" />
              </div>
            )}
            {e.kind === 'event' ? (
              <div className="flex items-start justify-between gap-3 text-xs leading-5 text-gray-500">
                <span className="min-w-0">
                  <span className="font-medium text-gray-700">{e.mine ? 'You' : e.author}</span> {e.content}
                </span>
                <span className="num shrink-0 text-gray-400" title={new Date(e.at).toLocaleString('en-GB')}>
                  {time(e.at)}
                </span>
              </div>
            ) : (
              <div className="group flex gap-2.5">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                    e.tone === 'internal' ? 'bg-amber-200 text-amber-900' : e.mine ? 'bg-brand-700 text-white' : 'bg-gray-200 text-gray-700'
                  }`}
                >
                  {initials(e.author) || '?'}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="text-sm font-semibold text-gray-800">{e.author}</span>
                    {e.badge && (
                      <span className="rounded bg-gray-100 px-1.5 py-px text-[10px] font-medium uppercase tracking-wide text-gray-500">
                        {e.badge}
                      </span>
                    )}
                    <span className="num text-xs text-gray-400" title={new Date(e.at).toLocaleString('en-GB')}>
                      {time(e.at)}
                    </span>
                    {e.onDelete && (
                      <button
                        type="button"
                        onClick={e.onDelete}
                        aria-label="Delete"
                        className="ml-auto text-gray-300 opacity-0 transition hover:text-red-600 focus:opacity-100 group-hover:opacity-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <div
                    className={`mt-0.5 whitespace-pre-wrap break-words text-sm text-gray-700 ${
                      e.tone === 'internal' ? 'rounded-lg bg-amber-50 px-3 py-2' : ''
                    }`}
                  >
                    {e.content}
                  </div>
                </div>
              </div>
            )}
          </React.Fragment>
        );
      })}
      <div ref={bottomRef} />
    </div>
  );
}

export function Composer({
  placeholder,
  onSend,
  sending,
  hint,
  tone = 'default',
  submitLabel = 'Send',
}: {
  placeholder: string;
  onSend: (text: string) => Promise<unknown> | void;
  sending: boolean;
  hint?: React.ReactNode;
  tone?: 'default' | 'internal';
  submitLabel?: string;
}) {
  const [draft, setDraft] = useState('');
  const internal = tone === 'internal';

  async function submit() {
    const text = draft.trim();
    if (!text || sending) return;
    try {
      await onSend(text);
      setDraft('');
    } catch {
      // The caller toasts the error; keep the draft so nothing is lost
    }
  }

  return (
    <div className={`shrink-0 border-t p-3 ${internal ? 'border-amber-200 bg-amber-50/60' : 'border-gray-100'}`}>
      <div
        className={`rounded-lg border bg-white focus-within:ring-2 ${
          internal ? 'border-amber-300 focus-within:ring-amber-200' : 'border-gray-300 focus-within:ring-brand-500/40'
        }`}
      >
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            // Enter sends, Shift+Enter is a newline
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder={placeholder}
          rows={3}
          className="block w-full resize-none rounded-lg bg-transparent px-3 pt-2.5 text-sm placeholder-gray-400 focus:outline-none"
        />
        <div className="flex items-center justify-between gap-2 px-2 pb-2">
          <span className="px-1 text-[11px] text-gray-400">{hint}</span>
          <button
            type="button"
            onClick={submit}
            disabled={!draft.trim() || sending}
            className="flex items-center gap-1.5 rounded-md bg-brand-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
            {submitLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
