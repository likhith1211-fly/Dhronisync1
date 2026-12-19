import React, { useEffect, useRef, useState } from 'react';
import { Mic, Square, Languages, Volume2, AlertCircle } from 'lucide-react';

const TARGET_LANGUAGES = [
  { code: 'kn', label: 'Kannada (ಕನ್ನಡ)' },
  { code: 'hi', label: 'Hindi (हिन्दी)' },
  { code: 'ta', label: 'Tamil (தமிழ்)' },
  { code: 'te', label: 'Telugu (తెలుగు)' },
  { code: 'ml', label: 'Malayalam (മലയാളം)' },
  { code: 'mr', label: 'Marathi (मराठी)' },
  { code: 'bn', label: 'Bengali (বাংলা)' },
  { code: 'gu', label: 'Gujarati (ગુજરાતી)' },
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Spanish' },
  { code: 'fr', label: 'French' },
  { code: 'de', label: 'German' },
  { code: 'ja', label: 'Japanese' },
];

function float32ToInt16Base64(float32: Float32Array): string {
  const buffer = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64PcmToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(bytes.length / 2);
  const float32 = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

export const LiveTranslatorPanel: React.FC = () => {
  const [targetLang, setTargetLang] = useState<string>('kn');
  const [voice, setVoice] = useState<string>('Kore');
  const [status, setStatus] = useState<'idle' | 'connecting' | 'live'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [inputTranscripts, setInputTranscripts] = useState<string[]>([]);
  const [outputTranscripts, setOutputTranscripts] = useState<string[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);

  const stopTranslation = () => {
    try {
      processorRef.current?.disconnect();
    } catch {
      // ignore
    }
    processorRef.current = null;

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (inputCtxRef.current) {
      void inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      void outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    nextStartTimeRef.current = 0;
    setStatus('idle');
  };

  useEffect(() => {
    return () => {
      stopTranslation();
    };
  }, []);

  const play24kPcmChunk = (base64Audio: string) => {
    const outCtx = outputCtxRef.current;
    if (!outCtx) return;
    if (outCtx.state === 'suspended') {
      void outCtx.resume();
    }
    const samples = base64PcmToFloat32(base64Audio);
    if (samples.length === 0) return;

    const audioBuffer = outCtx.createBuffer(1, samples.length, 24000);
    audioBuffer.getChannelData(0).set(samples);

    const source = outCtx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(outCtx.destination);

    const now = outCtx.currentTime;
    const startAt = Math.max(now + 0.02, nextStartTimeRef.current);
    source.start(startAt);
    nextStartTimeRef.current = startAt + audioBuffer.duration;
  };

  const startTranslation = async () => {
    if (status !== 'idle') return;
    setErrorMsg(null);
    setStatus('connecting');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const inputAudioCtx = new AudioContext({ sampleRate: 16000 });
      const outputAudioCtx = new AudioContext({ sampleRate: 24000 });
      inputCtxRef.current = inputAudioCtx;
      outputCtxRef.current = outputAudioCtx;
      nextStartTimeRef.current = outputAudioCtx.currentTime;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws/translate?targetLang=${encodeURIComponent(
        targetLang
      )}&voice=${encodeURIComponent(voice)}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        const source = inputAudioCtx.createMediaStreamSource(stream);
        const processor = inputAudioCtx.createScriptProcessor(4096, 1, 1);
        processorRef.current = processor;

        processor.onaudioprocess = (e) => {
          if (ws.readyState !== WebSocket.OPEN) return;
          const channel = e.inputBuffer.getChannelData(0);
          const base64 = float32ToInt16Base64(channel);
          ws.send(JSON.stringify({ audio: base64 }));
        };

        source.connect(processor);
        processor.connect(inputAudioCtx.destination);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            ready?: boolean;
            inputTranscript?: string;
            outputTranscript?: string;
            audio?: string;
            interrupted?: boolean;
            error?: string;
          };

          if (msg.ready) {
            setStatus('live');
          }
          if (msg.error) {
            setErrorMsg(msg.error);
            stopTranslation();
            return;
          }
          if (msg.inputTranscript) {
            setInputTranscripts((prev) => [...prev.slice(-7), msg.inputTranscript!]);
          }
          if (msg.outputTranscript) {
            setOutputTranscripts((prev) => [...prev.slice(-7), msg.outputTranscript!]);
          }
          if (msg.audio) {
            play24kPcmChunk(msg.audio);
          }
          if (msg.interrupted && outputCtxRef.current) {
            nextStartTimeRef.current = outputCtxRef.current.currentTime;
          }
        } catch {
          // ignore invalid frames
        }
      };

      ws.onerror = () => {
        setErrorMsg('Live translation WebSocket connection failed.');
        stopTranslation();
      };

      ws.onclose = () => {
        stopTranslation();
      };
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Microphone access or audio initialization failed.'
      );
      stopTranslation();
    }
  };

  return (
    <div className="bg-white border border-slate-200/80 rounded-[28px] p-5 sm:p-7 shadow-sm space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <div className="flex items-center space-x-2 text-xs font-bold uppercase tracking-wider text-indigo-600">
            <Languages className="w-4 h-4" />
            <span>Real-Time Speech-to-Speech Interpreter</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 mt-1">
            Live Campus Voice Translator
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Speak naturally into your mic — translates spoken study explanations live into Kannada, Hindi, Tamil, Telugu, and more using Gemini Live Translate.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {status === 'idle' ? (
            <button
              type="button"
              onClick={startTranslation}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center space-x-2 cursor-pointer"
            >
              <Mic className="w-4 h-4" />
              <span>Start Live Mic</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={stopTranslation}
              className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center space-x-2 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5" />
              <span>{status === 'connecting' ? 'Connecting...' : 'Stop Translator'}</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div className="space-y-1">
          <label className="font-semibold text-slate-600">Translate Speech Into</label>
          <select
            value={targetLang}
            disabled={status !== 'idle'}
            onChange={(e) => setTargetLang(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-900 font-semibold disabled:opacity-60"
          >
            {TARGET_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label className="font-semibold text-slate-600">Interpreter Voice</label>
          <select
            value={voice}
            disabled={status !== 'idle'}
            onChange={(e) => setVoice(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-900 font-semibold disabled:opacity-60"
          >
            <option value="Kore">Kore (Warm & Clear)</option>
            <option value="Zephyr">Zephyr (Calm Mentor)</option>
            <option value="Puck">Puck (Energetic)</option>
          </select>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start space-x-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 min-h-[140px] space-y-2">
          <div className="flex items-center space-x-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">
            <Mic className="w-3.5 h-3.5 text-indigo-600" />
            <span>What You Spoke</span>
          </div>
          {inputTranscripts.length === 0 ? (
            <p className="text-xs text-slate-400">Live speech transcript appears here when mic is active.</p>
          ) : (
            <div className="space-y-1.5 text-xs text-slate-700 leading-relaxed">
              {inputTranscripts.map((t, i) => (
                <p key={i}>{t}</p>
              ))}
            </div>
          )}
        </div>

        <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 min-h-[140px] space-y-2">
          <div className="flex items-center space-x-1.5 text-[11px] font-bold uppercase tracking-wide text-indigo-700">
            <Volume2 className="w-3.5 h-3.5" />
            <span>Translated Audio & Text</span>
          </div>
          {outputTranscripts.length === 0 ? (
            <p className="text-xs text-indigo-400">
              Translated speech plays aloud automatically at 24kHz and shows text here.
            </p>
          ) : (
            <div className="space-y-1.5 text-xs text-indigo-950 font-medium leading-relaxed">
              {outputTranscripts.map((t, i) => (
                <p key={i}>{t}</p>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
