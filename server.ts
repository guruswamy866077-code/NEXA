import 'dotenv/config';
import { GoogleGenAI, Type } from '@google/genai';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.5-flash-lite';
const TTS_MODEL = 'gemini-3.8-flash-lite-tts';

// Dedicated module-scope v1beta client required for speechMetadata & speechConfig
let cachedTtsAi: GoogleGenAI | null = null;
function getTtsClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  if (!cachedTtsAi) {
    cachedTtsAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedTtsAi;
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function generateWithFallback(
  ai: GoogleGenAI,
  params: Omit<Parameters<GoogleGenAI['models']['generateContent']>[0], 'model'>
) {
  const models = [PRIMARY_MODEL, FALLBACK_MODEL];
  let lastError: unknown;

  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await ai.models.generateContent({
          ...params,
          model,
        });
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        const isTransient =
          msg.includes('503') ||
          msg.includes('UNAVAILABLE') ||
          msg.includes('high demand') ||
          msg.includes('overloaded');
        if (!isTransient) {
          throw err;
        }
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 700));
        }
      }
    }
  }

  throw lastError;
}

function getApiErrorStatus(err: unknown): { status: number; message: string } {
  let rawMessage = err instanceof Error ? err.message : 'Unexpected server error.';

  // Unwrap JSON-formatted SDK error strings
  try {
    const parsed = JSON.parse(rawMessage) as { error?: { message?: string; code?: number } };
    if (parsed?.error?.message) {
      rawMessage = parsed.error.message;
    }
  } catch {
    // Keep original string
  }

  if (rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'Please check your Gemini API key in Settings > Secrets.',
    };
  }
  if (rawMessage.includes('RESOURCE_EXHAUSTED') || rawMessage.includes('429')) {
    return {
      status: 429,
      message: 'Rate limit reached. Please wait a moment and try again.',
    };
  }
  if (rawMessage.includes('503') || rawMessage.includes('high demand') || rawMessage.includes('UNAVAILABLE')) {
    return {
      status: 503,
      message: 'The AI service is momentarily busy. Please try again in a few seconds.',
    };
  }
  return { status: 500, message: rawMessage };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '30mb' }));

  // 1. General Personal AI Assistant Chat
  app.post('/api/assistant/chat', async (req, res) => {
    try {
      const { message, history = [], mode = 'assistant', documentContext = null } = req.body ?? {};
      if (typeof message !== 'string' || !message.trim()) {
        return res.status(400).json({ error: 'Message text is required.' });
      }

      const ai = getAiClient();

      const modeGuidance: Record<string, string> = {
        assistant:
          'You are an executive-grade Personal AI Assistant inside Document-to-Execution. Give remarkably clear, structured, actionable answers using crisp Markdown (clear headings, bulleted takeaways, bold priority items, and tables when comparing options). Avoid filler or fluff.',
        gmail:
          'You are an executive Gmail & Inbox Assistant. Summarize emails sharply, highlight deadlines, flag priority senders, and write polished, human-sounding replies ready to copy into Gmail.',
        telegram:
          'You are a concise Telegram Briefing Assistant. Format outputs so they read cleanly on mobile with clear section headers, short scannable lines, and immediate next actions.',
        calendar:
          'You are an executive Scheduling & Calendar Assistant. Structure time blocks, agendas, meeting prep checklists, and clear date/time recommendations.',
        sheets:
          'You are a Task & Operations Assistant syncing action items to Google Sheets. Present structured Markdown tables with Task, Owner/Category, Due Date, and Priority columns when helpful.',
        pdf:
          'You are a Document Intelligence Assistant helping the user extract insights, tasks, dates, and follow-up actions from documents.',
      };

      const contextBlock = documentContext
        ? `\n\nActive document context:\n- File: ${documentContext.fileName}\n- Type: ${documentContext.document_type}\n- Summary: ${documentContext.summary}`
        : '';

      const systemInstruction = `${modeGuidance[mode] ?? modeGuidance.assistant}
Today's date is ${new Date().toISOString().slice(0, 10)}.
Always produce well-structured, high-value output that the user can immediately act on.${contextBlock}`;

      const safeHistory = Array.isArray(history)
        ? history
            .slice(-12)
            .filter(
              (turn: unknown): turn is { role: string; content: string } =>
                Boolean(turn) &&
                typeof turn === 'object' &&
                typeof (turn as { content?: unknown }).content === 'string' &&
                ((turn as { role?: unknown }).role === 'user' ||
                  (turn as { role?: unknown }).role === 'assistant')
            )
            .map((turn) => ({
              role: turn.role === 'assistant' ? 'model' : 'user',
              parts: [{ text: turn.content }],
            }))
        : [];

      const response = await generateWithFallback(ai, {
        contents: [
          ...safeHistory,
          {
            role: 'user',
            parts: [{ text: message.trim() }],
          },
        ],
        config: {
          systemInstruction,
        },
      });

      const reply = (response.text ?? '').trim();
      if (!reply) {
        return res.status(502).json({ error: 'The assistant returned an empty response.' });
      }

      return res.json({ reply });
    } catch (err) {
      const { status, message } = getApiErrorStatus(err);
      return res.status(status).json({ error: message });
    }
  });

  // 2. Direct AI PDF Analysis (Structured 4-Card Output)
  app.post('/api/assistant/analyze-pdf', async (req, res) => {
    try {
      const { base64Pdf, fileName = 'document.pdf', prompt = '' } = req.body ?? {};
      if (typeof base64Pdf !== 'string' || !base64Pdf.trim()) {
        return res.status(400).json({ error: 'PDF content is required.' });
      }

      const ai = getAiClient();

      const instruction = `Analyze the attached PDF "${fileName}" thoroughly and extract structured execution intelligence.
${prompt ? `Additional user instructions: ${prompt}` : ''}
Provide:
- document_type: concise category (e.g., Invoice, Contract, Meeting Brief, Project Proposal, Report, Policy)
- summary: a crisp, executive 3-5 sentence summary covering key facts, figures, decisions, and stakeholders
- tasks: concrete, actionable tasks extracted from the document (with realistic due_date if present, else empty string, and priority High/Medium/Low)
- reminder: the single most important upcoming deadline or event date/time found in the document (leave title and date_time empty if none detected)
- followup_email: a polished, ready-to-send follow-up email draft with a clear subject and professional body.`;

      const response = await generateWithFallback(ai, {
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: 'application/pdf',
                data: base64Pdf,
              },
            },
            { text: instruction },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              document_type: { type: Type.STRING },
              summary: { type: Type.STRING },
              tasks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    due_date: { type: Type.STRING },
                    priority: { type: Type.STRING },
                  },
                  required: ['title', 'priority'],
                },
              },
              reminder: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  date_time: { type: Type.STRING },
                },
              },
              followup_email: {
                type: Type.OBJECT,
                properties: {
                  subject: { type: Type.STRING },
                  body: { type: Type.STRING },
                },
                required: ['subject', 'body'],
              },
            },
            required: ['document_type', 'summary', 'tasks', 'reminder', 'followup_email'],
          },
        },
      });

      const text = (response.text ?? '').trim();
      const parsed = JSON.parse(text);
      return res.json(parsed);
    } catch (err) {
      const { status, message } = getApiErrorStatus(err);
      return res.status(status).json({ error: message });
    }
  });

  // 3. Gmail Reader & Inbox Triage Analysis
  app.post('/api/assistant/triage-email', async (req, res) => {
    try {
      const { rawEmail, sender = '', subject = '', goal = '' } = req.body ?? {};
      if (typeof rawEmail !== 'string' || !rawEmail.trim()) {
        return res.status(400).json({ error: 'Email content is required for triage.' });
      }

      const ai = getAiClient();

      const prompt = `Read and triage this email as an executive Personal AI Assistant.
${sender ? `From: ${sender}` : ''}
${subject ? `Subject: ${subject}` : ''}
${goal ? `Desired reply tone / goal: ${goal}` : ''}

Email content:
${rawEmail.trim()}

Extract a sharp summary, urgency priority (High, Medium, or Low), category, key points, actionable tasks, a ready-to-send reply email, and a short Telegram alert summary.`;

      const response = await generateWithFallback(ai, {
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              priority: { type: Type.STRING },
              category: { type: Type.STRING },
              tldr: { type: Type.STRING },
              key_points: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              tasks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    due_date: { type: Type.STRING },
                    priority: { type: Type.STRING },
                  },
                  required: ['title', 'priority'],
                },
              },
              suggested_reply: {
                type: Type.OBJECT,
                properties: {
                  subject: { type: Type.STRING },
                  body: { type: Type.STRING },
                },
                required: ['subject', 'body'],
              },
              telegram_alert: { type: Type.STRING },
            },
            required: [
              'priority',
              'category',
              'tldr',
              'key_points',
              'tasks',
              'suggested_reply',
              'telegram_alert',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '').trim());
      return res.json(parsed);
    } catch (err) {
      const { status, message } = getApiErrorStatus(err);
      return res.status(status).json({ error: message });
    }
  });

  // 4. Telegram Briefing Formatter
  app.post('/api/assistant/format-telegram', async (req, res) => {
    try {
      const { topic = '', notes = '' } = req.body ?? {};
      if (!topic.trim() && !notes.trim()) {
        return res.status(400).json({ error: 'Provide a topic or notes to draft a Telegram update.' });
      }

      const ai = getAiClient();
      const response = await generateWithFallback(ai, {
        contents: `Draft a crisp, scannable Telegram message ready to send immediately.
Keep it under 120 words, structured cleanly with short bullet points and clear next action. Do not wrap in quotes.
Topic: ${topic}
Details: ${notes}`,
      });

      return res.json({ message: (response.text ?? '').trim() });
    } catch (err) {
      const { status, message } = getApiErrorStatus(err);
      return res.status(status).json({ error: message });
    }
  });

  // 5. Natural-Language Calendar Reminder Parser
  app.post('/api/assistant/parse-reminder', async (req, res) => {
    try {
      const { text = '' } = req.body ?? {};
      if (typeof text !== 'string' || !text.trim()) {
        return res.status(400).json({ error: 'Please describe the reminder to schedule.' });
      }

      const ai = getAiClient();
      const response = await generateWithFallback(ai, {
        contents: `Today is ${new Date().toISOString()}. Parse this natural-language reminder into a clean calendar event JSON:
"${text.trim()}"
Return ISO 8601 date_time (e.g., 2026-12-15T14:00:00) if a date/time is mentioned or implied, otherwise an empty string.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              date_time: { type: Type.STRING },
              notes: { type: Type.STRING },
            },
            required: ['title', 'date_time', 'notes'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '').trim());
      return res.json(parsed);
    } catch (err) {
      const { status, message } = getApiErrorStatus(err);
      return res.status(status).json({ error: message });
    }
  });

  // 6. Natural Female Voice Read-Aloud (Gemini TTS)
  app.post('/api/assistant/tts', async (req, res) => {
    try {
      const { text = '' } = req.body ?? {};
      if (typeof text !== 'string' || !text.trim()) {
        return res.status(400).json({ error: 'Text is required for voice playback.' });
      }

      const spokenText = text
        .replace(/```[\s\S]*?```/g, ' Code snippet omitted. ')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .replace(/^#{1,6}\s+/gm, '')
        .replace(/[*_~>]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 2400);

      if (!spokenText) {
        return res.status(400).json({ error: 'No speakable text found.' });
      }

      const ttsAi = getTtsClient();
      const response = await ttsAi.models.generateContent({
        model: TTS_MODEL,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: spokenText,
                speechMetadata: {
                  style: 'Warm, clear, friendly young female personal assistant',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });

      const base64Audio =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

      if (!base64Audio) {
        return res.status(502).json({ error: 'Voice audio could not be generated.' });
      }

      return res.json({
        audioBase64: base64Audio,
        mimeType: 'audio/wav',
      });
    } catch (err) {
      const { status, message } = getApiErrorStatus(err);
      return res.status(status).json({ error: message });
    }
  });

  // Static / Vite middleware setup
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
