import { ArrowUp, FileText, Paperclip, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatFileSize } from '../utils/parser';

interface InputComposerProps {
  selectedFile: File | null;
  onSelectFile: (file: File | null) => void;
  promptText: string;
  onPromptChange: (value: string) => void;
  onSubmit: () => void;
  isLoading: boolean;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onInvalidFile: (message: string) => void;
}

export function InputComposer({
  selectedFile,
  onSelectFile,
  promptText,
  onPromptChange,
  onSubmit,
  isLoading,
  fileInputRef,
  onInvalidFile,
}: InputComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [isBarDragging, setIsBarDragging] = useState(false);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 148)}px`;
  }, [promptText]);

  const handleFilePicked = (file?: File | null) => {
    if (!file) return;
    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      onInvalidFile('Only PDF files are supported. Please select a .pdf document.');
      return;
    }
    onSelectFile(file);
  };

  const canSend = !isLoading && (Boolean(selectedFile) || promptText.trim().length > 0);

  return (
    <div className="pointer-events-none sticky bottom-0 z-20 w-full bg-gradient-to-t from-white via-white/95 to-transparent px-4 pt-4 pb-5 dark:from-[#131314] dark:via-[#131314]/95 sm:px-6">
      <div className="pointer-events-auto mx-auto w-full max-w-3xl">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!isLoading) setIsBarDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            setIsBarDragging(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setIsBarDragging(false);
            if (isLoading) return;
            const dropped = e.dataTransfer.files?.[0];
            handleFilePicked(dropped);
          }}
          className={`rounded-[26px] border bg-[#F0F4F9] px-3.5 py-2.5 shadow-[0_2px_12px_rgba(15,23,42,0.06)] transition-all duration-150 focus-within:border-[#1A73E8] focus-within:bg-white focus-within:shadow-[0_4px_20px_rgba(26,115,232,0.12)] dark:bg-[#1E1F20] dark:shadow-[0_4px_20px_rgba(0,0,0,0.35)] dark:focus-within:border-[#8AB4F8] dark:focus-within:bg-[#232528] ${
            isBarDragging
              ? 'border-[#1A73E8] bg-[#E8F0FE] dark:border-[#8AB4F8] dark:bg-[#1A2639]'
              : 'border-[#DCE3EE] dark:border-[#32353B]'
          }`}
        >
          {/* File Preview Chip */}
          {selectedFile && (
            <div className="mb-2 flex items-center">
              <div className="inline-flex max-w-full items-center gap-2 rounded-xl border border-[#CBD9EE] bg-white px-3 py-1.5 text-xs text-[#1F1F1F] dark:border-[#3A4352] dark:bg-[#131314] dark:text-[#E3E3E3]">
                <FileText className="h-3.5 w-3.5 shrink-0 text-[#1A73E8] dark:text-[#8AB4F8]" />
                <span className="max-w-[200px] truncate font-medium sm:max-w-[320px]">
                  {selectedFile.name}
                </span>
                <span className="shrink-0 font-mono text-[11px] text-[#5F6368] tabular-nums dark:text-[#9AA0A6]">
                  {formatFileSize(selectedFile.size)}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectFile(null)}
                  disabled={isLoading}
                  aria-label="Remove attached PDF"
                  className="ml-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[#5F6368] transition-colors hover:bg-[#F0F4F9] hover:text-[#1F1F1F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8] dark:text-[#9AA0A6] dark:hover:bg-[#2A2D32] dark:hover:text-[#E3E3E3]"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            </div>
          )}

          {/* Input Row */}
          <div className="flex items-end gap-2">
            {/* Hidden PDF File Input */}
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => {
                handleFilePicked(e.target.files?.[0]);
                e.target.value = '';
              }}
            />

            {/* PDF Upload Button */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isLoading}
              aria-label="Upload PDF document"
              title="Upload or drop PDF"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#444746] transition-colors hover:bg-[#DFE6F0] hover:text-[#1A73E8] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8] dark:text-[#C4C7C5] dark:hover:bg-[#2E3136] dark:hover:text-[#8AB4F8]"
            >
              <Paperclip className="h-[18px] w-[18px]" />
            </button>

            {/* Optional Text Input */}
            <textarea
              ref={textareaRef}
              rows={1}
              value={promptText}
              disabled={isLoading}
              onChange={(e) => onPromptChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  if (canSend) onSubmit();
                }
              }}
              placeholder={
                selectedFile
                  ? 'Add optional instructions for this PDF, or press send...'
                  : 'Ask your personal AI assistant anything, or drop a PDF...'
              }
              aria-label="Optional instructions or message"
              className="max-h-[148px] min-h-[40px] flex-1 resize-none bg-transparent py-2 text-[15px] leading-relaxed text-[#1F1F1F] placeholder:text-[#5F6368] focus:outline-none disabled:opacity-50 dark:text-[#E3E3E3] dark:placeholder:text-[#8E918F]"
            />

            {/* Send Arrow Button */}
            <button
              type="button"
              onClick={onSubmit}
              disabled={!canSend}
              aria-label="Send document or message"
              title={selectedFile ? 'Process PDF' : 'Send message'}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#1E1F20] ${
                canSend
                  ? 'bg-[#1A73E8] text-white hover:bg-[#1557B0] active:scale-95 dark:bg-[#8AB4F8] dark:text-[#062E6F] dark:hover:bg-[#A8C7FA]'
                  : 'cursor-not-allowed bg-[#DDE3EC] text-[#80868B] dark:bg-[#2D3035] dark:text-[#5F6368]'
              }`}
            >
              <ArrowUp className="h-[18px] w-[18px] stroke-[2.25]" />
            </button>
          </div>
        </div>

        <p className="mt-2 text-center text-[11px] text-[#5F6368] dark:text-[#8E918F]">
          Attach a PDF to extract summary, tasks, calendar reminders, and an email draft.
        </p>
      </div>
    </div>
  );
}
