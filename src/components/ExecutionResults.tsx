import {
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  FileSpreadsheet,
  FileText,
  Mail,
  Send,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import type { DocumentHistoryItem } from '../types';
import { formatCalendarDate, formatFileSize, formatTimestamp } from '../utils/parser';
import { AssistantMessage } from './AssistantMessage';

interface ExecutionResultsProps {
  documentItem: DocumentHistoryItem;
  onToggleTask: (documentId: string, taskIndex: number) => void;
  onSendToTelegram?: (text: string) => void;
}

function getPriorityStyle(priority?: string | null): {
  label: string;
  className: string;
} {
  const normalized = (priority ?? 'Medium').trim().toLowerCase();
  if (normalized === 'high' || normalized === 'urgent' || normalized === 'critical') {
    return {
      label: priority?.trim() || 'High',
      className:
        'bg-[#FCE8E6] text-[#B3261E] dark:bg-[#3B1F1E] dark:text-[#F2B8B5]',
    };
  }
  if (normalized === 'low') {
    return {
      label: priority?.trim() || 'Low',
      className:
        'bg-[#E6F4EA] text-[#137333] dark:bg-[#1B3324] dark:text-[#81C995]',
    };
  }
  return {
    label: priority?.trim() || 'Medium',
    className:
      'bg-[#FEF7E0] text-[#9A5B00] dark:bg-[#382C14] dark:text-[#FDD663]',
  };
}

export function ExecutionResults({
  documentItem,
  onToggleTask,
  onSendToTelegram,
}: ExecutionResultsProps) {
  const [copiedEmail, setCopiedEmail] = useState(false);

  const { result } = documentItem;
  const tasks = Array.isArray(result.tasks) ? result.tasks : [];
  const formattedCalendarDate = formatCalendarDate(result.reminder?.date_time);
  const hasCalendarDate = formattedCalendarDate !== 'No date detected';
  const hasCalendarTitle = Boolean(result.reminder?.title?.trim());
  const hasEmail = Boolean(
    result.followup_email?.subject?.trim() || result.followup_email?.body?.trim()
  );

  const handleCopyEmail = async () => {
    const subject = result.followup_email?.subject?.trim() || '';
    const body = result.followup_email?.body?.trim() || '';
    const combined = subject ? `Subject: ${subject}\n\n${body}` : body;
    if (!combined) return;

    try {
      await navigator.clipboard.writeText(combined);
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      // Fallback copy via temporary textarea
      const textarea = document.createElement('textarea');
      textarea.value = combined;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2000);
    }
  };

  return (
    <motion.div
      key={documentItem.id}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      className="mx-auto w-full max-w-5xl px-5 pt-5 pb-12 sm:px-8"
    >
      {/* Document Context Strip + Subtle Telegram Confirmation Badge */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4EAF2] pb-5 dark:border-[#282B30]">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <FileText className="h-5 w-5 shrink-0 text-[#1A73E8] dark:text-[#8AB4F8]" />
            <h1 className="font-display truncate text-xl font-semibold tracking-tight text-[#1F1F1F] dark:text-[#E8EAED]">
              {documentItem.fileName}
            </h1>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[#5F6368] dark:text-[#9AA0A6] tabular-nums">
            <span>{formatTimestamp(documentItem.createdAt)}</span>
            {documentItem.fileSize ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{formatFileSize(documentItem.fileSize)}</span>
              </>
            ) : null}
            {documentItem.prompt ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate max-w-md italic">“{documentItem.prompt}”</span>
              </>
            ) : null}
          </div>
        </div>

        {/* Subtle "Alert sent to Telegram" confirmation badge */}
        <div className="inline-flex items-center gap-1.5 rounded-full border border-[#CBE4F9] bg-[#EEF7FE] px-3 py-1 text-xs font-medium text-[#0B57D0] dark:border-[#224466] dark:bg-[#142638] dark:text-[#8AB4F8] whitespace-nowrap shrink-0">
          <Send className="h-3 w-3 shrink-0" />
          <span>Alert sent to Telegram</span>
        </div>
      </div>

      {/* 4 Structured Execution Cards */}
      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* 1. Summary Card */}
        <section className="rounded-2xl border border-[#E1E7F0] bg-[#F8FAFD] p-6 dark:border-[#2B2E33] dark:bg-[#1E1F20] lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-[#1F1F1F] dark:text-[#E8EAED]">
              Summary
            </h2>
            <span className="inline-flex items-center rounded-md bg-[#E8F0FE] px-2.5 py-1 text-xs font-medium text-[#0B57D0] dark:bg-[#1C2D47] dark:text-[#A8C7FA] whitespace-nowrap">
              {result.document_type}
            </span>
          </div>
          <p className="mt-4 text-[15px] leading-[1.68] text-[#3C4043] dark:text-[#D1D5DB]">
            {result.summary}
          </p>
        </section>

        {/* 3. Calendar Card */}
        <section className="flex flex-col justify-between rounded-2xl border border-[#E1E7F0] bg-[#F8FAFD] p-6 dark:border-[#2B2E33] dark:bg-[#1E1F20] lg:col-span-5">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-[#1F1F1F] dark:text-[#E8EAED]">
                Calendar
              </h2>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1A73E8] dark:text-[#8AB4F8] whitespace-nowrap">
                <Calendar className="h-3.5 w-3.5 shrink-0" />
                <span>Scheduled on Calendar</span>
              </span>
            </div>

            {hasCalendarDate || hasCalendarTitle ? (
              <div className="mt-4 space-y-3">
                <div>
                  <p className="text-xs text-[#5F6368] dark:text-[#9AA0A6]">Reminder</p>
                  <p className="mt-1 text-[15px] font-medium text-[#1F1F1F] dark:text-[#E8EAED]">
                    {result.reminder?.title?.trim() || 'Document reminder'}
                  </p>
                </div>
                <div className="border-t border-[#E4EAF2] pt-3 dark:border-[#2D3036]">
                  <p className="text-xs text-[#5F6368] dark:text-[#9AA0A6]">Date & time</p>
                  <p className="mt-1 font-mono text-sm font-medium text-[#1F1F1F] tabular-nums dark:text-[#E8EAED]">
                    {formattedCalendarDate}
                  </p>
                </div>
              </div>
            ) : (
              <div className="mt-5 py-3">
                <p className="text-sm font-medium text-[#5F6368] dark:text-[#9AA0A6]">
                  No date detected
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#70757A] dark:text-[#80868B]">
                  No specific deadline or meeting timestamp was found in this document.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* 2. Tasks Card */}
        <section className="rounded-2xl border border-[#E1E7F0] bg-[#F8FAFD] p-6 dark:border-[#2B2E33] dark:bg-[#1E1F20] lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-baseline gap-2">
              <h2 className="font-display text-base font-semibold text-[#1F1F1F] dark:text-[#E8EAED]">
                Tasks
              </h2>
              <span className="font-mono text-xs text-[#5F6368] tabular-nums dark:text-[#9AA0A6]">
                {tasks.length}
              </span>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#137333] dark:text-[#81C995] whitespace-nowrap">
              <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
              <span>Synced to Google Sheets</span>
            </span>
          </div>

          {tasks.length === 0 ? (
            <div className="mt-5 py-4 text-sm text-[#5F6368] dark:text-[#9AA0A6]">
              No actionable tasks were extracted from this PDF.
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-[#E4EAF2] dark:divide-[#2D3036]">
              {tasks.map((task, idx) => {
                const priority = getPriorityStyle(task.priority);
                return (
                  <li
                    key={`${task.title}-${idx}`}
                    className="flex items-start justify-between gap-3 py-3 first:pt-1 last:pb-0"
                  >
                    <button
                      type="button"
                      onClick={() => onToggleTask(documentItem.id, idx)}
                      aria-label={
                        task.completed
                          ? `Mark "${task.title}" incomplete`
                          : `Mark "${task.title}" complete`
                      }
                      className="group flex min-w-0 flex-1 items-start gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8] rounded-md"
                    >
                      {task.completed ? (
                        <CheckCircle2 className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[#1A73E8] dark:text-[#8AB4F8]" />
                      ) : (
                        <Circle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[#9AA0A6] transition-colors group-hover:text-[#1A73E8] dark:text-[#6E737B] dark:group-hover:text-[#8AB4F8]" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm font-medium leading-snug ${
                            task.completed
                              ? 'text-[#70757A] line-through dark:text-[#80868B]'
                              : 'text-[#1F1F1F] dark:text-[#E8EAED]'
                          }`}
                        >
                          {task.title}
                        </p>
                        {task.due_date && (
                          <p className="mt-1 font-mono text-xs text-[#5F6368] tabular-nums dark:text-[#9AA0A6]">
                            Due {task.due_date}
                          </p>
                        )}
                      </div>
                    </button>

                    <span
                      className={`mt-0.5 shrink-0 rounded-md px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${priority.className}`}
                    >
                      {priority.label}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* 4. Email Draft Card */}
        <section className="flex flex-col rounded-2xl border border-[#E1E7F0] bg-[#F8FAFD] p-6 dark:border-[#2B2E33] dark:bg-[#1E1F20] lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-[#1F1F1F] dark:text-[#E8EAED]">
              Email Draft
            </h2>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1A73E8] dark:text-[#8AB4F8] whitespace-nowrap">
                <Mail className="h-3.5 w-3.5 shrink-0" />
                <span>Saved to Gmail Drafts</span>
              </span>
              {hasEmail && (
                <button
                  type="button"
                  onClick={handleCopyEmail}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D2DCEB] bg-white px-3 py-1.5 text-xs font-medium text-[#1F1F1F] transition-colors hover:border-[#1A73E8] hover:text-[#1A73E8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8] dark:border-[#3A3E46] dark:bg-[#131314] dark:text-[#E3E3E3] dark:hover:border-[#8AB4F8] dark:hover:text-[#8AB4F8] whitespace-nowrap"
                >
                  {copiedEmail ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#137333] dark:text-[#81C995]" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy Email</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {hasEmail ? (
            <div className="mt-4 flex flex-1 flex-col space-y-3">
              <div className="border-b border-[#E4EAF2] pb-3 dark:border-[#2D3036]">
                <span className="text-xs text-[#5F6368] dark:text-[#9AA0A6]">Subject</span>
                <p className="mt-0.5 text-sm font-semibold text-[#1F1F1F] dark:text-[#E8EAED]">
                  {result.followup_email?.subject?.trim() || '(No subject)'}
                </p>
              </div>
              <div className="flex-1 whitespace-pre-wrap text-sm leading-relaxed text-[#3C4043] dark:text-[#D1D5DB]">
                {result.followup_email?.body?.trim() || ''}
              </div>
            </div>
          ) : (
            <div className="mt-5 py-4 text-sm text-[#5F6368] dark:text-[#9AA0A6]">
              No follow-up email draft was generated for this document.
            </div>
          )}
        </section>
      </div>

      {/* Optional follow-up text chat turns */}
      {documentItem.chatTurns && documentItem.chatTurns.length > 0 && (
        <div className="mt-8 space-y-4 border-t border-[#E4EAF2] pt-6 dark:border-[#282B30]">
          <h3 className="font-display text-sm font-semibold text-[#5F6368] dark:text-[#9AA0A6]">
            Follow-up conversation
          </h3>
          <div className="space-y-4">
            {documentItem.chatTurns.map((turn) => (
              <AssistantMessage
                key={turn.id}
                turn={turn}
                onSendToTelegram={onSendToTelegram}
              />
            ))}
          </div>
        </div>
      )}
    </motion.div>
  );
}
