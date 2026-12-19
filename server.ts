import 'dotenv/config';
import { createServer } from 'http';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { GoogleGenAI, Modality } from '@google/genai';
import type { LiveServerMessage } from '@google/genai';
import { WebSocketServer } from 'ws';
import type { WebSocket } from 'ws';
import { initializeApp as initializeAdminApp, getApps as getAdminApps } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import path from 'path';
import { fileURLToPath } from 'url';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import { getJiraStatus, syncTaskToJira } from './server/integrations/jiraAdapter.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const ADMIN_BOOTSTRAP_EMAIL = (
  process.env.ADMIN_BOOTSTRAP_EMAIL || 'lkgaming12112008@gmail.com'
)
  .trim()
  .toLowerCase();

const adminApp =
  getAdminApps().length > 0
    ? getAdminApps()[0]
    : initializeAdminApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAdminAuth(adminApp);

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

// Dedicated v1beta clients for TTS (gemini-3.8-flash-lite-tts) and Live API (gemini-4-live-translate)
const audioAi = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

const liveAi = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

interface VerifiedCaller {
  uid: string;
  email: string;
  emailVerified: boolean;
  name?: string;
}

async function verifyBearerToken(req: Request): Promise<VerifiedCaller | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    return {
      uid: decoded.uid,
      email: (decoded.email || '').trim().toLowerCase(),
      emailVerified: Boolean(decoded.email_verified),
      name: typeof decoded.name === 'string' ? decoded.name : undefined,
    };
  } catch {
    return null;
  }
}

// Lightweight per-IP sliding window rate limiter
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'unknown'}:${req.path}`;
    const now = Date.now();
    const existing = rateBuckets.get(key);
    if (!existing || existing.resetAt <= now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (existing.count >= maxRequests) {
      return res.status(429).json({
        ok: false,
        error: 'Rate limit exceeded. Please wait a moment before sending another request.',
      });
    }
    existing.count += 1;
    return next();
  };
}

const embeddingCache = new Map<string, number[]>();

function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

function maskEmail(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return '***';
  const local = parts[0];
  const visible = local.slice(0, Math.min(3, local.length));
  return `${visible}***@${parts[1]}`;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '10mb' }));

  // Health probe
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'dhronisync4',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      timestamp: new Date().toISOString(),
    });
  });

  // Server-verified initial administrator bootstrap check
  app.get('/api/admin/bootstrap-status', rateLimit(30, 60_000), async (req, res) => {
    const caller = await verifyBearerToken(req);
    if (!caller) {
      return res.status(401).json({
        ok: false,
        eligible: false,
        error: 'Valid Firebase ID token required.',
      });
    }
    const matchesEmail = caller.email === ADMIN_BOOTSTRAP_EMAIL;
    const eligible = matchesEmail && caller.emailVerified;
    return res.json({
      ok: true,
      eligible,
      emailVerified: caller.emailVerified,
      bootstrapEmailMasked: maskEmail(ADMIN_BOOTSTRAP_EMAIL),
      reason: eligible
        ? 'Verified administrator bootstrap account.'
        : !matchesEmail
        ? 'Account does not match configured initial administrator.'
        : 'Email address must be verified before administrator bootstrap.',
    });
  });

  // Shared builder for Peak Dhronisync4 Tutor requests (gemini-4-hydrogen default, gemini-helium for Google Search grounding)
  function buildTutorRequestConfig(reqBody: unknown) {
    const body = (reqBody || {}) as {
      prompt?: unknown;
      depth?: unknown;
      useGoogleSearch?: unknown;
      history?: Array<{ role?: string; text?: string }>;
      attachment?: { data?: unknown; mimeType?: unknown };
      context?: {
        subject?: string;
        module?: string;
        topic?: string;
        subtopic?: string;
        mode?: string;
      };
    };

    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const depth =
      body.depth === 'fast' || body.depth === 'peak' || body.depth === 'balanced'
        ? body.depth
        : 'balanced';
    const useGoogleSearch = Boolean(body.useGoogleSearch);

    const ctx = body.context || {};
    const contextLines = [
      ctx.subject ? `Subject: ${String(ctx.subject).slice(0, 180)}` : null,
      ctx.module ? `Module: ${String(ctx.module).slice(0, 180)}` : null,
      ctx.topic ? `Topic: ${String(ctx.topic).slice(0, 180)}` : null,
      ctx.subtopic ? `Subtopic: ${String(ctx.subtopic).slice(0, 180)}` : null,
      ctx.mode ? `Study Mode: ${String(ctx.mode).slice(0, 40)}` : null,
    ].filter(Boolean);

    const userQuestionBlock = contextLines.length
      ? `${contextLines.join('\n')}\n\nStudent Question:\n${prompt}`
      : prompt;

    const validMime =
      typeof body.attachment?.mimeType === 'string' &&
      /^(image\/(png|jpeg|jpg|webp|gif)|application\/pdf)$/i.test(body.attachment.mimeType)
        ? body.attachment.mimeType
        : '';
    const validData =
      typeof body.attachment?.data === 'string' && body.attachment.data.length > 0
        ? body.attachment.data
        : '';

    const currentParts: Array<
      { type: 'text'; text: string } | { type: 'image' | 'document'; mime_type: string; data: string }
    > = [];
    if (validData && validMime) {
      currentParts.push({
        type: validMime === 'application/pdf' ? 'document' : 'image',
        mime_type: validMime,
        data: validData,
      });
    }
    currentParts.push({ type: 'text', text: userQuestionBlock });

    const historyItems = Array.isArray(body.history) ? body.history.slice(-8) : [];
    const inputTurns: Array<
      | { type: 'user_input'; content: Array<{ type: 'text'; text: string } | { type: 'image' | 'document'; mime_type: string; data: string }> }
      | { type: 'model_output'; content: Array<{ type: 'text'; text: string }> }
    > = [];

    for (const turn of historyItems) {
      const turnText = typeof turn?.text === 'string' ? turn.text.trim().slice(0, 2500) : '';
      if (!turnText) continue;
      if (turn.role === 'model') {
        inputTurns.push({
          type: 'model_output',
          content: [{ type: 'text', text: turnText }],
        });
      } else {
        inputTurns.push({
          type: 'user_input',
          content: [{ type: 'text', text: turnText }],
        });
      }
    }

    const input =
      inputTurns.length > 0
        ? [...inputTurns, { type: 'user_input' as const, content: currentParts }]
        : validData && validMime
        ? currentParts
        : userQuestionBlock;

    const modelName = useGoogleSearch ? 'gemini-helium' : 'gemini-4-hydrogen';
    const thinkingLevel =
      depth === 'fast' ? 'low' : depth === 'peak' ? 'high' : 'medium';

    const systemInstruction = [
      'You are the Dhronisync4 Peak Engineering & Science Study Assistant for Adichunchanagiri Institute of Technology (AIT), Chikkamagaluru (VTU 2025-2026 CBCS scheme: Mathematics, Physics, Chemistry, C/Python Programming, Basic Electrical/Electronics, CAED, plus advanced AI/ML, Data Structures, Algorithms, and competitive engineering).',
      'KNOWLEDGE LEVEL: Deliver peak, crystal-clear, technically rigorous explanations with zero fluff—cover governing physical/mathematical intuition, definitions, complete step-by-step derivations, SI units, numerical worked steps, edge cases, and 6-8 mark VTU exam scoring pointers.',
      'MANDATORY FORMULA FORMATTING (NUMERATOR / DENOMINATOR STYLE):',
      '- ALWAYS write every division, ratio, derivative, partial derivative, probability, and rational expression in stacked LaTeX fraction notation using \\frac{numerator}{denominator} inside $$...$$ (for standalone equations) or $...$ (inline).',
      '- Example: write $$\\rho = \\frac{(1 + y_1^2)^{3/2}}{y_2}$$ and $\\frac{dy}{dx}$ and $$E_n = \\frac{n^2 h^2}{8 m L^2}$$ — NEVER write flat slash division like y1 = dy/dx or (a+b)/(c+d) inside equations.',
      '- Wrap all equations cleanly in $$ ... $$ or $ ... $ so they render with clear horizontal fraction bars (numerator cleanly over denominator).',
      '- Use structured headings (### / ####), bold key terms, bullet points, and syntax-fenced code blocks when code is requested.',
      '- Provide the COMPLETE, unbroken answer, full derivation, worked calculations, and final boxed formula in one single thorough response—never cut off mid-step or tell the student to ask for a continuation.',
    ].join('\n');

    return {
      prompt,
      modelName,
      thinkingLevel,
      useGoogleSearch,
      input,
      systemInstruction,
    };
  }

  // Gemini Study Assistant Interactions API (gemini-4-hydrogen peak reasoning, or gemini-helium + google_search)
  app.post('/api/gemini/ask', rateLimit(30, 60_000), async (req, res) => {
    const cfg = buildTutorRequestConfig(req.body);
    if (!cfg.prompt || cfg.prompt.length > 4000) {
      return res.status(400).json({
        ok: false,
        error: 'Please enter a study question between 1 and 4000 characters.',
      });
    }

    if (!ai || !process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        ok: false,
        code: 'GEMINI_NOT_CONFIGURED',
        error: 'Gemini API key is not configured on the server (GEMINI_API_KEY missing).',
      });
    }

    const runAskWithRetry = async (targetModel: string) => {
      return ai.interactions.create({
        model: targetModel,
        input: cfg.input,
        system_instruction: cfg.systemInstruction,
        ...(targetModel === 'gemini-3.5-flash-lite'
          ? {}
          : {
              generation_config: {
                thinking_level: cfg.thinkingLevel,
              },
            }),
        ...(cfg.useGoogleSearch && targetModel !== 'gemini-3.5-flash-lite'
          ? { tools: [{ type: 'google_search' }] }
          : {}),
        store: false,
      });
    };

    try {
      const candidateModels =
        cfg.modelName === 'gemini-helium'
          ? ['gemini-helium', 'gemini-3.5-flash-lite']
          : ['gemini-4-hydrogen', 'gemini-helium', 'gemini-3.5-flash-lite'];

      let usedModel = candidateModels[0];
      let interaction: Awaited<ReturnType<typeof runAskWithRetry>> | null = null;
      let lastErr: unknown = null;

      for (const candidate of candidateModels) {
        usedModel = candidate;
        try {
          interaction = await runAskWithRetry(candidate);
          break;
        } catch (err: unknown) {
          lastErr = err;
          const msg = (err instanceof Error ? err.message : '').toLowerCase();
          const isTransientOrQuota =
            msg.includes('503') ||
            msg.includes('429') ||
            msg.includes('high demand') ||
            msg.includes('rate limit') ||
            msg.includes('quota');
          if (!isTransientOrQuota) {
            throw err;
          }
          if (msg.includes('503') || msg.includes('high demand')) {
            await new Promise((r) => setTimeout(r, 350));
          }
        }
      }

      if (!interaction) {
        throw lastErr instanceof Error ? lastErr : new Error('All Gemini models unavailable.');
      }

      const text = (interaction.output_text || '').trim();
      const sourcesMap = new Map<string, { url: string; title?: string }>();
      for (const step of interaction.steps ?? []) {
        if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'text') {
              for (const ann of block.annotations ?? []) {
                if (ann.type === 'url_citation' && ann.url && !sourcesMap.has(ann.url)) {
                  sourcesMap.set(ann.url, { url: ann.url, title: ann.title });
                }
              }
            }
          }
        }
      }

      if (!text) {
        return res.status(502).json({
          ok: false,
          code: 'EMPTY_GEMINI_OUTPUT',
          error: 'Gemini returned an empty response. Please try rephrasing your question.',
        });
      }

      return res.json({
        ok: true,
        provider: 'gemini',
        model: usedModel,
        thinkingLevel: cfg.thinkingLevel,
        text,
        sources: Array.from(sourcesMap.values()),
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Upstream Gemini request failed.';
      console.error('[Gemini /api/gemini/ask error]:', message);
      return res.status(502).json({
        ok: false,
        code: 'GEMINI_UPSTREAM_ERROR',
        error: message,
      });
    }
  });

  // Fast Streaming Gemini Study Assistant (SSE stream using gemini-4-hydrogen or gemini-helium + google_search)
  app.post('/api/gemini/ask-stream', rateLimit(30, 60_000), async (req, res) => {
    const cfg = buildTutorRequestConfig(req.body);
    if (!cfg.prompt || cfg.prompt.length > 4000) {
      return res.status(400).json({
        ok: false,
        error: 'Please enter a study question between 1 and 4000 characters.',
      });
    }

    if (!ai || !process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        ok: false,
        code: 'GEMINI_NOT_CONFIGURED',
        error: 'Gemini API key is not configured on the server (GEMINI_API_KEY missing).',
      });
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    const openStreamWithRetry = async (targetModel: string) => {
      return ai.interactions.create({
        model: targetModel,
        input: cfg.input,
        system_instruction: cfg.systemInstruction,
        generation_config: {
          thinking_level: cfg.thinkingLevel,
        },
        ...(cfg.useGoogleSearch ? { tools: [{ type: 'google_search' }] } : {}),
        stream: true,
        store: false,
      });
    };

    try {
      let activeModel = cfg.modelName;
      let stream;
      try {
        stream = await openStreamWithRetry(activeModel);
      } catch (firstErr: unknown) {
        const msg = firstErr instanceof Error ? firstErr.message : '';
        if (msg.includes('503') || msg.toLowerCase().includes('high demand')) {
          await new Promise((r) => setTimeout(r, 450));
          try {
            stream = await openStreamWithRetry(activeModel);
          } catch (secondErr: unknown) {
            const msg2 = secondErr instanceof Error ? secondErr.message : '';
            if (
              activeModel !== 'gemini-helium' &&
              (msg2.includes('503') || msg2.toLowerCase().includes('high demand'))
            ) {
              activeModel = 'gemini-helium';
              stream = await openStreamWithRetry(activeModel);
            } else {
              throw secondErr;
            }
          }
        } else {
          throw firstErr;
        }
      }

      sendEvent({
        type: 'meta',
        model: activeModel,
        thinkingLevel: cfg.thinkingLevel,
        grounded: cfg.useGoogleSearch,
      });

      const sourcesMap = new Map<string, { url: string; title?: string }>();
      let accumulatedText = '';

      for await (const event of stream) {
        if (res.writableEnded) break;
        if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
          accumulatedText += event.delta.text;
          sendEvent({ type: 'delta', text: event.delta.text });
        } else if (event.event_type === 'interaction.completed') {
          let completedFallbackText = '';
          for (const step of event.interaction?.steps ?? []) {
            if (step.type === 'model_output') {
              for (const block of step.content ?? []) {
                if (block.type === 'text') {
                  if (block.text) completedFallbackText += block.text;
                  for (const ann of block.annotations ?? []) {
                    if (ann.type === 'url_citation' && ann.url && !sourcesMap.has(ann.url)) {
                      sourcesMap.set(ann.url, { url: ann.url, title: ann.title });
                    }
                  }
                }
              }
            }
          }
          if (!accumulatedText && completedFallbackText) {
            accumulatedText = completedFallbackText;
            sendEvent({ type: 'delta', text: accumulatedText });
          }
        }
      }

      if (!accumulatedText.trim()) {
        sendEvent({
          type: 'error',
          error: 'Gemini returned an empty stream response.',
        });
      } else {
        sendEvent({
          type: 'done',
          model: activeModel,
          thinkingLevel: cfg.thinkingLevel,
          sources: Array.from(sourcesMap.values()),
        });
      }
      res.end();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Streaming request failed.';
      console.error('[Gemini /api/gemini/ask-stream error]:', message);
      sendEvent({ type: 'error', error: message });
      if (!res.writableEnded) res.end();
    }
  });

  // Smooth Indian English TTS endpoint using gemini-3.8-flash-lite-tts on v1beta
  app.post('/api/tts/narrate', rateLimit(35, 60_000), async (req, res) => {
    const body = req.body as { text?: unknown; voice?: unknown };
    const text = typeof body?.text === 'string' ? body.text.trim() : '';
    if (!text || text.length > 2500) {
      return res.status(400).json({
        ok: false,
        error: 'Narration text must be between 1 and 2500 characters.',
      });
    }

    if (!audioAi || !process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        ok: false,
        code: 'GEMINI_TTS_UNAVAILABLE',
        error: 'Gemini TTS is unavailable because GEMINI_API_KEY is not configured.',
      });
    }

    const allowedVoices = new Set(['Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir']);
    const voiceName =
      typeof body?.voice === 'string' && allowedVoices.has(body.voice) ? body.voice : 'Kore';

    try {
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text,
            annotations: [
              {
                type: 'speech_metadata',
                style:
                  'Warm, smooth, friendly Indian English campus mentor from Karnataka. Natural Indian English rhythm and pronunciation, clear and encouraging, never British or UK pronunciation.',
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'en-IN',
              voice: voiceName,
            },
          ],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        return res.status(502).json({
          ok: false,
          code: 'EMPTY_TTS_AUDIO',
          error: 'No audio output returned from Gemini TTS.',
        });
      }

      return res.json({
        ok: true,
        provider: 'gemini',
        model: 'gemini-3.8-flash-lite-tts',
        mimeType: audio.mime_type || 'audio/wav',
        audioBase64: audio.data,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'TTS generation failed.';
      console.error('[Gemini /api/tts/narrate error]:', message);
      return res.status(502).json({
        ok: false,
        code: 'GEMINI_TTS_ERROR',
        error: message,
      });
    }
  });

  // Custom Indian-English Feature Video Script Generator (gemini-helium)
  app.post('/api/gemini/walkthrough-script', rateLimit(15, 60_000), async (req, res) => {
    const body = req.body as { focus?: unknown };
    const focus = typeof body?.focus === 'string' ? body.focus.trim().slice(0, 400) : '';

    if (!focus) {
      return res.status(400).json({ ok: false, error: 'Please enter a topic or feature focus.' });
    }

    if (!ai || !process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        ok: false,
        code: 'GEMINI_NOT_CONFIGURED',
        error: 'Gemini API key is not configured on the server.',
      });
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: `Create a 4-scene interactive walkthrough video script for Dhronisync4 (AIT Chikkamagaluru engineering academic platform) focusing on: "${focus}". Write the narration in natural, warm, friendly Indian English (used by engineering students and lecturers in Karnataka—clear, conversational, never UK/British phrasing).`,
        system_instruction:
          'Return concise JSON scenes describing real Dhronisync4 capabilities (Classrooms, Assignments, VTU Green Syllabus Tracker, Spaced Revision Planner, Timetable & Uploads, AI Study Tutor, Live Translator, Cloud Save & Notifications).',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              scenes: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    badge: { type: 'string' },
                    narration: { type: 'string' },
                    highlights: {
                      type: 'array',
                      items: { type: 'string' },
                    },
                  },
                  required: ['title', 'badge', 'narration', 'highlights'],
                },
              },
            },
            required: ['scenes'],
          },
        },
        store: false,
      });

      const raw = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(raw) as {
        scenes?: Array<{ title: string; badge: string; narration: string; highlights: string[] }>;
      };
      if (!Array.isArray(parsed.scenes) || parsed.scenes.length === 0) {
        return res.status(502).json({ ok: false, error: 'No walkthrough scenes returned.' });
      }
      return res.json({
        ok: true,
        provider: 'gemini',
        model: 'gemini-helium',
        scenes: parsed.scenes.slice(0, 6),
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Walkthrough script generation failed.';
      return res.status(502).json({ ok: false, error: message });
    }
  });

  // Multimodal semantic syllabus & classroom search powered by gemini-embedding-2
  app.post('/api/gemini/search', rateLimit(25, 60_000), async (req, res) => {
    const body = req.body as {
      query?: unknown;
      media?: { data?: unknown; mimeType?: unknown };
      candidates?: Array<{ id: string; text: string }>;
    };

    const queryText = typeof body?.query === 'string' ? body.query.trim() : '';
    const mediaMime =
      typeof body?.media?.mimeType === 'string' &&
      /^(image\/(png|jpeg|jpg|webp|gif)|audio\/(mpeg|mp3|wav|webm|ogg|mp4))$/i.test(
        body.media.mimeType
      )
        ? body.media.mimeType
        : '';
    const mediaData =
      typeof body?.media?.data === 'string' && body.media.data.length > 0 ? body.media.data : '';
    const hasMedia = Boolean(mediaMime && mediaData);
    const candidates = Array.isArray(body?.candidates) ? body.candidates.slice(0, 40) : [];

    if ((!queryText && !hasMedia) || candidates.length === 0) {
      return res.status(400).json({
        ok: false,
        error: 'A search query (or image/audio) and candidate items are required.',
      });
    }

    if (!ai || !process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        ok: false,
        code: 'GEMINI_NOT_CONFIGURED',
        error: 'Gemini embeddings unavailable because GEMINI_API_KEY is not configured.',
      });
    }

    try {
      const embedSingle = async (
        contentItem: string | { inlineData: { data: string; mimeType: string } }
      ): Promise<number[]> => {
        if (typeof contentItem === 'string') {
          const cached = embeddingCache.get(contentItem);
          if (cached) return cached;
        }
        const resp = await ai.models.embedContent({
          model: 'gemini-embedding-2',
          contents: contentItem,
        });
        const vec = resp.embeddings?.[0]?.values || [];
        if (typeof contentItem === 'string' && vec.length > 0) {
          if (embeddingCache.size > 400) embeddingCache.clear();
          embeddingCache.set(contentItem, vec);
        }
        return vec;
      };

      const queryVectors: number[][] = [];
      if (queryText) {
        queryVectors.push(await embedSingle(queryText.slice(0, 1000)));
      }
      if (hasMedia) {
        queryVectors.push(
          await embedSingle({
            inlineData: {
              data: mediaData,
              mimeType: mediaMime,
            },
          })
        );
      }

      let queryVec: number[] = [];
      if (queryVectors.length === 2 && queryVectors[0].length === queryVectors[1].length) {
        queryVec = queryVectors[0].map((v, idx) => (v + queryVectors[1][idx]) / 2);
      } else {
        queryVec = queryVectors[0] || queryVectors[1] || [];
      }

      if (!queryVec.length) {
        return res.status(502).json({ ok: false, error: 'Empty embedding returned.' });
      }

      const candidateVectors = await Promise.all(
        candidates.map((c) => embedSingle(String(c.text || '').slice(0, 500)))
      );

      const ranked = candidates
        .map((cand, idx) => ({
          id: cand.id,
          score: cosineSimilarity(queryVec, candidateVectors[idx] || []),
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 8);

      return res.json({
        ok: true,
        model: 'gemini-embedding-2',
        multimodal: hasMedia,
        ranked,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Embedding search failed.';
      return res.status(502).json({ ok: false, error: message });
    }
  });

  // Notification capabilities & honest email dispatch route
  app.get('/api/notifications/capabilities', (_req, res) => {
    const emailMode = (process.env.EMAIL_DELIVERY_MODE || 'disabled').trim().toLowerCase();
    const webhookConfigured = Boolean((process.env.EMAIL_WEBHOOK_URL || '').trim());
    const emailEnabled = emailMode === 'webhook' && webhookConfigured;

    return res.json({
      ok: true,
      inAppSupported: true,
      pushSupportedClient: Boolean((process.env.VITE_FIREBASE_VAPID_KEY || '').trim()),
      emailMode,
      emailDeliveryActive: emailEnabled,
      requirementsNote: emailEnabled
        ? 'External email webhook dispatch is active.'
        : 'Spark/development mode records in-app notifications and delivery logs. Background Cloud Functions email triggers and external SMTP/API relays require configuring EMAIL_DELIVERY_MODE=webhook + EMAIL_WEBHOOK_URL (or upgrading Firebase to Blaze for scheduled Cloud Functions).',
    });
  });

  app.post('/api/notifications/dispatch', rateLimit(30, 60_000), async (req, res) => {
    const caller = await verifyBearerToken(req);
    if (!caller) {
      return res.status(401).json({ ok: false, error: 'Authentication required.' });
    }

    const body = req.body as {
      type?: string;
      title?: string;
      message?: string;
      recipients?: Array<{ email?: string; name?: string; uid?: string }>;
      classroomId?: string;
      dedupeKey?: string;
    };

    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 160) : '';
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 1000) : '';
    const recipients = Array.isArray(body.recipients) ? body.recipients.slice(0, 100) : [];

    if (!title || !message) {
      return res.status(400).json({ ok: false, error: 'Notification title and message are required.' });
    }

    const emailMode = (process.env.EMAIL_DELIVERY_MODE || 'disabled').trim().toLowerCase();
    const webhookUrl = (process.env.EMAIL_WEBHOOK_URL || '').trim();

    if (emailMode !== 'webhook' || !webhookUrl) {
      return res.json({
        ok: true,
        emailStatus: 'skipped',
        deliveredCount: 0,
        attempts: 0,
        dedupeKey: body.dedupeKey || null,
        message:
          'External email delivery is skipped because no verified email relay is configured. In-app notifications remain active.',
      });
    }

    const validRecipients = recipients.filter((r) => typeof r.email === 'string' && r.email.includes('@'));
    if (validRecipients.length === 0) {
      return res.json({
        ok: true,
        emailStatus: 'skipped',
        deliveredCount: 0,
        attempts: 0,
        message: 'No opted-in email recipients supplied.',
      });
    }

    let attempts = 0;
    let lastError = '';
    while (attempts < 2) {
      attempts += 1;
      try {
        const resp = await fetch(webhookUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(process.env.EMAIL_WEBHOOK_SECRET
              ? { 'X-Webhook-Secret': process.env.EMAIL_WEBHOOK_SECRET }
              : {}),
          },
          body: JSON.stringify({
            senderUid: caller.uid,
            type: body.type || 'announcement',
            classroomId: body.classroomId || null,
            dedupeKey: body.dedupeKey || null,
            title,
            message,
            recipients: validRecipients,
          }),
        });

        if (resp.ok) {
          return res.json({
            ok: true,
            emailStatus: 'sent',
            deliveredCount: validRecipients.length,
            attempts,
            dedupeKey: body.dedupeKey || null,
            message: `Email relay accepted delivery for ${validRecipients.length} recipient(s).`,
          });
        }
        lastError = `Relay returned HTTP ${resp.status}`;
      } catch (err) {
        lastError = err instanceof Error ? err.message : 'Email relay connection error';
      }
    }

    return res.status(502).json({
      ok: false,
      emailStatus: 'failed',
      deliveredCount: 0,
      attempts,
      error: lastError || 'Email delivery failed after retries.',
    });
  });

  // Optional modular Jira connector
  app.get('/api/integrations/jira/status', async (req, res) => {
    const caller = await verifyBearerToken(req);
    if (!caller) {
      return res.status(401).json({ ok: false, error: 'Authentication required.' });
    }
    return res.json({ ok: true, ...getJiraStatus() });
  });

  app.post('/api/integrations/jira/sync', rateLimit(15, 60_000), async (req, res) => {
    const caller = await verifyBearerToken(req);
    if (!caller) {
      return res.status(401).json({ ok: false, error: 'Authentication required.' });
    }
    const { externalId, summary, description, dueDate, classroomCode } = req.body as {
      externalId?: string;
      summary?: string;
      description?: string;
      dueDate?: string;
      classroomCode?: string;
    };
    if (!externalId || !summary) {
      return res.status(400).json({ ok: false, error: 'externalId and summary are required.' });
    }
    const result = await syncTaskToJira({
      externalId,
      summary,
      description: description || summary,
      dueDate,
      classroomCode,
    });
    return res.json({ ok: result.status !== 'failed', ...result });
  });

  // Frontend serving (Vite middleware in dev, static dist in production)
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  // HTTP + WebSocket Server (Live Speech-to-Speech Translation via gemini-4-live-translate)
  const httpServer = createServer(app);
  const translateWss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    if (reqUrl.pathname === '/ws/translate') {
      translateWss.handleUpgrade(request, socket, head, (ws) => {
        translateWss.emit('connection', ws, request);
      });
    }
  });

  translateWss.on('connection', async (clientWs: WebSocket, req) => {
    if (!liveAi || !process.env.GEMINI_API_KEY) {
      clientWs.send(
        JSON.stringify({
          error: 'Live speech translation requires GEMINI_API_KEY configured on the server.',
        })
      );
      clientWs.close();
      return;
    }

    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const rawLang = (reqUrl.searchParams.get('targetLang') || 'kn').trim();
    const allowedLangs = new Set(['kn', 'hi', 'ta', 'te', 'ml', 'mr', 'bn', 'gu', 'en', 'es', 'fr', 'de', 'ja']);
    const targetLanguageCode = allowedLangs.has(rawLang) ? rawLang : 'kn';
    const voiceParam = (reqUrl.searchParams.get('voice') || '').trim();

    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    try {
      session = await liveAi.live.connect({
        model: 'gemini-4-live-translate',
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          translationConfig: {
            targetLanguageCode,
            echoTargetLanguage: false,
          },
          ...(voiceParam && ['Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir'].includes(voiceParam)
            ? {
                speechConfig: {
                  voiceConfig: { prebuiltVoiceConfig: { voiceName: voiceParam } },
                },
              }
            : {}),
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            if (clientWs.readyState !== 1) return;
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              clientWs.send(JSON.stringify({ inputTranscript: content.inputTranscription.text }));
            }
            if (content?.outputTranscription?.text) {
              clientWs.send(JSON.stringify({ outputTranscript: content.outputTranscription.text }));
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
              }
            }
            if (content?.interrupted) {
              clientWs.send(JSON.stringify({ interrupted: true }));
            }
          },
          onerror: (err) => {
            if (clientWs.readyState === 1) {
              clientWs.send(
                JSON.stringify({
                  error: err instanceof Error ? err.message : 'Live translation session error.',
                })
              );
            }
          },
          onclose: () => {
            if (clientWs.readyState === 1) {
              clientWs.close();
            }
          },
        },
      });

      if (clientWs.readyState === 1) {
        clientWs.send(JSON.stringify({ ready: true, targetLanguageCode }));
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to start live translation.';
      if (clientWs.readyState === 1) {
        clientWs.send(JSON.stringify({ error: msg }));
        clientWs.close();
      }
      return;
    }

    clientWs.on('message', (raw) => {
      if (!session) return;
      try {
        const parsed = JSON.parse(raw.toString()) as { audio?: string };
        if (parsed.audio) {
          session.sendRealtimeInput({
            audio: { data: parsed.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        }
      } catch {
        // Ignore malformed frame
      }
    });

    clientWs.on('close', () => {
      try {
        session?.close();
      } catch {
        // Already closed
      }
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Dhronisync4 server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Dhronisync4 server:', err);
  process.exit(1);
});
