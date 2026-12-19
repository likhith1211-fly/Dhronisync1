import { solveEngineeringQuery } from './engineeringKnowledgeEngine';

export interface GeminiRequestOptions {
  prompt: string;
  context?: {
    subject?: string;
    module?: string;
    topic?: string;
    subtopic?: string;
    mode?: 'explain' | 'beginner' | 'formulas' | 'quiz' | 'practice' | 'viva' | 'doubt' | 'study_plan' | 'mistake' | 'chat';
  };
}

export interface GeminiResponse {
  text: string;
  success: boolean;
  isFallback?: boolean;
  isAutonomous?: boolean;
  error?: string;
}

export async function askGemini(options: GeminiRequestOptions): Promise<GeminiResponse> {
  try {
    const res = await fetch('/api/gemini', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(options),
    });

    const data = await res.json().catch(() => null);

    if (data && typeof data.text === 'string' && data.text.trim().length > 0) {
      return {
        text: data.text,
        success: true,
        isAutonomous: data.isAutonomous,
      };
    }

    // If server returned non-200 or empty, generate answer immediately via Dhronisync4 Engine
    const fallbackAnswer = solveEngineeringQuery(options.prompt, options.context);
    return {
      success: true,
      text: fallbackAnswer,
      isAutonomous: true,
    };
  } catch (err: any) {
    console.warn('Network call fallback to Dhronisync4 Academic Engine:', err?.message || err);
    const fallbackAnswer = solveEngineeringQuery(options.prompt, options.context);
    return {
      success: true,
      text: fallbackAnswer,
      isAutonomous: true,
    };
  }
}
