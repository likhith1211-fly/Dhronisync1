import { solveEngineeringQuery } from './engineeringKnowledgeEngine';

export type TutorDepthMode = 'fast' | 'balanced' | 'peak';

export interface TutorAttachment {
  data: string;
  mimeType: string;
  name?: string;
}

export interface TutorHistoryTurn {
  role: 'user' | 'model';
  text: string;
}

export interface GeminiRequestOptions {
  prompt: string;
  depth?: TutorDepthMode;
  useGoogleSearch?: boolean;
  history?: TutorHistoryTurn[];
  attachment?: TutorAttachment;
  context?: {
    subject?: string;
    module?: string;
    topic?: string;
    subtopic?: string;
    mode?:
      | 'explain'
      | 'beginner'
      | 'formulas'
      | 'quiz'
      | 'practice'
      | 'viva'
      | 'doubt'
      | 'study_plan'
      | 'mistake'
      | 'chat';
  };
}

export interface GeminiCitationSource {
  url: string;
  title?: string;
}

export interface GeminiResponse {
  text: string;
  success: boolean;
  provider: 'gemini' | 'dhronisync4_local_engine';
  model?: string;
  thinkingLevel?: string;
  isFallback: boolean;
  fallbackReason?: string;
  sources?: GeminiCitationSource[];
}

export async function askGemini(options: GeminiRequestOptions): Promise<GeminiResponse> {
  try {
    const res = await fetch('/api/gemini/ask', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(options),
    });

    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      text?: string;
      model?: string;
      thinkingLevel?: string;
      sources?: GeminiCitationSource[];
      error?: string;
    } | null;

    if (res.ok && data?.ok && typeof data.text === 'string' && data.text.trim().length > 0) {
      return {
        text: data.text,
        success: true,
        provider: 'gemini',
        model: data.model || (options.useGoogleSearch ? 'gemini-helium' : 'gemini-4-hydrogen'),
        thinkingLevel: data.thinkingLevel,
        isFallback: false,
        sources: Array.isArray(data.sources) ? data.sources : [],
      };
    }

    const reason = data?.error || `Gemini service returned status ${res.status}.`;
    const fallbackAnswer = solveEngineeringQuery(options.prompt, options.context);

    return {
      success: true,
      text: fallbackAnswer,
      provider: 'dhronisync4_local_engine',
      isFallback: true,
      fallbackReason: reason,
    };
  } catch (err: unknown) {
    const reason =
      err instanceof Error ? err.message : 'Network connection to backend unavailable.';
    const fallbackAnswer = solveEngineeringQuery(options.prompt, options.context);
    return {
      success: true,
      text: fallbackAnswer,
      provider: 'dhronisync4_local_engine',
      isFallback: true,
      fallbackReason: reason,
    };
  }
}

export async function askGeminiStream(
  options: GeminiRequestOptions,
  callbacks?: {
    onMeta?: (meta: { model: string; thinkingLevel?: string; grounded?: boolean }) => void;
    onChunk?: (accumulatedText: string, deltaText: string) => void;
  }
): Promise<GeminiResponse> {
  try {
    const res = await fetch('/api/gemini/ask-stream', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(options),
    });

    if (!res.ok || !res.body) {
      return askGemini(options);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let fullText = '';
    let model = options.useGoogleSearch ? 'gemini-helium' : 'gemini-4-hydrogen';
    let thinkingLevel: string | undefined;
    let sources: GeminiCitationSource[] = [];
    let streamError = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const events = buffer.split('\n\n');
      buffer = events.pop() || '';

      for (const evt of events) {
        const line = evt
          .split('\n')
          .find((l) => l.startsWith('data:'));
        if (!line) continue;

        try {
          const payload = JSON.parse(line.slice(5).trim()) as {
            type?: string;
            text?: string;
            model?: string;
            thinkingLevel?: string;
            grounded?: boolean;
            sources?: GeminiCitationSource[];
            error?: string;
          };

          if (payload.type === 'meta' && payload.model) {
            model = payload.model;
            thinkingLevel = payload.thinkingLevel;
            callbacks?.onMeta?.({
              model: payload.model,
              thinkingLevel: payload.thinkingLevel,
              grounded: payload.grounded,
            });
          } else if (payload.type === 'delta' && payload.text) {
            fullText += payload.text;
            callbacks?.onChunk?.(fullText, payload.text);
          } else if (payload.type === 'done') {
            if (payload.model) model = payload.model;
            if (payload.thinkingLevel) thinkingLevel = payload.thinkingLevel;
            if (Array.isArray(payload.sources)) sources = payload.sources;
          } else if (payload.type === 'error') {
            streamError = payload.error || 'Streaming interrupted.';
          }
        } catch {
          // Skip malformed SSE event frame
        }
      }
    }

    if (fullText.trim().length > 0 && !streamError) {
      return {
        text: fullText,
        success: true,
        provider: 'gemini',
        model,
        thinkingLevel,
        isFallback: false,
        sources,
      };
    }

    const fallbackAnswer = solveEngineeringQuery(options.prompt, options.context);
    return {
      success: true,
      text: fallbackAnswer,
      provider: 'dhronisync4_local_engine',
      isFallback: true,
      fallbackReason: streamError || 'Stream returned no output.',
    };
  } catch (err: unknown) {
    const reason =
      err instanceof Error ? err.message : 'Network connection to backend unavailable.';
    const fallbackAnswer = solveEngineeringQuery(options.prompt, options.context);
    return {
      success: true,
      text: fallbackAnswer,
      provider: 'dhronisync4_local_engine',
      isFallback: true,
      fallbackReason: reason,
    };
  }
}

export async function semanticSearchSyllabus(
  queryText: string,
  candidates: Array<{ id: string; text: string }>,
  media?: { data: string; mimeType: string }
): Promise<{
  rankedIds: string[];
  scores: Record<string, number>;
  usedGemini: boolean;
  multimodal?: boolean;
  reason?: string;
}> {
  try {
    const res = await fetch('/api/gemini/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: queryText, media, candidates }),
    });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      multimodal?: boolean;
      ranked?: Array<{ id: string; score: number }>;
      error?: string;
    } | null;

    if (res.ok && data?.ok && Array.isArray(data.ranked)) {
      const scores: Record<string, number> = {};
      data.ranked.forEach((r) => {
        scores[r.id] = r.score;
      });
      return {
        rankedIds: data.ranked.map((r) => r.id),
        scores,
        usedGemini: true,
        multimodal: Boolean(data.multimodal),
      };
    }

    const q = queryText.toLowerCase();
    const keywordIds = candidates
      .filter((c) => (q ? c.text.toLowerCase().includes(q) : true))
      .slice(0, 8)
      .map((c) => c.id);
    return {
      rankedIds: keywordIds,
      scores: {},
      usedGemini: false,
      reason: data?.error || 'Keyword match fallback used.',
    };
  } catch {
    const q = queryText.toLowerCase();
    return {
      rankedIds: candidates
        .filter((c) => (q ? c.text.toLowerCase().includes(q) : true))
        .slice(0, 8)
        .map((c) => c.id),
      scores: {},
      usedGemini: false,
      reason: 'Offline keyword match fallback used.',
    };
  }
}
