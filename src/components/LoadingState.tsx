import { Check, FileText, Loader2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { LOADING_STAGES, type LoadingStage } from '../types';

interface LoadingStateProps {
  stage: LoadingStage;
  fileName?: string | null;
  mode: 'pdf' | 'chat';
}

export function LoadingState({ stage, fileName, mode }: LoadingStateProps) {
  const activeLabel =
    mode === 'chat' ? 'Sending message...' : LOADING_STAGES[stage];

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      className="mx-auto w-full max-w-4xl px-5 pt-6 pb-12 sm:px-8"
      role="status"
      aria-live="polite"
    >
      {/* Active status card */}
      <div className="rounded-2xl border border-[#DCE5F4] bg-[#F8FAFD] p-6 dark:border-[#2C313A] dark:bg-[#1E1F20]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#E8F0FE] text-[#1A73E8] dark:bg-[#1C2D47] dark:text-[#8AB4F8]">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
            <div>
              <AnimatePresence mode="wait">
                <motion.p
                  key={activeLabel}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18 }}
                  className="font-display text-base font-semibold text-[#1F1F1F] dark:text-[#E8EAED]"
                >
                  {activeLabel}
                </motion.p>
              </AnimatePresence>
              {fileName && (
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#5F6368] dark:text-[#9AA0A6]">
                  <FileText className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate max-w-[260px] sm:max-w-md">{fileName}</span>
                </p>
              )}
            </div>
          </div>
        </div>

        {/* 3-stage smooth progress rail for PDF workflow */}
        {mode === 'pdf' && (
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {LOADING_STAGES.map((label, idx) => {
              const isDone = idx < stage;
              const isCurrent = idx === stage;
              return (
                <div
                  key={label}
                  className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium transition-colors duration-200 ${
                    isDone
                      ? 'border-[#C6DAF7] bg-[#EFF5FE] text-[#0B57D0] dark:border-[#294066] dark:bg-[#18263C] dark:text-[#A8C7FA]'
                      : isCurrent
                        ? 'border-[#1A73E8]/50 bg-white text-[#1F1F1F] dark:border-[#8AB4F8]/50 dark:bg-[#25272B] dark:text-[#E8EAED]'
                        : 'border-[#E6ECF4] bg-transparent text-[#80868B] dark:border-[#2B2E33] dark:text-[#6E737B]'
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-mono tabular-nums ${
                      isDone
                        ? 'bg-[#1A73E8] text-white dark:bg-[#8AB4F8] dark:text-[#062E6F]'
                        : isCurrent
                          ? 'bg-[#E8F0FE] text-[#1A73E8] dark:bg-[#1E3352] dark:text-[#8AB4F8]'
                          : 'bg-[#EAEEF5] text-[#80868B] dark:bg-[#2B2E33] dark:text-[#6E737B]'
                    }`}
                  >
                    {isDone ? <Check className="h-3 w-3 stroke-[2.5]" /> : idx + 1}
                  </span>
                  <span className="truncate">{label}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Matching 4-card skeleton layout */}
      {mode === 'pdf' && (
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          {[0, 1, 2, 3].map((cardIdx) => (
            <div
              key={cardIdx}
              className="rounded-2xl border border-[#E6ECF4] bg-white p-5 dark:border-[#282B30] dark:bg-[#1A1B1E]"
            >
              <div className="flex items-center justify-between">
                <div className="h-4 w-28 animate-pulse rounded bg-[#E8EEF6] dark:bg-[#2A2D33]" />
                <div className="h-5 w-24 animate-pulse rounded-full bg-[#EFF4FB] dark:bg-[#24272D]" />
              </div>
              <div className="mt-4 space-y-2.5">
                <div className="h-3.5 w-full animate-pulse rounded bg-[#EFF4FB] dark:bg-[#24272D]" />
                <div className="h-3.5 w-5/6 animate-pulse rounded bg-[#EFF4FB] dark:bg-[#24272D]" />
                <div className="h-3.5 w-2/3 animate-pulse rounded bg-[#EFF4FB] dark:bg-[#24272D]" />
              </div>
            </div>
          ))}
        </div>
      )}
    </motion.div>
  );
}
