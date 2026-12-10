import type { ExecutionResult, FollowupEmail, ReminderData, TaskItem } from '../types';

const EMPTY_VALUE_STRINGS = new Set([
  '',
  'null',
  'none',
  'n/a',
  'na',
  'undefined',
  'not specified',
  'no date',
  'no date detected',
]);

function toCleanString(value: unknown): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return null;
}

function toCleanDateString(value: unknown): string | null {
  const str = toCleanString(value);
  if (!str) return null;
  if (EMPTY_VALUE_STRINGS.has(str.toLowerCase())) return null;
  return str;
}

function tryParseJsonString(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (!trimmed) return value;

  // Strip optional markdown JSON code fences
  const fenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  if (
    (fenced.startsWith('{') && fenced.endsWith('}')) ||
    (fenced.startsWith('[') && fenced.endsWith(']'))
  ) {
    try {
      return JSON.parse(fenced);
    } catch {
      // Fall through to embedded JSON extraction
    }
  }

  // Try extracting the first JSON object embedded inside surrounding prose
  const firstBrace = fenced.indexOf('{');
  const lastBrace = fenced.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    try {
      return JSON.parse(fenced.slice(firstBrace, lastBrace + 1));
    } catch {
      return value;
    }
  }

  return value;
}

function hasExecutionKeys(obj: Record<string, unknown>): boolean {
  return (
    'summary' in obj ||
    'document_type' in obj ||
    'documentType' in obj ||
    'tasks' in obj ||
    'reminder' in obj ||
    'followup_email' in obj ||
    'followupEmail' in obj ||
    'email_draft' in obj
  );
}

function unwrapPayload(raw: unknown, depth = 0): Record<string, unknown> | null {
  if (depth > 8 || raw === null || raw === undefined) return null;

  const parsed = tryParseJsonString(raw);

  // Unwrap n8n array responses like [{ ... }]
  if (Array.isArray(parsed)) {
    if (parsed.length === 0) return null;
    return unwrapPayload(parsed[0], depth + 1);
  }

  if (!parsed || typeof parsed !== 'object') {
    return null;
  }

  const obj = parsed as Record<string, unknown>;

  if (hasExecutionKeys(obj)) {
    return obj;
  }

  // Unwrap Gemini native response shape: candidates[0].content.parts[0].text
  if (Array.isArray(obj.candidates) && obj.candidates.length > 0) {
    const unwrapped = unwrapPayload(obj.candidates[0], depth + 1);
    if (unwrapped) return unwrapped;
  }

  if (obj.content && typeof obj.content === 'object') {
    const contentObj = obj.content as Record<string, unknown>;
    if (Array.isArray(contentObj.parts) && contentObj.parts.length > 0) {
      const unwrapped = unwrapPayload(contentObj.parts[0], depth + 1);
      if (unwrapped) return unwrapped;
    }
  }

  if (Array.isArray(obj.parts) && obj.parts.length > 0) {
    const unwrapped = unwrapPayload(obj.parts[0], depth + 1);
    if (unwrapped) return unwrapped;
  }

  // Unwrap OpenAI-like shape: choices[0].message.content
  if (Array.isArray(obj.choices) && obj.choices.length > 0) {
    const unwrapped = unwrapPayload(obj.choices[0], depth + 1);
    if (unwrapped) return unwrapped;
  }

  // Unwrap common n8n wrapper keys recursively
  const wrapperKeys = [
    'output',
    'data',
    'json',
    'result',
    'response',
    'body',
    'text',
    'message',
    'content',
  ];
  for (const key of wrapperKeys) {
    if (key in obj && obj[key] !== undefined && obj[key] !== null) {
      const unwrapped = unwrapPayload(obj[key], depth + 1);
      if (unwrapped) return unwrapped;
    }
  }

  return obj;
}

export function extractErrorMessage(rawText: string, status: number): string {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return `Webhook request failed with HTTP ${status}.`;
  }

  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    const msg =
      toCleanString(parsed.message) ||
      toCleanString(parsed.error) ||
      toCleanString(parsed.hint);

    if (msg) {
      if (status >= 500 && msg.toLowerCase().includes('error in workflow')) {
        return 'Your n8n workflow returned HTTP 500 ("Error in workflow"). The PDF reached n8n, so check the Executions tab in n8n to see which node failed.';
      }
      return `n8n webhook error (HTTP ${status}): ${msg}`;
    }
  } catch {
    // Not JSON; fall back to plain text excerpt
  }

  return `Webhook returned HTTP ${status}: ${trimmed.slice(0, 180)}`;
}

export function normalizeExecutionResponse(raw: unknown): ExecutionResult {
  if (typeof raw === 'string' && !raw.trim()) {
    throw new Error(
      'The n8n webhook returned an empty response. Make sure your workflow ends with a "Respond to Webhook" node returning JSON.'
    );
  }

  const obj = unwrapPayload(raw);

  if (!obj) {
    const fallbackText = toCleanString(raw);
    if (fallbackText) {
      return {
        document_type: 'Document',
        summary: fallbackText,
        tasks: [],
        reminder: null,
        followup_email: null,
      };
    }
    throw new Error(
      'The webhook returned an unexpected response format instead of structured JSON.'
    );
  }

  const document_type =
    toCleanString(obj.document_type) ||
    toCleanString(obj.documentType) ||
    toCleanString(obj.type) ||
    'Document';

  const summary =
    toCleanString(obj.summary) ||
    toCleanString(obj.message) ||
    toCleanString(obj.text) ||
    toCleanString(obj.output) ||
    'No summary was returned for this document.';

  const rawTasksCandidate = tryParseJsonString(obj.tasks);
  const rawTasks = Array.isArray(rawTasksCandidate) ? rawTasksCandidate : [];
  const tasks: TaskItem[] = rawTasks
    .map((item): TaskItem | null => {
      if (typeof item === 'string' && item.trim()) {
        return {
          title: item.trim(),
          due_date: null,
          priority: 'Medium',
          completed: false,
        };
      }
      if (!item || typeof item !== 'object') return null;
      const rec = item as Record<string, unknown>;
      const title =
        toCleanString(rec.title) ||
        toCleanString(rec.task) ||
        toCleanString(rec.name) ||
        toCleanString(rec.description);
      if (!title) return null;

      return {
        title,
        due_date:
          toCleanDateString(rec.due_date) ||
          toCleanDateString(rec.dueDate) ||
          toCleanDateString(rec.date),
        priority: toCleanString(rec.priority) || 'Medium',
        completed: Boolean(rec.completed),
      };
    })
    .filter((t): t is TaskItem => t !== null);

  let reminder: ReminderData | null = null;
  let rawReminder = tryParseJsonString(obj.reminder ?? obj.calendar);
  if (Array.isArray(rawReminder) && rawReminder.length > 0) {
    rawReminder = rawReminder[0];
  }
  if (rawReminder && typeof rawReminder === 'object' && !Array.isArray(rawReminder)) {
    const r = rawReminder as Record<string, unknown>;
    const title = toCleanDateString(r.title ?? r.summary ?? r.event);
    const date_time =
      toCleanDateString(r.date_time) ||
      toCleanDateString(r.dateTime) ||
      toCleanDateString(r.datetime) ||
      toCleanDateString(r.date);
    if (title || date_time) {
      reminder = { title, date_time };
    }
  }

  let followup_email: FollowupEmail | null = null;
  const rawEmail = tryParseJsonString(
    obj.followup_email ?? obj.followupEmail ?? obj.email_draft ?? obj.email
  );
  if (rawEmail && typeof rawEmail === 'object' && !Array.isArray(rawEmail)) {
    const e = rawEmail as Record<string, unknown>;
    const subject = toCleanString(e.subject);
    const body = toCleanString(e.body ?? e.content ?? e.text);
    if (subject || body) {
      followup_email = { subject, body };
    }
  }

  return {
    document_type,
    summary,
    tasks,
    reminder,
    followup_email,
  };
}

export function extractChatReply(raw: unknown): string {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return 'Received an empty response from the chat webhook.';
    const parsed = tryParseJsonString(trimmed);
    if (typeof parsed === 'string') return parsed.trim();
    return extractChatReply(parsed);
  }

  if (Array.isArray(raw) && raw.length > 0) {
    return extractChatReply(raw[0]);
  }

  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    const candidateKeys = [
      'reply',
      'output',
      'response',
      'message',
      'text',
      'answer',
      'content',
      'summary',
    ];
    for (const key of candidateKeys) {
      const value = obj[key];
      if (typeof value === 'string' && value.trim()) {
        return value.trim();
      }
      if (value && typeof value === 'object') {
        const nested = extractChatReply(value);
        if (nested && nested !== 'Received an empty response from the chat webhook.') {
          return nested;
        }
      }
    }
    return JSON.stringify(obj, null, 2);
  }

  return 'Received an empty response from the chat webhook.';
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatTimestamp(iso: string): string {
  try {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return iso;
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(date);
  } catch {
    return iso;
  }
}

export function formatCalendarDate(raw?: string | null): string {
  const cleaned = toCleanDateString(raw);
  if (!cleaned) return 'No date detected';
  const parsed = new Date(cleaned);
  if (!Number.isNaN(parsed.getTime()) && /\d{4}-\d{2}-\d{2}/.test(cleaned)) {
    const hasTime = /T\d{2}:\d{2}|\d{1,2}:\d{2}/.test(cleaned);
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      ...(hasTime ? { hour: 'numeric', minute: '2-digit' } : {}),
    }).format(parsed);
  }
  return cleaned;
}
