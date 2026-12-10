export interface TaskItem {
  title: string;
  due_date?: string | null;
  priority?: string | null;
  completed?: boolean;
}

export interface ReminderData {
  title?: string | null;
  date_time?: string | null;
}

export interface FollowupEmail {
  subject?: string | null;
  body?: string | null;
}

export interface ExecutionResult {
  document_type: string;
  summary: string;
  tasks: TaskItem[];
  reminder?: ReminderData | null;
  followup_email?: FollowupEmail | null;
}

export interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  mode?: WorkspaceView;
  animate?: boolean;
}

export interface ChatSession {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  turns: ChatTurn[];
}

export interface DocumentHistoryItem {
  id: string;
  fileName: string;
  fileSize?: number;
  prompt?: string;
  createdAt: string;
  source?: 'n8n' | 'assistant';
  result: ExecutionResult;
  chatTurns?: ChatTurn[];
}

export interface GmailTriageItem {
  id: string;
  sender: string;
  subject: string;
  createdAt: string;
  priority: string;
  category: string;
  tldr: string;
  key_points: string[];
  tasks: TaskItem[];
  suggested_reply: {
    subject: string;
    body: string;
  };
  telegram_alert: string;
}

export interface TelegramLogItem {
  id: string;
  message: string;
  createdAt: string;
  delivery: 'webhook' | 'copied';
}

export interface CalendarEventItem {
  id: string;
  title: string;
  date_time: string;
  notes?: string;
  source: string;
  createdAt: string;
}

export interface WebhookConfig {
  pdfWebhookUrl: string;
  chatWebhookUrl: string;
  gmailWebhookUrl: string;
  telegramWebhookUrl: string;
}

export type WorkspaceView = 'home' | 'gmail' | 'telegram' | 'calendar' | 'sheets';

export type LoadingStage = 0 | 1 | 2;

export const LOADING_STAGES: readonly string[] = [
  'Reading PDF...',
  'Analyzing with Gemini...',
  'Syncing to Workspace & Telegram...',
] as const;
