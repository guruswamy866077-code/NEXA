import type {
  CalendarEventItem,
  ChatSession,
  DocumentHistoryItem,
  GmailTriageItem,
  TelegramLogItem,
  WebhookConfig,
} from '../types';

const HISTORY_STORAGE_KEY = 'dte_document_history_v1';
const CHAT_SESSIONS_STORAGE_KEY = 'dte_chat_sessions_v1';
const THEME_STORAGE_KEY = 'dte_theme';
const GMAIL_STORAGE_KEY = 'dte_gmail_triages_v1';
const TELEGRAM_STORAGE_KEY = 'dte_telegram_logs_v1';
const CALENDAR_STORAGE_KEY = 'dte_calendar_events_v1';
const WEBHOOKS_STORAGE_KEY = 'dte_webhook_config_v1';

export function loadHistory(): DocumentHistoryItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is DocumentHistoryItem =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof item.id === 'string' &&
          typeof item.fileName === 'string' &&
          Boolean(item.result) &&
          typeof item.result === 'object'
      )
      .map((item) => ({
        ...item,
        result: {
          document_type:
            typeof item.result.document_type === 'string'
              ? item.result.document_type
              : 'Document',
          summary:
            typeof item.result.summary === 'string' ? item.result.summary : '',
          tasks: Array.isArray(item.result.tasks) ? item.result.tasks : [],
          reminder: item.result.reminder ?? null,
          followup_email: item.result.followup_email ?? null,
        },
        chatTurns: Array.isArray(item.chatTurns) ? item.chatTurns : [],
      }));
  } catch {
    return [];
  }
}

export function saveHistory(items: DocumentHistoryItem[]): void {
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(items.slice(0, 50)));
  } catch {
    // Ignore quota errors
  }
}

export function loadChatSessions(): ChatSession[] {
  try {
    const raw = localStorage.getItem(CHAT_SESSIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is ChatSession =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof item.id === 'string' &&
          typeof item.title === 'string' &&
          Array.isArray(item.turns)
      )
      .map((session) => ({
        ...session,
        turns: session.turns.map((turn) => ({
          ...turn,
          animate: false,
        })),
      }));
  } catch {
    return [];
  }
}

export function saveChatSessions(sessions: ChatSession[]): void {
  try {
    const cleaned = sessions.slice(0, 40).map((session) => ({
      ...session,
      turns: session.turns.map(({ animate: _ignore, ...rest }) => rest),
    }));
    localStorage.setItem(CHAT_SESSIONS_STORAGE_KEY, JSON.stringify(cleaned));
  } catch {
    // Ignore quota errors
  }
}

export function loadGmailTriages(): GmailTriageItem[] {
  try {
    const raw = localStorage.getItem(GMAIL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveGmailTriages(items: GmailTriageItem[]): void {
  try {
    localStorage.setItem(GMAIL_STORAGE_KEY, JSON.stringify(items.slice(0, 30)));
  } catch {
    // Ignore quota errors
  }
}

export function loadTelegramLogs(): TelegramLogItem[] {
  try {
    const raw = localStorage.getItem(TELEGRAM_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveTelegramLogs(items: TelegramLogItem[]): void {
  try {
    localStorage.setItem(TELEGRAM_STORAGE_KEY, JSON.stringify(items.slice(0, 40)));
  } catch {
    // Ignore quota errors
  }
}

export function loadCalendarEvents(): CalendarEventItem[] {
  try {
    const raw = localStorage.getItem(CALENDAR_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCalendarEvents(items: CalendarEventItem[]): void {
  try {
    localStorage.setItem(CALENDAR_STORAGE_KEY, JSON.stringify(items.slice(0, 50)));
  } catch {
    // Ignore quota errors
  }
}

export function loadWebhookConfig(defaults: WebhookConfig): WebhookConfig {
  try {
    const raw = localStorage.getItem(WEBHOOKS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<WebhookConfig>;
    return {
      pdfWebhookUrl:
        typeof parsed.pdfWebhookUrl === 'string' && parsed.pdfWebhookUrl.trim()
          ? parsed.pdfWebhookUrl.trim()
          : defaults.pdfWebhookUrl,
      chatWebhookUrl:
        typeof parsed.chatWebhookUrl === 'string' && parsed.chatWebhookUrl.trim()
          ? parsed.chatWebhookUrl.trim()
          : defaults.chatWebhookUrl,
      gmailWebhookUrl:
        typeof parsed.gmailWebhookUrl === 'string' && parsed.gmailWebhookUrl.trim()
          ? parsed.gmailWebhookUrl.trim()
          : defaults.gmailWebhookUrl,
      telegramWebhookUrl:
        typeof parsed.telegramWebhookUrl === 'string' && parsed.telegramWebhookUrl.trim()
          ? parsed.telegramWebhookUrl.trim()
          : defaults.telegramWebhookUrl,
    };
  } catch {
    return defaults;
  }
}

export function saveWebhookConfig(config: WebhookConfig): void {
  try {
    localStorage.setItem(WEBHOOKS_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore quota errors
  }
}

export function getInitialTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches
    ) {
      return 'dark';
    }
  } catch {
    // Fallback to light
  }
  return 'light';
}

export function persistTheme(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage errors
  }
}
