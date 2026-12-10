import {
  Calendar,
  Check,
  FileSpreadsheet,
  FileText,
  Mail,
  MessageSquare,
  MoreVertical,
  Send,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { WebhookConfig, WorkspaceView } from '../types';

interface RightToolsMenuProps {
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  onUploadPdf: () => void;
  webhookConfig: WebhookConfig;
  onSaveWebhooks: (config: WebhookConfig) => void;
  counts: {
    gmail: number;
    telegram: number;
    calendar: number;
    tasks: number;
  };
}

export function RightToolsMenu({
  activeView,
  onSelectView,
  onUploadPdf,
  webhookConfig,
  onSaveWebhooks,
  counts,
}: RightToolsMenuProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [webhookModalOpen, setWebhookModalOpen] = useState(false);
  const [draftConfig, setDraftConfig] = useState<WebhookConfig>(webhookConfig);
  const [savedNotice, setSavedNotice] = useState(false);

  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDraftConfig(webhookConfig);
  }, [webhookConfig]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const menuItems: {
    id: WorkspaceView;
    label: string;
    description: string;
    icon: typeof Mail;
    count?: number;
  }[] = [
    {
      id: 'home',
      label: 'Personal AI Assistant',
      description: 'Chat, plan your day, analyze PDFs & ask anything',
      icon: MessageSquare,
    },
    {
      id: 'gmail',
      label: 'Gmail Reading & Triage',
      description: 'Summarize emails, extract tasks & draft replies',
      icon: Mail,
      count: counts.gmail,
    },
    {
      id: 'telegram',
      label: 'Telegram Alerts & Digest',
      description: 'Draft briefings and push updates to Telegram',
      icon: Send,
      count: counts.telegram,
    },
    {
      id: 'calendar',
      label: 'Google Calendar',
      description: 'Track deadlines, parse reminders & export .ics',
      icon: Calendar,
      count: counts.calendar,
    },
    {
      id: 'sheets',
      label: 'Google Sheets Tasks',
      description: 'Unified action items & CSV spreadsheet export',
      icon: FileSpreadsheet,
      count: counts.tasks,
    },
  ];

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveWebhooks({
      pdfWebhookUrl: draftConfig.pdfWebhookUrl.trim(),
      chatWebhookUrl: draftConfig.chatWebhookUrl.trim(),
      gmailWebhookUrl: draftConfig.gmailWebhookUrl.trim(),
      telegramWebhookUrl: draftConfig.telegramWebhookUrl.trim(),
    });
    setSavedNotice(true);
    setTimeout(() => {
      setSavedNotice(false);
      setWebhookModalOpen(false);
    }, 700);
  };

  return (
    <>
      <div ref={menuContainerRef} className="relative">
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-label="Open Personal Assistant tools menu"
          title="Personal Assistant tools (Gmail, Telegram, Calendar, Sheets)"
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8] ${
            menuOpen
              ? 'bg-[#E8F0FE] text-[#1A73E8] dark:bg-[#1C2D47] dark:text-[#8AB4F8]'
              : 'text-[#5F6368] hover:bg-[#F0F4F9] hover:text-[#1F1F1F] dark:text-[#C4C7C5] dark:hover:bg-[#232528] dark:hover:text-[#E8EAED]'
          }`}
        >
          <MoreVertical className="h-[18px] w-[18px]" />
        </button>

        {/* Right-side 3-dot dropdown panel */}
        {menuOpen && (
          <div
            role="menu"
            className="absolute right-0 mt-2 w-[312px] origin-top-right rounded-2xl border border-[#DCE3EE] bg-white p-2 shadow-[0_12px_36px_rgba(15,23,42,0.12)] dark:border-[#32353C] dark:bg-[#1E1F20] dark:shadow-[0_16px_44px_rgba(0,0,0,0.5)] z-50"
          >
            <div className="px-3 pt-2 pb-2.5 border-b border-[#E8EEF6] dark:border-[#2C2F36]">
              <p className="font-display text-sm font-semibold text-[#1F1F1F] dark:text-[#E8EAED]">
                Personal Assistant Hub
              </p>
              <p className="mt-0.5 text-xs text-[#5F6368] dark:text-[#9AA0A6]">
                Switch between Gmail, Telegram, Calendar, Sheets & PDF tools
              </p>
            </div>

            <div className="mt-1.5 space-y-0.5">
              {menuItems.map(({ id, label, description, icon: Icon, count }) => {
                const isActive = activeView === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onSelectView(id);
                      setMenuOpen(false);
                    }}
                    className={`flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8] ${
                      isActive
                        ? 'bg-[#E8F0FE] text-[#0B57D0] dark:bg-[#1C2D47] dark:text-[#A8C7FA]'
                        : 'text-[#1F1F1F] hover:bg-[#F3F6FB] dark:text-[#E3E3E3] dark:hover:bg-[#282A2F]'
                    }`}
                  >
                    <Icon
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        isActive
                          ? 'text-[#1A73E8] dark:text-[#8AB4F8]'
                          : 'text-[#5F6368] dark:text-[#9AA0A6]'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium">{label}</span>
                        {typeof count === 'number' && count > 0 && (
                          <span className="font-mono text-[11px] text-[#5F6368] tabular-nums dark:text-[#9AA0A6]">
                            {count}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs leading-snug text-[#5F6368] dark:text-[#9AA0A6]">
                        {description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Quick utilities footer */}
            <div className="mt-1.5 border-t border-[#E8EEF6] pt-1.5 space-y-0.5 dark:border-[#2C2F36]">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onSelectView('home');
                  onUploadPdf();
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-medium text-[#1F1F1F] transition-colors hover:bg-[#F3F6FB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8] dark:text-[#E3E3E3] dark:hover:bg-[#282A2F]"
              >
                <FileText className="h-4 w-4 shrink-0 text-[#5F6368] dark:text-[#9AA0A6]" />
                <span>Upload PDF Document</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  setWebhookModalOpen(true);
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-medium text-[#1F1F1F] transition-colors hover:bg-[#F3F6FB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8] dark:text-[#E3E3E3] dark:hover:bg-[#282A2F]"
              >
                <SlidersHorizontal className="h-4 w-4 shrink-0 text-[#5F6368] dark:text-[#9AA0A6]" />
                <span>Webhook Connections</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Webhook Configuration Modal */}
      {webhookModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]"
          onClick={() => setWebhookModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="webhook-settings-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-[#DCE3EE] bg-white p-6 shadow-xl dark:border-[#32353C] dark:bg-[#1E1F20]"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2
                  id="webhook-settings-title"
                  className="font-display text-lg font-semibold text-[#1F1F1F] dark:text-[#E8EAED]"
                >
                  Webhook Connections
                </h2>
                <p className="mt-0.5 text-xs text-[#5F6368] dark:text-[#9AA0A6]">
                  Connect optional n8n endpoints for PDFs, Gmail reading, Telegram alerts, and chat.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWebhookModalOpen(false)}
                aria-label="Close webhook settings"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#5F6368] hover:bg-[#F0F4F9] dark:text-[#9AA0A6] dark:hover:bg-[#2A2D33]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSettings} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#3C4043] dark:text-[#C4C7C5]">
                  PDF Execution Webhook (POST multipart/form-data)
                </label>
                <input
                  type="url"
                  value={draftConfig.pdfWebhookUrl}
                  onChange={(e) =>
                    setDraftConfig((prev) => ({ ...prev, pdfWebhookUrl: e.target.value }))
                  }
                  placeholder="https://your-instance.app.n8n.cloud/webhook/..."
                  className="mt-1.5 w-full rounded-xl border border-[#D4DEEC] bg-[#F8FAFD] px-3.5 py-2.5 font-mono text-xs text-[#1F1F1F] focus:border-[#1A73E8] focus:bg-white focus:outline-none dark:border-[#343840] dark:bg-[#131314] dark:text-[#E3E3E3] dark:focus:border-[#8AB4F8]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3C4043] dark:text-[#C4C7C5]">
                  Gmail Reading Webhook (Optional — fetches inbox JSON via n8n)
                </label>
                <input
                  type="url"
                  value={draftConfig.gmailWebhookUrl}
                  onChange={(e) =>
                    setDraftConfig((prev) => ({ ...prev, gmailWebhookUrl: e.target.value }))
                  }
                  placeholder="Optional n8n Gmail webhook URL"
                  className="mt-1.5 w-full rounded-xl border border-[#D4DEEC] bg-[#F8FAFD] px-3.5 py-2.5 font-mono text-xs text-[#1F1F1F] focus:border-[#1A73E8] focus:bg-white focus:outline-none dark:border-[#343840] dark:bg-[#131314] dark:text-[#E3E3E3] dark:focus:border-[#8AB4F8]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3C4043] dark:text-[#C4C7C5]">
                  Telegram Alert Webhook (Optional — sends messages via n8n)
                </label>
                <input
                  type="url"
                  value={draftConfig.telegramWebhookUrl}
                  onChange={(e) =>
                    setDraftConfig((prev) => ({
                      ...prev,
                      telegramWebhookUrl: e.target.value,
                    }))
                  }
                  placeholder="Optional n8n Telegram webhook URL"
                  className="mt-1.5 w-full rounded-xl border border-[#D4DEEC] bg-[#F8FAFD] px-3.5 py-2.5 font-mono text-xs text-[#1F1F1F] focus:border-[#1A73E8] focus:bg-white focus:outline-none dark:border-[#343840] dark:bg-[#131314] dark:text-[#E3E3E3] dark:focus:border-[#8AB4F8]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3C4043] dark:text-[#C4C7C5]">
                  Custom Chat Webhook (Optional — leave blank to use built-in Gemini Assistant)
                </label>
                <input
                  type="url"
                  value={draftConfig.chatWebhookUrl}
                  onChange={(e) =>
                    setDraftConfig((prev) => ({ ...prev, chatWebhookUrl: e.target.value }))
                  }
                  placeholder="Leave blank for built-in Personal AI Assistant"
                  className="mt-1.5 w-full rounded-xl border border-[#D4DEEC] bg-[#F8FAFD] px-3.5 py-2.5 font-mono text-xs text-[#1F1F1F] focus:border-[#1A73E8] focus:bg-white focus:outline-none dark:border-[#343840] dark:bg-[#131314] dark:text-[#E3E3E3] dark:focus:border-[#8AB4F8]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setWebhookModalOpen(false)}
                  className="rounded-xl px-4 py-2 text-xs font-medium text-[#5F6368] hover:bg-[#F0F4F9] dark:text-[#9AA0A6] dark:hover:bg-[#2A2D33]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1A73E8] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1557B0] dark:bg-[#8AB4F8] dark:text-[#062E6F] dark:hover:bg-[#A8C7FA]"
                >
                  {savedNotice ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Saved</span>
                    </>
                  ) : (
                    <span>Save Connections</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
