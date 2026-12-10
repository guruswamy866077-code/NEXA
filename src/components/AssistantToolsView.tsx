import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  Download,
  FileSpreadsheet,
  Loader2,
  Mail,
  RefreshCw,
  Send,
  Trash2,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import type {
  CalendarEventItem,
  DocumentHistoryItem,
  GmailTriageItem,
  TelegramLogItem,
  WebhookConfig,
  WorkspaceView,
} from '../types';
import { formatCalendarDate, formatTimestamp } from '../utils/parser';

interface AssistantToolsViewProps {
  view: Exclude<WorkspaceView, 'home'>;
  onBackHome: () => void;
  webhookConfig: WebhookConfig;
  documents: DocumentHistoryItem[];
  onToggleDocumentTask: (documentId: string, taskIndex: number) => void;
  gmailTriages: GmailTriageItem[];
  onAddGmailTriage: (item: GmailTriageItem) => void;
  onDeleteGmailTriage: (id: string) => void;
  telegramLogs: TelegramLogItem[];
  onAddTelegramLog: (item: TelegramLogItem) => void;
  calendarEvents: CalendarEventItem[];
  onAddCalendarEvent: (item: CalendarEventItem) => void;
  onDeleteCalendarEvent: (id: string) => void;
  prefilledTelegramText?: string;
  onClearPrefilledTelegram?: () => void;
}

function createId(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function priorityBadgeStyle(priority?: string | null): string {
  const norm = (priority ?? 'Medium').toLowerCase();
  if (norm === 'high' || norm === 'urgent') {
    return 'bg-[#FCE8E6] text-[#B3261E] dark:bg-[#3B1F1E] dark:text-[#F2B8B5]';
  }
  if (norm === 'low') {
    return 'bg-[#E6F4EA] text-[#137333] dark:bg-[#1B3324] dark:text-[#81C995]';
  }
  return 'bg-[#FEF7E0] text-[#9A5B00] dark:bg-[#382C14] dark:text-[#FDD663]';
}

function downloadIcsEvent(title: string, dateTime: string, notes?: string) {
  const parsed = new Date(dateTime);
  const start = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const end = new Date(start.getTime() + 45 * 60 * 1000);
  const fmt = (d: Date) =>
    d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Document-to-Execution//Personal AI Assistant//EN',
    'BEGIN:VEVENT',
    `UID:${createId()}@document-to-execution`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${title.replace(/\r?\n/g, ' ')}`,
    `DESCRIPTION:${(notes || 'Scheduled via Document-to-Execution').replace(/\r?\n/g, '\\n')}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'event'}.ics`;
  a.click();
  URL.revokeObjectURL(url);
}

export function AssistantToolsView({
  view,
  onBackHome,
  webhookConfig,
  documents,
  onToggleDocumentTask,
  gmailTriages,
  onAddGmailTriage,
  onDeleteGmailTriage,
  telegramLogs,
  onAddTelegramLog,
  calendarEvents,
  onAddCalendarEvent,
  onDeleteCalendarEvent,
  prefilledTelegramText = '',
  onClearPrefilledTelegram,
}: AssistantToolsViewProps) {
  // Gmail state
  const [emailSender, setEmailSender] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailGoal, setEmailGoal] = useState('');
  const [rawEmail, setRawEmail] = useState('');
  const [gmailLoading, setGmailLoading] = useState(false);
  const [gmailError, setGmailError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Telegram state
  const [tgTopic, setTgTopic] = useState('');
  const [tgMessage, setTgMessage] = useState(prefilledTelegramText);
  const [tgLoading, setTgLoading] = useState(false);
  const [tgStatus, setTgStatus] = useState<string | null>(null);
  const [tgError, setTgError] = useState<string | null>(null);

  // Calendar state
  const [reminderPrompt, setReminderPrompt] = useState('');
  const [calLoading, setCalLoading] = useState(false);
  const [calError, setCalError] = useState<string | null>(null);

  // Sheets / Tasks filter state
  const [priorityFilter, setPriorityFilter] = useState<'all' | 'high' | 'medium' | 'low'>('all');

  useEffect(() => {
    if (prefilledTelegramText) {
      setTgMessage(prefilledTelegramText);
      onClearPrefilledTelegram?.();
    }
  }, [prefilledTelegramText, onClearPrefilledTelegram]);

  const copyText = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore
    }
  };

  // --- GMAIL READING HANDLERS ---
  const handleAnalyzeEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawEmail.trim()) return;
    setGmailLoading(true);
    setGmailError(null);

    try {
      const res = await fetch('/api/assistant/triage-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sender: emailSender,
          subject: emailSubject,
          goal: emailGoal,
          rawEmail,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to analyze email.');

      const item: GmailTriageItem = {
        id: createId(),
        sender: emailSender.trim() || 'Email Thread',
        subject: emailSubject.trim() || data.suggested_reply?.subject || 'Inbox Summary',
        createdAt: new Date().toISOString(),
        priority: data.priority || 'Medium',
        category: data.category || 'Inbox',
        tldr: data.tldr || '',
        key_points: Array.isArray(data.key_points) ? data.key_points : [],
        tasks: Array.isArray(data.tasks) ? data.tasks : [],
        suggested_reply: {
          subject: data.suggested_reply?.subject || '',
          body: data.suggested_reply?.body || '',
        },
        telegram_alert: data.telegram_alert || '',
      };

      onAddGmailTriage(item);
      setEmailSender('');
      setEmailSubject('');
      setEmailGoal('');
      setRawEmail('');
    } catch (err) {
      setGmailError(err instanceof Error ? err.message : 'Unable to analyze email.');
    } finally {
      setGmailLoading(false);
    }
  };

  const handleFetchFromGmailWebhook = async () => {
    if (!webhookConfig.gmailWebhookUrl.trim()) {
      setGmailError(
        'No Gmail n8n webhook is configured yet. Open Webhook Connections in the 3-dot menu to add one, or paste any email below to read and triage immediately.'
      );
      return;
    }

    setGmailLoading(true);
    setGmailError(null);
    try {
      const res = await fetch(webhookConfig.gmailWebhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'read_gmail' }),
      });
      const text = await res.text();
      if (!res.ok) throw new Error(`Gmail webhook returned HTTP ${res.status}.`);

      // Run fetched inbox payload through Gemini triage for executive output
      const triageRes = await fetch('/api/assistant/triage-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sender: 'Gmail Inbox (via n8n)',
          subject: 'Unread Inbox Briefing',
          rawEmail: text.slice(0, 15000),
        }),
      });
      const data = await triageRes.json();
      if (!triageRes.ok) throw new Error(data.error || 'Failed to summarize Gmail webhook data.');

      onAddGmailTriage({
        id: createId(),
        sender: 'Gmail Inbox (n8n)',
        subject: data.suggested_reply?.subject || 'Inbox Briefing',
        createdAt: new Date().toISOString(),
        priority: data.priority || 'Medium',
        category: data.category || 'Inbox Sync',
        tldr: data.tldr || '',
        key_points: Array.isArray(data.key_points) ? data.key_points : [],
        tasks: Array.isArray(data.tasks) ? data.tasks : [],
        suggested_reply: {
          subject: data.suggested_reply?.subject || '',
          body: data.suggested_reply?.body || '',
        },
        telegram_alert: data.telegram_alert || '',
      });
    } catch (err) {
      setGmailError(err instanceof Error ? err.message : 'Could not fetch from Gmail webhook.');
    } finally {
      setGmailLoading(false);
    }
  };

  // --- TELEGRAM HANDLERS ---
  const handleFormatTelegram = async () => {
    if (!tgTopic.trim() && !tgMessage.trim()) return;
    setTgLoading(true);
    setTgError(null);
    setTgStatus(null);
    try {
      const res = await fetch('/api/assistant/format-telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: tgTopic, notes: tgMessage }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to draft Telegram message.');
      setTgMessage(data.message || '');
    } catch (err) {
      setTgError(err instanceof Error ? err.message : 'Unable to draft message.');
    } finally {
      setTgLoading(false);
    }
  };

  const handleSendTelegram = async (overrideMessage?: string) => {
    const content = (overrideMessage ?? tgMessage).trim();
    if (!content) return;
    setTgError(null);
    setTgStatus(null);

    if (webhookConfig.telegramWebhookUrl.trim()) {
      setTgLoading(true);
      try {
        const res = await fetch(webhookConfig.telegramWebhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: content, source: 'Document-to-Execution' }),
        });
        if (!res.ok) throw new Error(`Telegram webhook returned HTTP ${res.status}.`);
        onAddTelegramLog({
          id: createId(),
          message: content,
          createdAt: new Date().toISOString(),
          delivery: 'webhook',
        });
        setTgStatus('Alert sent to Telegram via your n8n webhook.');
        if (!overrideMessage) {
          setTgMessage('');
          setTgTopic('');
        }
      } catch (err) {
        setTgError(err instanceof Error ? err.message : 'Failed to send Telegram alert.');
      } finally {
        setTgLoading(false);
      }
    } else {
      await copyText(content, 'tg-quick');
      onAddTelegramLog({
        id: createId(),
        message: content,
        createdAt: new Date().toISOString(),
        delivery: 'copied',
      });
      setTgStatus(
        'Copied Telegram message to clipboard. Add a Telegram webhook URL in the 3-dot menu for 1-click live delivery.'
      );
    }
  };

  // --- CALENDAR HANDLERS ---
  const handleParseReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reminderPrompt.trim()) return;
    setCalLoading(true);
    setCalError(null);
    try {
      const res = await fetch('/api/assistant/parse-reminder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: reminderPrompt }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not parse reminder.');
      onAddCalendarEvent({
        id: createId(),
        title: data.title || reminderPrompt.trim(),
        date_time: data.date_time || '',
        notes: data.notes || '',
        source: 'Personal Assistant',
        createdAt: new Date().toISOString(),
      });
      setReminderPrompt('');
    } catch (err) {
      setCalError(err instanceof Error ? err.message : 'Unable to schedule reminder.');
    } finally {
      setCalLoading(false);
    }
  };

  // Aggregate Calendar events from PDFs + custom reminders
  const combinedCalendar: CalendarEventItem[] = [
    ...calendarEvents,
    ...documents
      .filter((doc) => doc.result.reminder?.title || doc.result.reminder?.date_time)
      .map((doc) => ({
        id: `doc-${doc.id}`,
        title: doc.result.reminder?.title || doc.fileName,
        date_time: doc.result.reminder?.date_time || '',
        notes: doc.result.summary,
        source: doc.fileName,
        createdAt: doc.createdAt,
      })),
  ];

  // Aggregate Tasks from PDFs + Gmail Triages
  const unifiedTasks = [
    ...documents.flatMap((doc) =>
      (doc.result.tasks ?? []).map((task, idx) => ({
        key: `doc-${doc.id}-${idx}`,
        title: task.title,
        due_date: task.due_date || '',
        priority: task.priority || 'Medium',
        completed: Boolean(task.completed),
        source: doc.fileName,
        toggleable: true,
        docId: doc.id,
        taskIndex: idx,
      }))
    ),
    ...gmailTriages.flatMap((email) =>
      (email.tasks ?? []).map((task, idx) => ({
        key: `gmail-${email.id}-${idx}`,
        title: task.title,
        due_date: task.due_date || '',
        priority: task.priority || 'Medium',
        completed: Boolean(task.completed),
        source: `Gmail: ${email.subject}`,
        toggleable: false,
        docId: '',
        taskIndex: -1,
      }))
    ),
  ];

  const filteredTasks = unifiedTasks.filter((task) => {
    if (priorityFilter === 'all') return true;
    return task.priority.toLowerCase().includes(priorityFilter);
  });

  const handleExportCsv = () => {
    const header = ['Task', 'Priority', 'Due Date', 'Status', 'Source'];
    const rows = unifiedTasks.map((t) => [
      `"${t.title.replace(/"/g, '""')}"`,
      `"${t.priority}"`,
      `"${t.due_date || 'None'}"`,
      `"${t.completed ? 'Done' : 'Open'}"`,
      `"${t.source.replace(/"/g, '""')}"`,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'personal-assistant-tasks.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <motion.div
      key={view}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      className="mx-auto w-full max-w-5xl px-5 pt-5 pb-12 sm:px-8"
    >
      {/* Back breadcrumb */}
      <button
        type="button"
        onClick={onBackHome}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5F6368] transition-colors hover:text-[#1A73E8] dark:text-[#9AA0A6] dark:hover:text-[#8AB4F8]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back to Assistant</span>
      </button>

      {/* ==================== GMAIL READING VIEW ==================== */}
      {view === 'gmail' && (
        <div className="mt-4 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4EAF2] pb-5 dark:border-[#282B30]">
            <div>
              <div className="flex items-center gap-2.5">
                <Mail className="h-5 w-5 text-[#1A73E8] dark:text-[#8AB4F8]" />
                <h1 className="font-display text-2xl font-semibold tracking-tight text-[#1F1F1F] dark:text-[#E8EAED]">
                  Gmail Reading & Inbox Triage
                </h1>
              </div>
              <p className="mt-1 text-sm text-[#5F6368] dark:text-[#9AA0A6]">
                Read unread messages via your n8n Gmail webhook or paste any email to get an executive summary, extracted tasks, reply draft, and Telegram alert.
              </p>
            </div>
            <button
              type="button"
              onClick={handleFetchFromGmailWebhook}
              disabled={gmailLoading}
              className="inline-flex items-center gap-2 rounded-full border border-[#D2DCEB] bg-white px-4 py-2 text-xs font-medium text-[#1F1F1F] transition-colors hover:border-[#1A73E8] hover:text-[#1A73E8] disabled:opacity-50 dark:border-[#363A42] dark:bg-[#1E1F20] dark:text-[#E3E3E3] dark:hover:border-[#8AB4F8] dark:hover:text-[#8AB4F8] whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${gmailLoading ? 'animate-spin' : ''}`} />
              <span>Sync from Gmail Webhook</span>
            </button>
          </div>

          {gmailError && (
            <div className="rounded-xl border border-[#F5C2C0] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B] dark:border-[#5C2B29] dark:bg-[#2A1717] dark:text-[#F2B8B5]">
              {gmailError}
            </div>
          )}

          {/* Email Reader Input Form */}
          <form
            onSubmit={handleAnalyzeEmail}
            className="rounded-2xl border border-[#E1E7F0] bg-[#F8FAFD] p-5 dark:border-[#2B2E33] dark:bg-[#1E1F20]"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={emailSender}
                onChange={(e) => setEmailSender(e.target.value)}
                placeholder="Sender (optional)"
                className="rounded-xl border border-[#D4DEEC] bg-white px-3.5 py-2 text-sm text-[#1F1F1F] focus:border-[#1A73E8] focus:outline-none dark:border-[#343840] dark:bg-[#131314] dark:text-[#E3E3E3] dark:focus:border-[#8AB4F8]"
              />
              <input
                type="text"
                value={emailSubject}
                onChange={(e) => setEmailSubject(e.target.value)}
                placeholder="Subject (optional)"
                className="rounded-xl border border-[#D4DEEC] bg-white px-3.5 py-2 text-sm text-[#1F1F1F] focus:border-[#1A73E8] focus:outline-none dark:border-[#343840] dark:bg-[#131314] dark:text-[#E3E3E3] dark:focus:border-[#8AB4F8]"
              />
              <input
                type="text"
                value={emailGoal}
                onChange={(e) => setEmailGoal(e.target.value)}
                placeholder="Reply goal (e.g., confirm & ask timeline)"
                className="rounded-xl border border-[#D4DEEC] bg-white px-3.5 py-2 text-sm text-[#1F1F1F] focus:border-[#1A73E8] focus:outline-none dark:border-[#343840] dark:bg-[#131314] dark:text-[#E3E3E3] dark:focus:border-[#8AB4F8]"
              />
            </div>

            <textarea
              rows={5}
              value={rawEmail}
              onChange={(e) => setRawEmail(e.target.value)}
              placeholder="Paste an email thread, client message, invoice notice, or newsletter here..."
              className="mt-3 w-full resize-y rounded-xl border border-[#D4DEEC] bg-white p-3.5 text-sm leading-relaxed text-[#1F1F1F] focus:border-[#1A73E8] focus:outline-none dark:border-[#343840] dark:bg-[#131314] dark:text-[#E3E3E3] dark:focus:border-[#8AB4F8]"
            />

            <div className="mt-3 flex items-center justify-end">
              <button
                type="submit"
                disabled={gmailLoading || !rawEmail.trim()}
                className="inline-flex items-center gap-2 rounded-full bg-[#1A73E8] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1557B0] disabled:opacity-45 dark:bg-[#8AB4F8] dark:text-[#062E6F] dark:hover:bg-[#A8C7FA]"
              >
                {gmailLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Reading email...</span>
                  </>
                ) : (
                  <>
                    <Mail className="h-4 w-4" />
                    <span>Read & Triage Email</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Triaged Emails Output */}
          {gmailTriages.length > 0 && (
            <div className="space-y-4">
              {gmailTriages.map((item) => (
                <article
                  key={item.id}
                  className="rounded-2xl border border-[#E1E7F0] bg-[#F8FAFD] p-6 dark:border-[#2B2E33] dark:bg-[#1E1F20]"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E4EAF2] pb-4 dark:border-[#2D3036]">
                    <div>
                      <h2 className="font-display text-base font-semibold text-[#1F1F1F] dark:text-[#E8EAED]">
                        {item.subject}
                      </h2>
                      <p className="mt-1 text-xs text-[#5F6368] dark:text-[#9AA0A6] tabular-nums">
                        {item.sender} · {item.category} · {formatTimestamp(item.createdAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-md px-2.5 py-0.5 text-xs font-medium ${priorityBadgeStyle(
                          item.priority
                        )}`}
                      >
                        {item.priority} priority
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteGmailTriage(item.id)}
                        aria-label="Remove triaged email"
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-[#5F6368] hover:bg-[#E4EBF4] hover:text-[#B3261E] dark:text-[#9AA0A6] dark:hover:bg-[#2E3137]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <p className="mt-4 text-[15px] leading-relaxed text-[#2E3136] dark:text-[#D6DAE0]">
                    {item.tldr}
                  </p>

                  {item.key_points.length > 0 && (
                    <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-[#3C4043] dark:text-[#C4C7C5]">
                      {item.key_points.map((pt, idx) => (
                        <li key={idx}>{pt}</li>
                      ))}
                    </ul>
                  )}

                  <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
                    {/* Suggested Reply */}
                    <div className="rounded-xl border border-[#E1E7F0] bg-white p-4 dark:border-[#2F333B] dark:bg-[#131314]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-xs font-semibold text-[#1A73E8] dark:text-[#8AB4F8]">
                          Suggested Gmail Reply
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            copyText(
                              `Subject: ${item.suggested_reply.subject}\n\n${item.suggested_reply.body}`,
                              `reply-${item.id}`
                            )
                          }
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#5F6368] hover:text-[#1A73E8] dark:text-[#9AA0A6] dark:hover:text-[#8AB4F8]"
                        >
                          {copiedId === `reply-${item.id}` ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-[#137333]" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>Copy Reply</span>
                            </>
                          )}
                        </button>
                      </div>
                      <p className="mt-2 text-xs font-semibold text-[#1F1F1F] dark:text-[#E8EAED]">
                        {item.suggested_reply.subject}
                      </p>
                      <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-[#3C4043] dark:text-[#C4C7C5]">
                        {item.suggested_reply.body}
                      </p>
                    </div>

                    {/* Extracted Tasks + Telegram Summary */}
                    <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#E1E7F0] bg-white p-4 dark:border-[#2F333B] dark:bg-[#131314]">
                      <div>
                        <span className="font-display text-xs font-semibold text-[#137333] dark:text-[#81C995]">
                          Action Items ({item.tasks.length})
                        </span>
                        {item.tasks.length === 0 ? (
                          <p className="mt-2 text-xs text-[#5F6368] dark:text-[#9AA0A6]">
                            No tasks detected in this message.
                          </p>
                        ) : (
                          <ul className="mt-2 space-y-2">
                            {item.tasks.map((t, i) => (
                              <li
                                key={i}
                                className="flex items-start justify-between gap-2 text-xs"
                              >
                                <span className="text-[#1F1F1F] dark:text-[#E3E3E3]">
                                  {t.title}
                                  {t.due_date ? (
                                    <span className="ml-1.5 font-mono text-[#5F6368] dark:text-[#9AA0A6]">
                                      ({t.due_date})
                                    </span>
                                  ) : null}
                                </span>
                                <span
                                  className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${priorityBadgeStyle(
                                    t.priority
                                  )}`}
                                >
                                  {t.priority || 'Medium'}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      {item.telegram_alert && (
                        <div className="border-t border-[#E6ECF4] pt-3 dark:border-[#2A2D33]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-medium text-[#5F6368] dark:text-[#9AA0A6]">
                              Telegram Digest
                            </span>
                            <button
                              type="button"
                              onClick={() => handleSendTelegram(item.telegram_alert)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#1A73E8] hover:underline dark:text-[#8AB4F8]"
                            >
                              <Send className="h-3 w-3" />
                              <span>Push to Telegram</span>
                            </button>
                          </div>
                          <p className="mt-1 text-xs text-[#3C4043] dark:text-[#C4C7C5]">
                            {item.telegram_alert}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== TELEGRAM VIEW ==================== */}
      {view === 'telegram' && (
        <div className="mt-4 space-y-6">
          <div className="border-b border-[#E4EAF2] pb-5 dark:border-[#282B30]">
            <div className="flex items-center gap-2.5">
              <Send className="h-5 w-5 text-[#1A73E8] dark:text-[#8AB4F8]" />
              <h1 className="font-display text-2xl font-semibold tracking-tight text-[#1F1F1F] dark:text-[#E8EAED]">
                Telegram Alerts & Briefings
              </h1>
            </div>
            <p className="mt-1 text-sm text-[#5F6368] dark:text-[#9AA0A6]">
              Draft concise mobile-ready updates with your AI assistant and send them straight to Telegram via your n8n webhook.
            </p>
          </div>

          {tgError && (
            <div className="rounded-xl border border-[#F5C2C0] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B] dark:border-[#5C2B29] dark:bg-[#2A1717] dark:text-[#F2B8B5]">
              {tgError}
            </div>
          )}

          {tgStatus && (
            <div className="rounded-xl border border-[#CBE4F9] bg-[#EEF7FE] px-4 py-3 text-xs text-[#0B57D0] dark:border-[#224466] dark:bg-[#142638] dark:text-[#8AB4F8]">
              {tgStatus}
            </div>
          )}

          <div className="rounded-2xl border border-[#E1E7F0] bg-[#F8FAFD] p-5 dark:border-[#2B2E33] dark:bg-[#1E1F20]">
            <input
              type="text"
              value={tgTopic}
              onChange={(e) => setTgTopic(e.target.value)}
              placeholder="Topic or headline (e.g., Daily standup digest, Urgent invoice reminder)"
              className="w-full rounded-xl border border-[#D4DEEC] bg-white px-3.5 py-2.5 text-sm text-[#1F1F1F] focus:border-[#1A73E8] focus:outline-none dark:border-[#343840] dark:bg-[#131314] dark:text-[#E3E3E3] dark:focus:border-[#8AB4F8]"
            />
            <textarea
              rows={5}
              value={tgMessage}
              onChange={(e) => setTgMessage(e.target.value)}
              placeholder="Write rough notes to polish with AI, or type your final Telegram message..."
              className="mt-3 w-full resize-y rounded-xl border border-[#D4DEEC] bg-white p-3.5 text-sm leading-relaxed text-[#1F1F1F] focus:border-[#1A73E8] focus:outline-none dark:border-[#343840] dark:bg-[#131314] dark:text-[#E3E3E3] dark:focus:border-[#8AB4F8]"
            />

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleFormatTelegram}
                disabled={tgLoading || (!tgTopic.trim() && !tgMessage.trim())}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D2DCEB] bg-white px-4 py-2 text-xs font-medium text-[#1F1F1F] transition-colors hover:border-[#1A73E8] hover:text-[#1A73E8] disabled:opacity-45 dark:border-[#363A42] dark:bg-[#131314] dark:text-[#E3E3E3] dark:hover:border-[#8AB4F8] dark:hover:text-[#8AB4F8]"
              >
                {tgLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                <span>Polish with AI</span>
              </button>

              <button
                type="button"
                onClick={() => handleSendTelegram()}
                disabled={tgLoading || !tgMessage.trim()}
                className="inline-flex items-center gap-2 rounded-full bg-[#1A73E8] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1557B0] disabled:opacity-45 dark:bg-[#8AB4F8] dark:text-[#062E6F] dark:hover:bg-[#A8C7FA]"
              >
                <Send className="h-4 w-4" />
                <span>
                  {webhookConfig.telegramWebhookUrl.trim()
                    ? 'Send to Telegram'
                    : 'Copy & Log Alert'}
                </span>
              </button>
            </div>
          </div>

          {telegramLogs.length > 0 && (
            <div className="space-y-3">
              <h2 className="font-display text-sm font-semibold text-[#5F6368] dark:text-[#9AA0A6]">
                Recent Telegram Alerts
              </h2>
              {telegramLogs.map((log) => (
                <div
                  key={log.id}
                  className="rounded-2xl border border-[#E1E7F0] bg-[#F8FAFD] p-4 dark:border-[#2B2E33] dark:bg-[#1E1F20]"
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-[#5F6368] dark:text-[#9AA0A6] tabular-nums">
                    <span>
                      {log.delivery === 'webhook' ? 'Sent via webhook' : 'Copied for Telegram'}
                    </span>
                    <span>{formatTimestamp(log.createdAt)}</span>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#1F1F1F] dark:text-[#E3E3E3]">
                    {log.message}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== CALENDAR VIEW ==================== */}
      {view === 'calendar' && (
        <div className="mt-4 space-y-6">
          <div className="border-b border-[#E4EAF2] pb-5 dark:border-[#282B30]">
            <div className="flex items-center gap-2.5">
              <Calendar className="h-5 w-5 text-[#1A73E8] dark:text-[#8AB4F8]" />
              <h1 className="font-display text-2xl font-semibold tracking-tight text-[#1F1F1F] dark:text-[#E8EAED]">
                Calendar & Reminders
              </h1>
            </div>
            <p className="mt-1 text-sm text-[#5F6368] dark:text-[#9AA0A6]">
              Schedule reminders in plain English or review every deadline extracted from your PDFs, with 1-click `.ics` calendar export.
            </p>
          </div>

          {calError && (
            <div className="rounded-xl border border-[#F5C2C0] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B] dark:border-[#5C2B29] dark:bg-[#2A1717] dark:text-[#F2B8B5]">
              {calError}
            </div>
          )}

          <form
            onSubmit={handleParseReminder}
            className="flex flex-col gap-3 rounded-2xl border border-[#E1E7F0] bg-[#F8FAFD] p-4 sm:flex-row dark:border-[#2B2E33] dark:bg-[#1E1F20]"
          >
            <input
              type="text"
              value={reminderPrompt}
              onChange={(e) => setReminderPrompt(e.target.value)}
              placeholder='e.g., "Follow up with finance team on Q4 invoice Friday at 10:30 AM"'
              className="flex-1 rounded-xl border border-[#D4DEEC] bg-white px-3.5 py-2.5 text-sm text-[#1F1F1F] focus:border-[#1A73E8] focus:outline-none dark:border-[#343840] dark:bg-[#131314] dark:text-[#E3E3E3] dark:focus:border-[#8AB4F8]"
            />
            <button
              type="submit"
              disabled={calLoading || !reminderPrompt.trim()}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-[#1A73E8] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#1557B0] disabled:opacity-45 dark:bg-[#8AB4F8] dark:text-[#062E6F] dark:hover:bg-[#A8C7FA] whitespace-nowrap"
            >
              {calLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Calendar className="h-4 w-4" />
              )}
              <span>Add Reminder</span>
            </button>
          </form>

          {combinedCalendar.length === 0 ? (
            <div className="rounded-2xl border border-[#E1E7F0] bg-[#F8FAFD] p-8 text-center text-sm text-[#5F6368] dark:border-[#2B2E33] dark:bg-[#1E1F20] dark:text-[#9AA0A6]">
              No reminders yet. Add one above or process a PDF containing dates.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {combinedCalendar.map((ev) => (
                <div
                  key={ev.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#E1E7F0] bg-[#F8FAFD] p-5 dark:border-[#2B2E33] dark:bg-[#1E1F20]"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-base font-semibold text-[#1F1F1F] dark:text-[#E8EAED]">
                        {ev.title}
                      </h3>
                      {!ev.id.startsWith('doc-') && (
                        <button
                          type="button"
                          onClick={() => onDeleteCalendarEvent(ev.id)}
                          aria-label="Delete reminder"
                          className="text-[#5F6368] hover:text-[#B3261E] dark:text-[#9AA0A6]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="mt-2 font-mono text-xs font-medium text-[#1A73E8] tabular-nums dark:text-[#8AB4F8]">
                      {formatCalendarDate(ev.date_time)}
                    </p>
                    {ev.notes && (
                      <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#5F6368] dark:text-[#9AA0A6]">
                        {ev.notes}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[#E4EAF2] pt-3 dark:border-[#2D3036]">
                    <span className="truncate text-[11px] text-[#5F6368] dark:text-[#9AA0A6]">
                      Source: {ev.source}
                    </span>
                    <button
                      type="button"
                      onClick={() => downloadIcsEvent(ev.title, ev.date_time, ev.notes)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1A73E8] hover:underline dark:text-[#8AB4F8] whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download .ics</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== GOOGLE SHEETS TASKS VIEW ==================== */}
      {view === 'sheets' && (
        <div className="mt-4 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4EAF2] pb-5 dark:border-[#282B30]">
            <div>
              <div className="flex items-center gap-2.5">
                <FileSpreadsheet className="h-5 w-5 text-[#137333] dark:text-[#81C995]" />
                <h1 className="font-display text-2xl font-semibold tracking-tight text-[#1F1F1F] dark:text-[#E8EAED]">
                  Tasks & Google Sheets Hub
                </h1>
              </div>
              <p className="mt-1 text-sm text-[#5F6368] dark:text-[#9AA0A6]">
                All action items extracted across your processed PDFs and triaged emails, ready to track or export to Google Sheets.
              </p>
            </div>
            {unifiedTasks.length > 0 && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-2 rounded-full border border-[#D2DCEB] bg-white px-4 py-2 text-xs font-medium text-[#1F1F1F] transition-colors hover:border-[#1A73E8] hover:text-[#1A73E8] dark:border-[#363A42] dark:bg-[#1E1F20] dark:text-[#E3E3E3] dark:hover:border-[#8AB4F8] dark:hover:text-[#8AB4F8] whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export CSV for Sheets</span>
              </button>
            )}
          </div>

          {/* Priority segmented filter */}
          <div className="inline-flex items-center gap-1 rounded-xl bg-[#F0F4F9] p-1 dark:bg-[#1E1F20]">
            {(['all', 'high', 'medium', 'low'] as const).map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => setPriorityFilter(level)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-medium capitalize transition-colors ${
                  priorityFilter === level
                    ? 'bg-white text-[#1F1F1F] shadow-xs dark:bg-[#2E3137] dark:text-[#E8EAED]'
                    : 'text-[#5F6368] hover:text-[#1F1F1F] dark:text-[#9AA0A6] dark:hover:text-[#E3E3E3]'
                }`}
              >
                {level}
              </button>
            ))}
          </div>

          {filteredTasks.length === 0 ? (
            <div className="rounded-2xl border border-[#E1E7F0] bg-[#F8FAFD] p-8 text-center text-sm text-[#5F6368] dark:border-[#2B2E33] dark:bg-[#1E1F20] dark:text-[#9AA0A6]">
              No tasks match this filter yet. Process a PDF or triage an email to populate your action board.
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-[#E1E7F0] bg-[#F8FAFD] dark:border-[#2B2E33] dark:bg-[#1E1F20]">
              <ul className="divide-y divide-[#E4EAF2] dark:divide-[#2D3036]">
                {filteredTasks.map((task) => (
                  <li
                    key={task.key}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      {task.toggleable ? (
                        <button
                          type="button"
                          onClick={() => onToggleDocumentTask(task.docId, task.taskIndex)}
                          className="mt-0.5 text-[#5F6368] hover:text-[#1A73E8] dark:text-[#9AA0A6] dark:hover:text-[#8AB4F8]"
                        >
                          {task.completed ? (
                            <CheckCircle2 className="h-4.5 w-4.5 text-[#1A73E8] dark:text-[#8AB4F8]" />
                          ) : (
                            <Circle className="h-4.5 w-4.5" />
                          )}
                        </button>
                      ) : (
                        <Circle className="mt-0.5 h-4.5 w-4.5 text-[#9AA0A6] dark:text-[#6E737B]" />
                      )}
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-medium ${
                            task.completed
                              ? 'text-[#70757A] line-through dark:text-[#80868B]'
                              : 'text-[#1F1F1F] dark:text-[#E8EAED]'
                          }`}
                        >
                          {task.title}
                        </p>
                        <p className="mt-0.5 text-xs text-[#5F6368] dark:text-[#9AA0A6] tabular-nums">
                          {task.source}
                          {task.due_date ? ` · Due ${task.due_date}` : ''}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-md px-2.5 py-0.5 text-xs font-medium ${priorityBadgeStyle(
                        task.priority
                      )}`}
                    >
                      {task.priority}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
}
