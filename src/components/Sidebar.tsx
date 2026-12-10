import {
  FileText,
  MessageSquare,
  PanelLeftClose,
  Plus,
  Trash2,
} from 'lucide-react';
import type { ChatSession, DocumentHistoryItem } from '../types';
import { formatTimestamp } from '../utils/parser';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  chatSessions: ChatSession[];
  activeChatId: string | null;
  onSelectChat: (id: string) => void;
  onDeleteChat: (id: string) => void;
  history: DocumentHistoryItem[];
  activeDocId: string | null;
  onSelectDocument: (id: string) => void;
  onDeleteDocument: (id: string) => void;
  onNewSession: () => void;
  onClearAllHistory: () => void;
}

export function Sidebar({
  isOpen,
  onClose,
  chatSessions,
  activeChatId,
  onSelectChat,
  onDeleteChat,
  history,
  activeDocId,
  onSelectDocument,
  onDeleteDocument,
  onNewSession,
  onClearAllHistory,
}: SidebarProps) {
  const hasAnyHistory = chatSessions.length > 0 || history.length > 0;

  return (
    <>
      {/* Mobile overlay backdrop */}
      {isOpen && (
        <div
          onClick={onClose}
          aria-hidden="true"
          className="fixed inset-0 z-30 bg-black/30 backdrop-blur-[1px] transition-opacity lg:hidden"
        />
      )}

      <aside
        aria-label="Assistant and document history sidebar"
        className={`fixed inset-y-0 left-0 z-40 flex h-full flex-col border-r border-[#E1E7F0] bg-[#F0F4F9] transition-transform duration-200 ease-out dark:border-[#2A2D32] dark:bg-[#1E1F20] lg:static lg:z-auto lg:shrink-0 lg:transition-[width,opacity] lg:duration-200 ${
          isOpen
            ? 'w-[276px] translate-x-0 opacity-100'
            : 'w-[276px] -translate-x-full opacity-0 pointer-events-none lg:w-0 lg:translate-x-0 lg:overflow-hidden lg:border-r-0'
        }`}
      >
        <div className="flex h-full w-[276px] flex-col">
          {/* Sidebar top controls */}
          <div className="flex items-center justify-between px-4 pt-3.5 pb-2">
            <span className="font-display text-sm font-semibold tracking-tight text-[#1F1F1F] dark:text-[#E3E3E3] whitespace-nowrap">
              History
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="flex h-9 w-9 items-center justify-center rounded-full text-[#5F6368] transition-colors hover:bg-[#DFE6F0] hover:text-[#1F1F1F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8] dark:text-[#9AA0A6] dark:hover:bg-[#2C2E33] dark:hover:text-[#E3E3E3]"
            >
              <PanelLeftClose className="h-[18px] w-[18px]" />
            </button>
          </div>

          {/* Primary + New Chat / Document CTA */}
          <div className="px-3.5 pt-2 pb-4">
            <button
              type="button"
              onClick={onNewSession}
              className="flex w-full items-center gap-2.5 rounded-full bg-[#DDE7F6] px-4 py-2.5 text-sm font-medium text-[#0B57D0] transition-colors duration-150 hover:bg-[#D0E0F6] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8] dark:bg-[#282A2E] dark:text-[#A8C7FA] dark:hover:bg-[#32353B] whitespace-nowrap"
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span>New Chat</span>
            </button>
          </div>

          {/* Clear All bar when history exists */}
          {hasAnyHistory && (
            <div className="flex items-center justify-between px-4 pb-2">
              <span className="text-xs font-medium text-[#5F6368] dark:text-[#9AA0A6]">
                Saved locally
              </span>
              <button
                type="button"
                onClick={onClearAllHistory}
                className="text-xs text-[#5F6368] transition-colors hover:text-[#1F1F1F] focus-visible:outline-none focus-visible:underline dark:text-[#9AA0A6] dark:hover:text-[#E3E3E3] whitespace-nowrap"
              >
                Clear all
              </button>
            </div>
          )}

          {/* Scrollable Chat + Document History Lists */}
          <div className="flex-1 overflow-y-auto px-2.5 pb-4 space-y-5">
            {!hasAnyHistory ? (
              <div className="px-3 py-6 text-left">
                <p className="text-xs leading-relaxed text-[#5F6368] dark:text-[#9AA0A6]">
                  Your assistant conversations and processed PDFs appear here automatically so you can pick up right where you left off.
                </p>
              </div>
            ) : (
              <>
                {/* Recent Chats */}
                {chatSessions.length > 0 && (
                  <div>
                    <p className="px-2.5 pb-1.5 text-[11px] font-medium text-[#5F6368] dark:text-[#9AA0A6]">
                      Recent chats
                    </p>
                    <ul className="space-y-1">
                      {chatSessions.map((session) => {
                        const isActive = session.id === activeChatId;
                        return (
                          <li key={session.id} className="group relative">
                            <button
                              type="button"
                              onClick={() => onSelectChat(session.id)}
                              className={`flex w-full items-start gap-2.5 rounded-xl px-3 py-2.5 pr-9 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8] ${
                                isActive
                                  ? 'bg-[#D3E3FD] text-[#041E49] dark:bg-[#004A77]/45 dark:text-[#D3E3FD]'
                                  : 'text-[#1F1F1F] hover:bg-[#E4EBF4] dark:text-[#E3E3E3] dark:hover:bg-[#282A2E]'
                              }`}
                            >
                              <MessageSquare
                                className={`mt-0.5 h-4 w-4 shrink-0 ${
                                  isActive
                                    ? 'text-[#0B57D0] dark:text-[#8AB4F8]'
                                    : 'text-[#5F6368] dark:text-[#9AA0A6]'
                                }`}
                              />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-medium leading-snug">
                                  {session.title}
                                </p>
                                <p className="mt-0.5 truncate text-xs text-[#5F6368] dark:text-[#9AA0A6] tabular-nums">
                                  {formatTimestamp(session.updatedAt)}
                                </p>
                              </div>
                            </button>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteChat(session.id);
                              }}
                              aria-label={`Delete chat "${session.title}"`}
                              title="Delete chat"
                              className="absolute top-1/2 right-1.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[#5F6368] opacity-0 transition-all hover:bg-[#CFD9E6] hover:text-[#B3261E] focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8] group-hover:opacity-100 dark:text-[#9AA0A6] dark:hover:bg-[#3A3D45] dark:hover:text-[#F2B8B5]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                {/* Recent PDF Documents */}
                {history.length > 0 && (
                  <div>
                    <p className="px-2.5 pb-1.5 text-[11px] font-medium text-[#5F6368] dark:text-[#9AA0A6]">
                      Processed PDFs
                    </p>
                    <ul className="space-y-1">
                      {history.map((item) => {
                        const isActive = item.id === activeDocId;
                        return (
                          <li key={item.id} className="group relative">
                            <button
                              type="button"
                              onClick={() => onSelectDocument(item.id)}
                              className={`flex w-full items-start gap-2.5 rounded-xl px-3 py-2.5 pr-9 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8] ${
                                isActive
                                  ? 'bg-[#D3E3FD] text-[#041E49] dark:bg-[#004A77]/45 dark:text-[#D3E3FD]'
                                  : 'text-[#1F1F1F] hover:bg-[#E4EBF4] dark:text-[#E3E3E3] dark:hover:bg-[#282A2E]'
                              }`}
                            >
                              <FileText
                                className={`mt-0.5 h-4 w-4 shrink-0 ${
                                  isActive
                                    ? 'text-[#0B57D0] dark:text-[#8AB4F8]'
                                    : 'text-[#5F6368] dark:text-[#9AA0A6]'
                                }`}
                              />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-medium leading-snug">
                                  {item.fileName}
                                </p>
                                <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-[#5F6368] dark:text-[#9AA0A6] tabular-nums">
                                  <span className="truncate">{item.result.document_type}</span>
                                  <span aria-hidden="true">·</span>
                                  <span className="shrink-0">{formatTimestamp(item.createdAt)}</span>
                                </p>
                              </div>
                            </button>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteDocument(item.id);
                              }}
                              aria-label={`Remove ${item.fileName} from history`}
                              title="Remove from history"
                              className="absolute top-1/2 right-1.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[#5F6368] opacity-0 transition-all hover:bg-[#CFD9E6] hover:text-[#B3261E] focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8] group-hover:opacity-100 dark:text-[#9AA0A6] dark:hover:bg-[#3A3D45] dark:hover:text-[#F2B8B5]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
