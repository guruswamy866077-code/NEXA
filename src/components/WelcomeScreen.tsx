import {
  Calendar,
  FileSpreadsheet,
  Mail,
  MessageSquare,
  Send,
  Upload,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { WorkspaceView } from '../types';

interface WelcomeScreenProps {
  onPickPdf: () => void;
  onOpenTool: (view: WorkspaceView) => void;
  onQuickPrompt: (prompt: string) => void;
}

const CONNECTED_DESTINATIONS: {
  label: string;
  view: WorkspaceView;
  icon: typeof FileSpreadsheet;
}[] = [
  { label: 'Google Sheets', view: 'sheets', icon: FileSpreadsheet },
  { label: 'Google Calendar', view: 'calendar', icon: Calendar },
  { label: 'Gmail Drafts', view: 'gmail', icon: Mail },
  { label: 'Telegram', view: 'telegram', icon: Send },
];

const QUICK_STARTERS = [
  {
    title: 'Plan my day',
    prompt:
      'Help me structure a high-focus daily schedule with 3 top priorities, deep work blocks, and an end-of-day review checklist.',
    icon: MessageSquare,
  },
  {
    title: 'Read & triage Gmail',
    view: 'gmail' as WorkspaceView,
    icon: Mail,
  },
  {
    title: 'Draft a Telegram update',
    view: 'telegram' as WorkspaceView,
    icon: Send,
  },
];

export function WelcomeScreen({
  onPickPdf,
  onOpenTool,
  onQuickPrompt,
}: WelcomeScreenProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
      className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-6 pt-6 pb-10 text-center"
    >
      {/* Headline */}
      <h1 className="font-display max-w-2xl text-[clamp(2.15rem,4.2vw,3.25rem)] font-semibold leading-[1.12] tracking-[-0.025em] text-[#1F1F1F] [text-wrap:balance] dark:text-[#E8EAED]">
        Personal <span className="ambient-headline-accent">AI Assistant</span>
      </h1>

      <p className="mt-3.5 max-w-xl text-base leading-relaxed text-[#5F6368] dark:text-[#9AA0A6]">
        Manage PDF execution, Gmail reading, Telegram briefings, calendar scheduling, and everyday tasks from one place.
      </p>

      {/* 4 subtle interactive status pills */}
      <div
        aria-label="Workspace assistant destinations"
        className="mt-7 flex flex-wrap items-center justify-center gap-2.5"
      >
        {CONNECTED_DESTINATIONS.map(({ label, view, icon: Icon }) => (
          <button
            key={label}
            type="button"
            onClick={() => onOpenTool(view)}
            className="inline-flex items-center gap-2 rounded-full border border-[#E1E7F0] bg-[#F8FAFD] px-3.5 py-1.5 text-xs font-medium text-[#444746] transition-colors hover:border-[#1A73E8]/60 hover:bg-[#EFF5FE] hover:text-[#0B57D0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8] dark:border-[#2E3136] dark:bg-[#1E1F20] dark:text-[#C4C7C5] dark:hover:border-[#8AB4F8]/60 dark:hover:bg-[#1A2639] dark:hover:text-[#A8C7FA] whitespace-nowrap"
          >
            <Icon className="h-3.5 w-3.5 shrink-0 text-[#1A73E8] dark:text-[#8AB4F8]" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* PDF Upload Drop Zone */}
      <button
        type="button"
        onClick={onPickPdf}
        className="group mt-8 flex w-full max-w-lg flex-col items-center justify-center rounded-2xl border border-dashed border-[#C7D4E6] bg-[#F8FAFD]/75 px-6 py-6 transition-colors duration-150 hover:border-[#1A73E8] hover:bg-[#EFF5FE]/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8] dark:border-[#343840] dark:bg-[#1E1F20]/65 dark:hover:border-[#8AB4F8] dark:hover:bg-[#1A2639]/40"
      >
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#E8F0FE] text-[#1A73E8] transition-transform duration-150 group-hover:scale-105 dark:bg-[#1E2E47] dark:text-[#8AB4F8]">
          <Upload className="h-4.5 w-4.5" />
        </div>
        <span className="mt-3 text-sm font-medium text-[#1F1F1F] dark:text-[#E3E3E3]">
          Upload or drop any PDF to extract tasks, calendar & email
        </span>
        <span className="mt-1 text-xs text-[#5F6368] dark:text-[#9AA0A6]">
          Or open the 3-dot menu on the top right for Gmail, Telegram, Calendar & Sheets
        </span>
      </button>

      {/* Personal AI Assistant Quick Starters */}
      <div className="mt-5 grid w-full max-w-lg grid-cols-1 gap-2.5 sm:grid-cols-3">
        {QUICK_STARTERS.map((starter) => {
          const Icon = starter.icon;
          return (
            <button
              key={starter.title}
              type="button"
              onClick={() => {
                if (starter.view) {
                  onOpenTool(starter.view);
                } else if (starter.prompt) {
                  onQuickPrompt(starter.prompt);
                }
              }}
              className="flex items-center justify-center gap-2 rounded-xl border border-[#E1E7F0] bg-white px-3.5 py-2.5 text-xs font-medium text-[#3C4043] transition-colors hover:border-[#1A73E8]/60 hover:bg-[#F8FAFD] hover:text-[#1A73E8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8] dark:border-[#2C2F36] dark:bg-[#1A1B1E] dark:text-[#C4C7C5] dark:hover:border-[#8AB4F8]/60 dark:hover:bg-[#23252A] dark:hover:text-[#A8C7FA] whitespace-nowrap"
            >
              <Icon className="h-3.5 w-3.5 shrink-0 text-[#1A73E8] dark:text-[#8AB4F8]" />
              <span className="truncate">{starter.title}</span>
            </button>
          );
        })}
      </div>
    </motion.div>
  );
}
