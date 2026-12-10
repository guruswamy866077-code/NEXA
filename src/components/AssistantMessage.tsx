import { Check, Copy, Loader2, Send, Square, Volume2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { ChatTurn } from '../types';
import { formatTimestamp } from '../utils/parser';

interface AssistantMessageProps {
  turn: ChatTurn;
  onSendToTelegram?: (text: string) => void;
  onStreamTick?: () => void;
}

// Single active audio controller across all messages so voices never overlap
let stopCurrentVoicePlayback: (() => void) | null = null;
const ttsAudioCache = new Map<string, string>();

function stripMarkdownForSpeech(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, ' Code snippet omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function pickFemaleBrowserVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const femaleKeywords = [
    'google us english',
    'samantha',
    'aria',
    'jenny',
    'zira',
    'sonia',
    'karen',
    'victoria',
    'moira',
    'tessa',
    'ava',
    'allison',
    'susan',
    'female',
    'woman',
  ];

  const englishVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
  for (const kw of femaleKeywords) {
    const match = englishVoices.find((v) => v.name.toLowerCase().includes(kw));
    if (match) return match;
  }
  return englishVoices[0] ?? voices[0] ?? null;
}

function splitIntoStreamTokens(text: string): string[] {
  // Preserve newlines and natural sentence/word boundaries for fluid Gemini-like generation
  const tokens = text.match(/(\S+\s*|\n+)/g);
  return tokens ?? [text];
}

export function AssistantMessage({
  turn,
  onSendToTelegram,
  onStreamTick,
}: AssistantMessageProps) {
  const [copied, setCopied] = useState(false);
  const [voiceState, setVoiceState] = useState<'idle' | 'loading' | 'playing'>('idle');
  const shouldAnimate = turn.role === 'assistant' && Boolean(turn.animate);

  const [displayedText, setDisplayedText] = useState<string>(
    shouldAnimate ? '' : turn.content
  );
  const [isGenerating, setIsGenerating] = useState<boolean>(shouldAnimate);

  const hasAnimatedRef = useRef<boolean>(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const onStreamTickRef = useRef(onStreamTick);
  onStreamTickRef.current = onStreamTick;

  // Progressive sentence-by-sentence / word-by-word AI generation effect
  useEffect(() => {
    if (!shouldAnimate || hasAnimatedRef.current) {
      setDisplayedText(turn.content);
      setIsGenerating(false);
      return;
    }

    hasAnimatedRef.current = true;
    const tokens = splitIntoStreamTokens(turn.content);
    let idx = 0;
    let timerId: number | null = null;
    let cancelled = false;

    setDisplayedText('');
    setIsGenerating(true);

    const step = () => {
      if (cancelled) return;
      if (idx >= tokens.length) {
        setDisplayedText(turn.content);
        setIsGenerating(false);
        return;
      }

      const nextToken = tokens[idx];
      idx += 1;
      setDisplayedText(tokens.slice(0, idx).join(''));
      onStreamTickRef.current?.();

      // Pause briefly at sentence boundaries for a natural sentence-by-sentence rhythm
      const trimmed = nextToken.trimEnd();
      const endsSentence = /[.!?]$/.test(trimmed) || nextToken.includes('\n');
      const baseDelay = tokens.length > 140 ? 18 : 28;
      const delay = endsSentence ? 170 : baseDelay;

      timerId = window.setTimeout(step, delay);
    };

    timerId = window.setTimeout(step, 40);

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [shouldAnimate, turn.content]);

  // Clean up audio if message unmounts
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(turn.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = turn.content;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const stopLocalPlayback = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setVoiceState('idle');
  };

  const speakWithBrowserFemaleVoice = (plainText: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setVoiceState('idle');
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(plainText);
    const voice = pickFemaleBrowserVoice();
    if (voice) utterance.voice = voice;
    utterance.lang = 'en-US';
    utterance.pitch = 1.1;
    utterance.rate = 1.0;

    utterance.onend = () => {
      setVoiceState('idle');
      stopCurrentVoicePlayback = null;
    };
    utterance.onerror = () => {
      setVoiceState('idle');
      stopCurrentVoicePlayback = null;
    };

    stopCurrentVoicePlayback = stopLocalPlayback;
    setVoiceState('playing');
    window.speechSynthesis.speak(utterance);
  };

  const handleToggleVoice = async () => {
    if (voiceState === 'playing' || voiceState === 'loading') {
      stopLocalPlayback();
      stopCurrentVoicePlayback = null;
      return;
    }

    // Stop any other message that is currently speaking
    if (stopCurrentVoicePlayback) {
      stopCurrentVoicePlayback();
      stopCurrentVoicePlayback = null;
    }

    const plainText = stripMarkdownForSpeech(turn.content);
    if (!plainText) return;

    // Instant replay if cached
    const cachedDataUrl = ttsAudioCache.get(turn.id);
    if (cachedDataUrl) {
      const audio = new Audio(cachedDataUrl);
      audioRef.current = audio;
      stopCurrentVoicePlayback = stopLocalPlayback;
      setVoiceState('playing');
      audio.onended = () => {
        setVoiceState('idle');
        stopCurrentVoicePlayback = null;
      };
      audio.onerror = () => {
        speakWithBrowserFemaleVoice(plainText);
      };
      try {
        await audio.play();
      } catch {
        speakWithBrowserFemaleVoice(plainText);
      }
      return;
    }

    setVoiceState('loading');

    try {
      const res = await fetch('/api/assistant/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: plainText }),
      });

      if (!res.ok) {
        throw new Error('TTS unavailable');
      }

      const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
      if (!data.audioBase64) {
        throw new Error('Missing audio payload');
      }

      const dataUrl = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
      ttsAudioCache.set(turn.id, dataUrl);

      const audio = new Audio(dataUrl);
      audioRef.current = audio;
      stopCurrentVoicePlayback = stopLocalPlayback;
      setVoiceState('playing');

      audio.onended = () => {
        setVoiceState('idle');
        stopCurrentVoicePlayback = null;
      };
      audio.onerror = () => {
        speakWithBrowserFemaleVoice(plainText);
      };
      await audio.play();
    } catch {
      // Fallback cleanly to natural browser female voice
      speakWithBrowserFemaleVoice(plainText);
    }
  };

  // User bubble (clean Gemini-style right-aligned soft blue pill)
  if (turn.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-2xl rounded-3xl bg-[#E8F0FE] px-5 py-3 text-[15px] leading-relaxed text-[#041E49] dark:bg-[#1C2D47] dark:text-[#D3E3FD]">
          <p className="whitespace-pre-wrap">{turn.content}</p>
        </div>
      </div>
    );
  }

  // AI response (clean unboxed Gemini layout with ambient blue emblem + progressive streaming)
  return (
    <div className="flex items-start gap-3.5 py-1">
      {/* Subtle Gemini-inspired ambient blue emblem */}
      <div
        aria-hidden="true"
        className={`mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#EFF5FE] text-[#1A73E8] dark:bg-[#18263C] dark:text-[#8AB4F8] ${
          isGenerating ? 'animate-pulse' : ''
        }`}
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
          <path d="M12 2C12.6 7.1 16.9 11.4 22 12C16.9 12.6 12.6 16.9 12 22C11.4 16.9 7.1 12.6 2 12C7.1 11.4 11.4 7.1 12 2Z" />
        </svg>
      </div>

      {/* Flowing AI Answer */}
      <div className="min-w-0 flex-1">
        <div className="assistant-markdown text-[15.5px] leading-[1.75] text-[#1F1F1F] dark:text-[#E3E3E3]">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              h1: ({ children }) => (
                <h3 className="font-display mt-4 mb-2 text-lg font-semibold text-[#1F1F1F] first:mt-0 dark:text-[#E8EAED]">
                  {children}
                </h3>
              ),
              h2: ({ children }) => (
                <h4 className="font-display mt-4 mb-2 text-base font-semibold text-[#1F1F1F] first:mt-0 dark:text-[#E8EAED]">
                  {children}
                </h4>
              ),
              h3: ({ children }) => (
                <h5 className="font-display mt-3.5 mb-1.5 text-[15px] font-semibold text-[#1F1F1F] first:mt-0 dark:text-[#E8EAED]">
                  {children}
                </h5>
              ),
              p: ({ children }) => (
                <p className="my-2.5 first:mt-0 last:mb-0 text-[#1F1F1F] dark:text-[#E3E3E3]">
                  {children}
                </p>
              ),
              ul: ({ children }) => (
                <ul className="my-2.5 list-disc space-y-1.5 pl-5 text-[#1F1F1F] dark:text-[#E3E3E3]">
                  {children}
                </ul>
              ),
              ol: ({ children }) => (
                <ol className="my-2.5 list-decimal space-y-1.5 pl-5 text-[#1F1F1F] dark:text-[#E3E3E3]">
                  {children}
                </ol>
              ),
              li: ({ children }) => <li className="leading-relaxed">{children}</li>,
              strong: ({ children }) => (
                <strong className="font-semibold text-[#1F1F1F] dark:text-[#F8FAFC]">
                  {children}
                </strong>
              ),
              code: ({ children, className }) => {
                const isBlock = Boolean(className);
                if (isBlock) {
                  return (
                    <code className="block overflow-x-auto rounded-xl border border-[#E1E7F0] bg-[#F8FAFD] p-3.5 font-mono text-xs leading-relaxed text-[#1F1F1F] dark:border-[#2B2E33] dark:bg-[#1E1F20] dark:text-[#E3E3E3]">
                      {children}
                    </code>
                  );
                }
                return (
                  <code className="rounded bg-[#EFF4FB] px-1.5 py-0.5 font-mono text-[13px] text-[#0B57D0] dark:bg-[#23262B] dark:text-[#A8C7FA]">
                    {children}
                  </code>
                );
              },
              table: ({ children }) => (
                <div className="my-3 overflow-x-auto rounded-xl border border-[#DCE3EE] dark:border-[#2F333B]">
                  <table className="w-full border-collapse text-left text-xs">
                    {children}
                  </table>
                </div>
              ),
              thead: ({ children }) => (
                <thead className="bg-[#F0F4F9] text-[#1F1F1F] dark:bg-[#26282D] dark:text-[#E8EAED]">
                  {children}
                </thead>
              ),
              th: ({ children }) => (
                <th className="border-b border-[#DCE3EE] px-3 py-2 font-semibold dark:border-[#2F333B]">
                  {children}
                </th>
              ),
              td: ({ children }) => (
                <td className="border-b border-[#E8EEF6] px-3 py-2 text-[#3C4043] dark:border-[#2A2D33] dark:text-[#D1D5DB]">
                  {children}
                </td>
              ),
              blockquote: ({ children }) => (
                <blockquote className="my-3 rounded-xl bg-[#F0F4F9] px-4 py-2.5 text-sm text-[#1F1F1F] dark:bg-[#1E1F20] dark:text-[#D3E3FD]">
                  {children}
                </blockquote>
              ),
            }}
          >
            {displayedText}
          </ReactMarkdown>

          {isGenerating && (
            <span
              aria-hidden="true"
              className="ml-1 inline-block h-4 w-0.5 translate-y-0.5 animate-pulse rounded-full bg-[#1A73E8] dark:bg-[#8AB4F8]"
            />
          )}
        </div>

        {/* Small minimal Gemini-style icon controls (Copy, Girl Voice Read Aloud, Telegram) */}
        {!isGenerating && (
          <div className="mt-2.5 flex items-center gap-1">
            {/* Small Copy Icon */}
            <button
              type="button"
              onClick={handleCopy}
              aria-label={copied ? 'Copied text' : 'Copy text'}
              title={copied ? 'Copied' : 'Copy text'}
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#5F6368] transition-colors hover:bg-[#F0F4F9] hover:text-[#1F1F1F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8] dark:text-[#9AA0A6] dark:hover:bg-[#25272C] dark:hover:text-[#E8EAED]"
            >
              {copied ? (
                <Check className="h-4 w-4 text-[#137333] dark:text-[#81C995]" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </button>

            {/* Small Read Aloud (Girl Voice) Icon */}
            <button
              type="button"
              onClick={handleToggleVoice}
              aria-label={
                voiceState === 'playing'
                  ? 'Stop voice playback'
                  : voiceState === 'loading'
                    ? 'Preparing voice'
                    : 'Read aloud'
              }
              title={
                voiceState === 'playing'
                  ? 'Stop speaking'
                  : voiceState === 'loading'
                    ? 'Preparing voice...'
                    : 'Read aloud (Voice)'
              }
              className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8] ${
                voiceState === 'playing'
                  ? 'bg-[#E8F0FE] text-[#1A73E8] dark:bg-[#1C2D47] dark:text-[#8AB4F8]'
                  : 'text-[#5F6368] hover:bg-[#F0F4F9] hover:text-[#1F1F1F] dark:text-[#9AA0A6] dark:hover:bg-[#25272C] dark:hover:text-[#E8EAED]'
              }`}
            >
              {voiceState === 'loading' ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#1A73E8] dark:text-[#8AB4F8]" />
              ) : voiceState === 'playing' ? (
                <Square className="h-3.5 w-3.5 fill-current" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>

            {/* Small Send to Telegram Icon */}
            {onSendToTelegram && (
              <button
                type="button"
                onClick={() => onSendToTelegram(turn.content)}
                aria-label="Send to Telegram"
                title="Send to Telegram"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#5F6368] transition-colors hover:bg-[#F0F4F9] hover:text-[#1F1F1F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8] dark:text-[#9AA0A6] dark:hover:bg-[#25272C] dark:hover:text-[#E8EAED]"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            )}

            <span className="ml-2 font-mono text-[11px] text-[#80868B] tabular-nums dark:text-[#70757A]">
              {formatTimestamp(turn.timestamp)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
