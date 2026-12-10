import {
  AlertCircle,
  Moon,
  PanelLeft,
  RotateCcw,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AssistantMessage } from './components/AssistantMessage';
import { AssistantToolsView } from './components/AssistantToolsView';
import { ExecutionResults } from './components/ExecutionResults';
import { InputComposer } from './components/InputComposer';
import { LoadingState } from './components/LoadingState';
import { RightToolsMenu } from './components/RightToolsMenu';
import { Sidebar } from './components/Sidebar';
import { WelcomeScreen } from './components/WelcomeScreen';
import type {
  CalendarEventItem,
  ChatSession,
  ChatTurn,
  DocumentHistoryItem,
  GmailTriageItem,
  LoadingStage,
  TelegramLogItem,
  WebhookConfig,
  WorkspaceView,
} from './types';
import {
  extractChatReply,
  extractErrorMessage,
  normalizeExecutionResponse,
} from './utils/parser';
import {
  getInitialTheme,
  loadCalendarEvents,
  loadChatSessions,
  loadGmailTriages,
  loadHistory,
  loadTelegramLogs,
  loadWebhookConfig,
  persistTheme,
  saveCalendarEvents,
  saveChatSessions,
  saveGmailTriages,
  saveHistory,
  saveTelegramLogs,
  saveWebhookConfig,
} from './utils/storage';

// ============================================================================
// n8n Webhook Configuration
// Replace these URLs with your active n8n webhook endpoints (or edit live from
// the top-right 3-dot menu -> Webhook Connections).
// ============================================================================
export const N8N_WEBHOOK_URL =
  'https://theinnovators.app.n8n.cloud/webhook/f78a4ba7-df74-47f8-9962-d1709e490974';
export const N8N_CHAT_WEBHOOK_URL =
  'https://theinnovators.app.n8n.cloud/webhook/b2b6bb14-3f33-48d4-b1e3-b9e7f3662663';
export const N8N_GMAIL_WEBHOOK_URL = '';
export const N8N_TELEGRAM_WEBHOOK_URL = '';

const DEFAULT_WEBHOOKS: WebhookConfig = {
  pdfWebhookUrl: N8N_WEBHOOK_URL,
  chatWebhookUrl: N8N_CHAT_WEBHOOK_URL,
  gmailWebhookUrl: N8N_GMAIL_WEBHOOK_URL,
  telegramWebhookUrl: N8N_TELEGRAM_WEBHOOK_URL,
};

function isUnconfiguredWebhook(url: string): boolean {
  const trimmed = url.trim();
  return !trimmed || trimmed.includes('your-n8n-instance.com');
}

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function makeSessionTitle(text: string): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'New chat';
  return cleaned.length > 48 ? `${cleaned.slice(0, 48)}…` : cleaned;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIndex = result.indexOf(',');
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read PDF file.'));
    reader.readAsDataURL(file);
  });
}

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => getInitialTheme());
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [activeView, setActiveView] = useState<WorkspaceView>('home');
  const [webhookConfig, setWebhookConfig] = useState<WebhookConfig>(() =>
    loadWebhookConfig(DEFAULT_WEBHOOKS)
  );

  const [history, setHistory] = useState<DocumentHistoryItem[]>(() => loadHistory());
  const [activeDocId, setActiveDocId] = useState<string | null>(null);

  const [chatSessions, setChatSessions] = useState<ChatSession[]>(() =>
    loadChatSessions()
  );
  const [activeChatId, setActiveChatId] = useState<string | null>(null);

  const [gmailTriages, setGmailTriages] = useState<GmailTriageItem[]>(() =>
    loadGmailTriages()
  );
  const [telegramLogs, setTelegramLogs] = useState<TelegramLogItem[]>(() =>
    loadTelegramLogs()
  );
  const [calendarEvents, setCalendarEvents] = useState<CalendarEventItem[]>(() =>
    loadCalendarEvents()
  );
  const [prefilledTelegram, setPrefilledTelegram] = useState('');

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [promptText, setPromptText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMode, setLoadingMode] = useState<'pdf' | 'chat'>('pdf');
  const [loadingStage, setLoadingStage] = useState<LoadingStage>(0);
  const [loadingFileName, setLoadingFileName] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showDirectAiFallback, setShowDirectAiFallback] = useState(false);
  const [isWindowDragging, setIsWindowDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragDepthRef = useRef(0);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const activeDocument = history.find((item) => item.id === activeDocId) ?? null;
  const activeChatSession =
    chatSessions.find((session) => session.id === activeChatId) ?? null;

  const scrollToBottom = useCallback((smooth = true) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: smooth ? 'smooth' : 'auto',
    });
  }, []);

  // Sync dark/light class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    persistTheme(theme);
  }, [theme]);

  // Persist workspace data in localStorage
  useEffect(() => {
    saveHistory(history);
  }, [history]);

  useEffect(() => {
    saveChatSessions(chatSessions);
  }, [chatSessions]);

  useEffect(() => {
    saveGmailTriages(gmailTriages);
  }, [gmailTriages]);

  useEffect(() => {
    saveTelegramLogs(telegramLogs);
  }, [telegramLogs]);

  useEffect(() => {
    saveCalendarEvents(calendarEvents);
  }, [calendarEvents]);

  useEffect(() => {
    saveWebhookConfig(webhookConfig);
  }, [webhookConfig]);

  // Smooth stage progression while PDF webhook is in flight
  useEffect(() => {
    if (!isLoading || loadingMode !== 'pdf') {
      setLoadingStage(0);
      return;
    }

    setLoadingStage(0);
    const t1 = window.setTimeout(() => setLoadingStage(1), 1600);
    const t2 = window.setTimeout(() => setLoadingStage(2), 4200);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [isLoading, loadingMode]);

  // Always reset drag state if a drag operation ends or cancels anywhere
  useEffect(() => {
    const resetDrag = () => {
      dragDepthRef.current = 0;
      setIsWindowDragging(false);
    };
    window.addEventListener('dragend', resetDrag);
    window.addEventListener('blur', resetDrag);
    return () => {
      window.removeEventListener('dragend', resetDrag);
      window.removeEventListener('blur', resetDrag);
    };
  }, []);

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleNewSession = () => {
    setActiveView('home');
    setActiveDocId(null);
    setActiveChatId(null);
    setErrorMessage(null);
    setShowDirectAiFallback(false);
    if (window.innerWidth < 1024) {
      setSidebarOpen(false);
    }
  };

  const handleSelectDocument = (id: string) => {
    setActiveView('home');
    setActiveDocId(id);
    setActiveChatId(null);
    setErrorMessage(null);
    setShowDirectAiFallback(false);
    if (window.innerWidth < 1024) {
      setSidebarOpen(false);
    }
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectChat = (id: string) => {
    setActiveView('home');
    setActiveChatId(id);
    setActiveDocId(null);
    setErrorMessage(null);
    setShowDirectAiFallback(false);
    // Ensure old turns don't re-type when revisiting history
    setChatSessions((prev) =>
      prev.map((session) =>
        session.id === id
          ? {
              ...session,
              turns: session.turns.map((t) => ({ ...t, animate: false })),
            }
          : session
      )
    );
    if (window.innerWidth < 1024) {
      setSidebarOpen(false);
    }
    window.setTimeout(() => scrollToBottom(false), 30);
  };

  const handleSelectView = (view: WorkspaceView) => {
    setActiveView(view);
    setErrorMessage(null);
    setShowDirectAiFallback(false);
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteDocument = (id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
    if (activeDocId === id) {
      setActiveDocId(null);
    }
  };

  const handleDeleteChat = (id: string) => {
    setChatSessions((prev) => prev.filter((session) => session.id !== id));
    if (activeChatId === id) {
      setActiveChatId(null);
    }
  };

  const handleClearAllHistory = () => {
    setHistory([]);
    setChatSessions([]);
    setActiveDocId(null);
    setActiveChatId(null);
  };

  const handleToggleTask = useCallback((documentId: string, taskIndex: number) => {
    setHistory((prev) =>
      prev.map((doc) => {
        if (doc.id !== documentId) return doc;
        const updatedTasks = doc.result.tasks.map((task, idx) =>
          idx === taskIndex ? { ...task, completed: !task.completed } : task
        );
        return {
          ...doc,
          result: {
            ...doc.result,
            tasks: updatedTasks,
          },
        };
      })
    );
  }, []);

  const handleSendToTelegramView = (text: string) => {
    setPrefilledTelegram(text);
    setActiveView('telegram');
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAnalyzePdfDirectly = async (file: File, note: string) => {
    setErrorMessage(null);
    setShowDirectAiFallback(false);
    setActiveView('home');
    setLoadingMode('pdf');
    setLoadingFileName(file.name);
    setIsLoading(true);

    try {
      const base64Pdf = await fileToBase64(file);
      const response = await fetch('/api/assistant/analyze-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          base64Pdf,
          prompt: note.trim(),
        }),
      });

      const rawText = await response.text().catch(() => '');
      if (!response.ok) {
        throw new Error(extractErrorMessage(rawText, response.status));
      }

      const rawData = JSON.parse(rawText);
      const parsedResult = normalizeExecutionResponse(rawData);

      const newItem: DocumentHistoryItem = {
        id: createId(),
        fileName: file.name,
        fileSize: file.size,
        prompt: note.trim() || undefined,
        createdAt: new Date().toISOString(),
        source: 'assistant',
        result: parsedResult,
        chatTurns: [],
      };

      setHistory((prev) => [newItem, ...prev]);
      setActiveDocId(newItem.id);
      setActiveChatId(null);
      setSelectedFile(null);
      setPromptText('');
      scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to analyze PDF with the built-in assistant.'
      );
    } finally {
      setIsLoading(false);
      setLoadingFileName(null);
    }
  };

  const handleSubmitPdf = async (file: File, note: string) => {
    setErrorMessage(null);
    setShowDirectAiFallback(false);
    setActiveView('home');

    const targetUrl = webhookConfig.pdfWebhookUrl;
    if (isUnconfiguredWebhook(targetUrl)) {
      await handleAnalyzePdfDirectly(file, note);
      return;
    }

    setLoadingMode('pdf');
    setLoadingFileName(file.name);
    setIsLoading(true);

    try {
      const formData = new FormData();
      formData.append('data', file, file.name);
      if (note.trim()) {
        formData.append('prompt', note.trim());
      }

      const response = await fetch(targetUrl, {
        method: 'POST',
        body: formData,
      });

      const rawText = await response.text().catch(() => '');

      if (!response.ok) {
        setShowDirectAiFallback(true);
        throw new Error(extractErrorMessage(rawText, response.status));
      }

      let rawData: unknown = rawText;
      if (rawText.trim()) {
        try {
          rawData = JSON.parse(rawText);
        } catch {
          rawData = rawText;
        }
      }

      const parsedResult = normalizeExecutionResponse(rawData);

      const newItem: DocumentHistoryItem = {
        id: createId(),
        fileName: file.name,
        fileSize: file.size,
        prompt: note.trim() || undefined,
        createdAt: new Date().toISOString(),
        source: 'n8n',
        result: parsedResult,
        chatTurns: [],
      };

      setHistory((prev) => [newItem, ...prev]);
      setActiveDocId(newItem.id);
      setActiveChatId(null);
      setSelectedFile(null);
      setPromptText('');
      scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setShowDirectAiFallback(true);
      const message =
        err instanceof TypeError
          ? 'Could not reach the n8n webhook. Verify the URL and CORS headers, or click "Analyze with Built-in AI" right here.'
          : err instanceof Error
            ? err.message
            : 'An unexpected error occurred while processing the PDF.';
      setErrorMessage(message);
    } finally {
      setIsLoading(false);
      setLoadingFileName(null);
    }
  };

  const handleSubmitChat = async (messageText: string) => {
    setErrorMessage(null);
    setShowDirectAiFallback(false);
    if (activeView !== 'home') {
      setActiveView('home');
    }

    const nowIso = new Date().toISOString();
    const userTurn: ChatTurn = {
      id: createId(),
      role: 'user',
      content: messageText,
      timestamp: nowIso,
      mode: 'home',
    };

    // Immediately show the user's message in the active session or document
    let targetSessionId = activeChatId;
    const priorTurns = activeDocument
      ? activeDocument.chatTurns ?? []
      : activeChatSession?.turns ?? [];

    if (activeDocument) {
      setHistory((prev) =>
        prev.map((doc) =>
          doc.id === activeDocument.id
            ? {
                ...doc,
                chatTurns: [...(doc.chatTurns ?? []), userTurn],
              }
            : doc
        )
      );
    } else if (targetSessionId) {
      setChatSessions((prev) => {
        const updated = prev.map((session) =>
          session.id === targetSessionId
            ? {
                ...session,
                updatedAt: nowIso,
                turns: [...session.turns, userTurn],
              }
            : session
        );
        // Move active chat to top of history
        const current = updated.find((s) => s.id === targetSessionId);
        const others = updated.filter((s) => s.id !== targetSessionId);
        return current ? [current, ...others] : updated;
      });
    } else {
      targetSessionId = createId();
      const newSession: ChatSession = {
        id: targetSessionId,
        title: makeSessionTitle(messageText),
        createdAt: nowIso,
        updatedAt: nowIso,
        turns: [userTurn],
      };
      setChatSessions((prev) => [newSession, ...prev]);
      setActiveChatId(targetSessionId);
    }

    setPromptText('');
    setLoadingMode('chat');
    setLoadingFileName(null);
    setIsLoading(true);
    window.setTimeout(() => scrollToBottom(true), 40);

    try {
      let replyText = '';

      if (!isUnconfiguredWebhook(webhookConfig.chatWebhookUrl)) {
        const response = await fetch(webhookConfig.chatWebhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: messageText,
            chatInput: messageText,
            prompt: messageText,
            sessionId: targetSessionId ?? activeDocument?.id ?? 'default',
            document: activeDocument
              ? {
                  fileName: activeDocument.fileName,
                  document_type: activeDocument.result.document_type,
                  summary: activeDocument.result.summary,
                }
              : null,
          }),
        });

        const rawText = await response.text().catch(() => '');
        if (!response.ok) {
          throw new Error(extractErrorMessage(rawText, response.status));
        }

        let rawData: unknown = rawText;
        if (rawText.trim()) {
          try {
            rawData = JSON.parse(rawText);
          } catch {
            rawData = rawText;
          }
        }
        replyText = extractChatReply(rawData);
      } else {
        const response = await fetch('/api/assistant/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: messageText,
            history: priorTurns.map((t) => ({
              role: t.role,
              content: t.content,
            })),
            mode: activeDocument ? 'pdf' : 'assistant',
            documentContext: activeDocument
              ? {
                  fileName: activeDocument.fileName,
                  document_type: activeDocument.result.document_type,
                  summary: activeDocument.result.summary,
                }
              : null,
          }),
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(data.error || `Assistant returned HTTP ${response.status}.`);
        }
        replyText = data.reply || 'No response received.';
      }

      const assistantTurn: ChatTurn = {
        id: createId(),
        role: 'assistant',
        content: replyText,
        timestamp: new Date().toISOString(),
        mode: 'home',
        animate: true,
      };

      if (activeDocument) {
        setHistory((prev) =>
          prev.map((doc) =>
            doc.id === activeDocument.id
              ? {
                  ...doc,
                  chatTurns: [...(doc.chatTurns ?? []), assistantTurn],
                }
              : doc
          )
        );
      } else if (targetSessionId) {
        const sessionIdToUpdate = targetSessionId;
        setChatSessions((prev) =>
          prev.map((session) =>
            session.id === sessionIdToUpdate
              ? {
                  ...session,
                  updatedAt: assistantTurn.timestamp,
                  turns: [...session.turns, assistantTurn],
                }
              : session
          )
        );
      }

      window.setTimeout(() => scrollToBottom(true), 60);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to send your message.';
      setErrorMessage(message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = () => {
    if (isLoading) return;
    if (selectedFile) {
      void handleSubmitPdf(selectedFile, promptText);
    } else if (promptText.trim()) {
      void handleSubmitChat(promptText.trim());
    }
  };

  // Global drag-and-drop handlers for effortless PDF dropping anywhere
  const handleWindowDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    if (!e.dataTransfer.types.includes('Files')) return;
    dragDepthRef.current += 1;
    setIsWindowDragging(true);
  };

  const handleWindowDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleWindowDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsWindowDragging(false);
    }
  };

  const handleWindowDrop = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepthRef.current = 0;
    setIsWindowDragging(false);

    if (isLoading) return;
    const dropped = e.dataTransfer.files?.[0];
    if (!dropped) return;

    const isPdf =
      dropped.type === 'application/pdf' ||
      dropped.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      setErrorMessage('Only PDF files are supported. Please drop a .pdf document.');
      return;
    }
    setErrorMessage(null);
    setShowDirectAiFallback(false);
    setActiveView('home');
    setSelectedFile(dropped);
  };

  const totalTasksCount =
    history.reduce((sum, doc) => sum + (doc.result.tasks?.length ?? 0), 0) +
    gmailTriages.reduce((sum, email) => sum + (email.tasks?.length ?? 0), 0);

  const totalCalendarCount =
    calendarEvents.length +
    history.filter((doc) => doc.result.reminder?.title || doc.result.reminder?.date_time)
      .length;

  return (
    <div
      onDragEnter={handleWindowDragEnter}
      onDragOver={handleWindowDragOver}
      onDragLeave={handleWindowDragLeave}
      onDrop={handleWindowDrop}
      className="relative flex h-dvh w-full overflow-hidden bg-white text-[#1F1F1F] dark:bg-[#131314] dark:text-[#E3E3E3]"
    >
      {/* Full-window PDF drag overlay */}
      {isWindowDragging && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-white/85 backdrop-blur-xs dark:bg-[#131314]/85">
          <div className="flex flex-col items-center rounded-3xl border-2 border-dashed border-[#1A73E8] bg-[#EFF5FE] px-10 py-9 text-center dark:border-[#8AB4F8] dark:bg-[#1A2639]">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#1A73E8] text-white dark:bg-[#8AB4F8] dark:text-[#062E6F]">
              <Upload className="h-5 w-5" />
            </div>
            <p className="font-display mt-4 text-lg font-semibold text-[#1F1F1F] dark:text-[#E8EAED]">
              Drop your PDF to attach
            </p>
            <p className="mt-1 text-sm text-[#5F6368] dark:text-[#9AA0A6]">
              Release to load the document into the composer
            </p>
          </div>
        </div>
      )}

      {/* Collapsible Left Sidebar (Chat History + Processed PDFs) */}
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        chatSessions={chatSessions}
        activeChatId={activeView === 'home' ? activeChatId : null}
        onSelectChat={handleSelectChat}
        onDeleteChat={handleDeleteChat}
        history={history}
        activeDocId={activeView === 'home' ? activeDocId : null}
        onSelectDocument={handleSelectDocument}
        onDeleteDocument={handleDeleteDocument}
        onNewSession={handleNewSession}
        onClearAllHistory={handleClearAllHistory}
      />

      {/* Main Column */}
      <div className="ambient-canvas flex min-w-0 flex-1 flex-col">
        {/* Minimal Gemini-inspired Top Bar */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open sidebar"
                title="Open history sidebar"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#5F6368] transition-colors hover:bg-[#F0F4F9] hover:text-[#1F1F1F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8] dark:text-[#9AA0A6] dark:hover:bg-[#232528] dark:hover:text-[#E3E3E3]"
              >
                <PanelLeft className="h-[18px] w-[18px]" />
              </button>
            )}
            <button
              type="button"
              onClick={handleNewSession}
              className="font-display truncate rounded-md px-1 text-[17px] font-semibold tracking-tight text-[#1F1F1F] transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8] dark:text-[#E8EAED] whitespace-nowrap"
            >
              Document-to-Execution
            </button>
          </div>

          {/* Right Controls: Theme Toggle + 3-Dot Personal Assistant Tools Menu */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#5F6368] transition-colors hover:bg-[#F0F4F9] hover:text-[#1F1F1F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8] dark:text-[#C4C7C5] dark:hover:bg-[#232528] dark:hover:text-[#E8EAED]"
            >
              {theme === 'dark' ? (
                <Sun className="h-[18px] w-[18px]" />
              ) : (
                <Moon className="h-[18px] w-[18px]" />
              )}
            </button>

            <RightToolsMenu
              activeView={activeView}
              onSelectView={handleSelectView}
              onUploadPdf={() => fileInputRef.current?.click()}
              webhookConfig={webhookConfig}
              onSaveWebhooks={setWebhookConfig}
              counts={{
                gmail: gmailTriages.length,
                telegram: telegramLogs.length,
                calendar: totalCalendarCount,
                tasks: totalTasksCount,
              }}
            />
          </div>
        </header>

        {/* Scrollable Content Viewport */}
        <main
          ref={scrollContainerRef}
          className="flex flex-1 flex-col overflow-y-auto"
        >
          {/* Clean Error Banner */}
          {errorMessage && (
            <div className="mx-auto w-full max-w-3xl px-5 pt-3 sm:px-8">
              <div
                role="alert"
                className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[#F5C2C0] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B] dark:border-[#5C2B29] dark:bg-[#2A1717] dark:text-[#F2B8B5]"
              >
                <div className="flex min-w-0 flex-1 items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <p className="leading-relaxed">{errorMessage}</p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  {showDirectAiFallback && selectedFile && !isLoading && (
                    <button
                      type="button"
                      onClick={() => void handleAnalyzePdfDirectly(selectedFile, promptText)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#1A73E8] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#1557B0] dark:bg-[#8AB4F8] dark:text-[#062E6F] whitespace-nowrap"
                    >
                      <span>Analyze with Built-in AI</span>
                    </button>
                  )}
                  {(selectedFile || promptText.trim()) && !isLoading && (
                    <button
                      type="button"
                      onClick={handleSubmit}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-[#991B1B] transition-colors hover:bg-[#FDE2E1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B3261E] dark:text-[#F2B8B5] dark:hover:bg-[#3E2120] whitespace-nowrap"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Retry</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMessage(null);
                      setShowDirectAiFallback(false);
                    }}
                    aria-label="Dismiss error"
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-[#991B1B] transition-colors hover:bg-[#FDE2E1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B3261E] dark:text-[#F2B8B5] dark:hover:bg-[#3E2120]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Main State Switch */}
          {activeView !== 'home' ? (
            <AssistantToolsView
              view={activeView}
              onBackHome={() => handleSelectView('home')}
              webhookConfig={webhookConfig}
              documents={history}
              onToggleDocumentTask={handleToggleTask}
              gmailTriages={gmailTriages}
              onAddGmailTriage={(item) => setGmailTriages((prev) => [item, ...prev])}
              onDeleteGmailTriage={(id) =>
                setGmailTriages((prev) => prev.filter((item) => item.id !== id))
              }
              telegramLogs={telegramLogs}
              onAddTelegramLog={(item) => setTelegramLogs((prev) => [item, ...prev])}
              calendarEvents={calendarEvents}
              onAddCalendarEvent={(item) => setCalendarEvents((prev) => [item, ...prev])}
              onDeleteCalendarEvent={(id) =>
                setCalendarEvents((prev) => prev.filter((item) => item.id !== id))
              }
              prefilledTelegramText={prefilledTelegram}
              onClearPrefilledTelegram={() => setPrefilledTelegram('')}
            />
          ) : isLoading && loadingMode === 'pdf' ? (
            <LoadingState
              stage={loadingStage}
              fileName={loadingFileName}
              mode="pdf"
            />
          ) : activeDocument ? (
            <ExecutionResults
              documentItem={activeDocument}
              onToggleTask={handleToggleTask}
              onSendToTelegram={handleSendToTelegramView}
            />
          ) : activeChatSession && activeChatSession.turns.length > 0 ? (
            <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-5 pt-6 pb-10 sm:px-8">
              {activeChatSession.turns.map((turn) => (
                <AssistantMessage
                  key={turn.id}
                  turn={turn}
                  onSendToTelegram={handleSendToTelegramView}
                  onStreamTick={() => scrollToBottom(false)}
                />
              ))}

              {/* Inline Gemini-style thinking indicator while waiting for reply */}
              {isLoading && loadingMode === 'chat' && (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex items-start gap-3.5 py-1"
                >
                  <div className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#EFF5FE] text-[#1A73E8] animate-pulse dark:bg-[#18263C] dark:text-[#8AB4F8]">
                    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
                      <path d="M12 2C12.6 7.1 16.9 11.4 22 12C16.9 12.6 12.6 16.9 12 22C11.4 16.9 7.1 12.6 2 12C7.1 11.4 11.4 7.1 12 2Z" />
                    </svg>
                  </div>
                  <div className="flex-1 space-y-2.5 pt-2">
                    <div className="h-3.5 w-3/4 animate-pulse rounded-full bg-gradient-to-r from-[#DCE9FB] via-[#EFF5FE] to-[#DCE9FB] dark:from-[#1C2D47] dark:via-[#263B5C] dark:to-[#1C2D47]" />
                    <div className="h-3.5 w-1/2 animate-pulse rounded-full bg-gradient-to-r from-[#DCE9FB] via-[#EFF5FE] to-[#DCE9FB] dark:from-[#1C2D47] dark:via-[#263B5C] dark:to-[#1C2D47]" />
                  </div>
                </div>
              )}
            </div>
          ) : (
            <WelcomeScreen
              onPickPdf={() => fileInputRef.current?.click()}
              onOpenTool={handleSelectView}
              onQuickPrompt={(starterPrompt) => {
                void handleSubmitChat(starterPrompt);
              }}
            />
          )}
        </main>

        {/* Floating Bottom Gemini-Style Input Bar */}
        <InputComposer
          selectedFile={selectedFile}
          onSelectFile={(file) => {
            setSelectedFile(file);
            if (file) {
              setErrorMessage(null);
              setShowDirectAiFallback(false);
            }
          }}
          promptText={promptText}
          onPromptChange={setPromptText}
          onSubmit={handleSubmit}
          isLoading={isLoading}
          fileInputRef={fileInputRef}
          onInvalidFile={(msg) => setErrorMessage(msg)}
        />
      </div>
    </div>
  );
}
