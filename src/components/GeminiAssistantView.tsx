import React, { useState, useRef, useEffect } from 'react';
import {
  Sparkles,
  Send,
  Bot,
  User,
  Copy,
  Check,
  HelpCircle,
  AlertTriangle,
  ExternalLink,
  Search,
  Globe,
  Zap,
  Brain,
  Paperclip,
  X,
  Image as ImageIcon,
} from 'lucide-react';
import { Subject, Module, Topic, Subtopic } from '../types';
import {
  askGeminiStream,
  GeminiCitationSource,
  semanticSearchSyllabus,
  TutorAttachment,
  TutorDepthMode,
} from '../utils/geminiClient';
import { MathMarkdownRenderer } from './MathMarkdownRenderer';

interface GeminiAssistantViewProps {
  subjects: Subject[];
  activeSemester: 1 | 2;
  initialContext?: {
    subject?: Subject;
    module?: Module;
    topic?: Topic;
    subtopic?: Subtopic;
  };
  onSaveDoubt: (doubt: {
    question: string;
    answer?: string;
    subjectId: string;
    subjectName: string;
    topicId: string;
    topicTitle: string;
  }) => void;
  onSaveNoteToTopic: (subtopicId: string, note: string) => void;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'gemini';
  text: string;
  timestamp: string;
  contextTag?: string;
  mode?: string;
  isFallback?: boolean;
  fallbackReason?: string;
  modelName?: string;
  sources?: GeminiCitationSource[];
  attachmentLabel?: string;
  streaming?: boolean;
}

export const GeminiAssistantView: React.FC<GeminiAssistantViewProps> = ({
  subjects,
  activeSemester,
  initialContext,
  onSaveDoubt,
}) => {
  const semesterSubjects = subjects.filter((s) => s.semester === activeSemester);

  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(
    initialContext?.subject?.id || semesterSubjects[0]?.id || ''
  );
  const selectedSubject =
    semesterSubjects.find((s) => s.id === selectedSubjectId) || semesterSubjects[0];

  const [selectedModuleId, setSelectedModuleId] = useState<string>(
    initialContext?.module?.id || selectedSubject?.modules[0]?.id || ''
  );
  const selectedModule =
    selectedSubject?.modules.find((m) => m.id === selectedModuleId) || selectedSubject?.modules[0];

  const [selectedTopicId, setSelectedTopicId] = useState<string>(
    initialContext?.topic?.id || selectedModule?.topics[0]?.id || ''
  );
  const selectedTopic =
    selectedModule?.topics.find((t) => t.id === selectedTopicId) || selectedModule?.topics[0];

  const [selectedSubtopicId, setSelectedSubtopicId] = useState<string>(
    initialContext?.subtopic?.id || selectedTopic?.subtopics[0]?.id || ''
  );
  const selectedSubtopic =
    selectedTopic?.subtopics.find((st) => st.id === selectedSubtopicId) ||
    selectedTopic?.subtopics[0];

  const [depthMode, setDepthMode] = useState<TutorDepthMode>('peak');
  const [useGoogleSearch, setUseGoogleSearch] = useState<boolean>(false);
  const [attachment, setAttachment] = useState<TutorAttachment | null>(null);
  const attachmentInputRef = useRef<HTMLInputElement | null>(null);
  const searchMediaInputRef = useRef<HTMLInputElement | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'gemini',
      text: `### Welcome to Dhronisync4 Peak AI Tutor

Powered by **Gemini 4 Hydrogen** with real-time streaming, stacked **numerator/denominator** mathematical typesetting, optional **Google Search grounding**, and **Multimodal Topic Matching**.

Ask any engineering derivation, numerical, circuit law, or programming concept—for example:
$$\\rho = \\frac{\\left[1 + \\left(\\frac{dy}{dx}\\right)^2\\right]^{3/2}}{\\frac{d^2y}{dx^2}}, \\qquad E_n = \\frac{n^2 h^2}{8 m L^2}, \\qquad \\text{Attention}(Q,K,V) = \\text{softmax}\\left(\\frac{QK^T}{\\sqrt{d_k}}\\right)V$$

Switch between **Fast**, **Balanced**, and **Peak Mastery** anytime above!`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      modelName: 'Gemini 4 Hydrogen · Peak Engineering Tutor',
    },
  ]);

  const [inputPrompt, setInputPrompt] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [saveSuccessId, setSaveSuccessId] = useState<string | null>(null);
  const [topicSearchText, setTopicSearchText] = useState<string>('');
  const [searchingTopics, setSearchingTopics] = useState<boolean>(false);
  const [matchingTopics, setMatchingTopics] = useState<
    Array<{
      id: string;
      title: string;
      subjectId: string;
      moduleId: string;
      topicId: string;
      score?: number;
    }>
  >([]);

  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length, loading]);

  const handleAttachmentSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : '';
      if (base64 && file.type) {
        setAttachment({ data: base64, mimeType: file.type, name: file.name });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const sendMessage = async (promptText: string, mode: string = 'custom') => {
    if (!promptText.trim() || loading) return;

    const currentAttachment = attachment;
    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      sender: 'user',
      text: promptText,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      contextTag: `${selectedSubject?.shortName || ''} · Mod ${selectedModule?.moduleNumber || ''}`,
      mode,
      attachmentLabel: currentAttachment?.name,
    };

    const aiMsgId = `ai-${Date.now() + 1}`;
    const placeholderModelLabel = useGoogleSearch
      ? 'Gemini Helium (Google Search)'
      : `Gemini 4 Hydrogen (${depthMode === 'fast' ? 'Fast' : depthMode === 'peak' ? 'Peak' : 'Balanced'})`;

    const historyPayload = messages
      .filter((m) => m.id !== 'welcome' && !m.isFallback && m.text.trim().length > 0)
      .slice(-6)
      .map((m) => ({
        role: (m.sender === 'user' ? 'user' : 'model') as 'user' | 'model',
        text: m.text,
      }));

    setMessages((prev) => [
      ...prev,
      userMsg,
      {
        id: aiMsgId,
        sender: 'gemini',
        text: '',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        contextTag: selectedSubtopic?.title,
        modelName: placeholderModelLabel,
        streaming: true,
      },
    ]);
    setInputPrompt('');
    setAttachment(null);
    setLoading(true);

    const res = await askGeminiStream(
      {
        prompt: promptText,
        depth: depthMode,
        useGoogleSearch,
        history: historyPayload,
        attachment: currentAttachment || undefined,
        context: {
          subject: selectedSubject?.name,
          module: `Module ${selectedModule?.moduleNumber}: ${selectedModule?.title}`,
          topic: selectedTopic?.title,
          subtopic: selectedSubtopic?.title,
          mode: mode as any,
        },
      },
      {
        onMeta: (meta) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === aiMsgId
                ? {
                    ...m,
                    modelName: meta.grounded
                      ? `Gemini (${meta.model} · Google Search)`
                      : `Gemini (${meta.model} · ${meta.thinkingLevel || depthMode})`,
                  }
                : m
            )
          );
        },
        onChunk: (accumulatedText) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === aiMsgId ? { ...m, text: accumulatedText } : m))
          );
        },
      }
    );

    setMessages((prev) =>
      prev.map((m) =>
        m.id === aiMsgId
          ? {
              ...m,
              text: res.text,
              streaming: false,
              isFallback: res.isFallback,
              fallbackReason: res.fallbackReason,
              modelName: res.isFallback
                ? 'Local Study Reference Fallback (Not Gemini)'
                : useGoogleSearch
                ? `Gemini (${res.model || 'gemini-helium'} · Google Search)`
                : `Gemini (${res.model || 'gemini-4-hydrogen'} · ${res.thinkingLevel || depthMode})`,
              sources: res.sources,
            }
          : m
      )
    );
    setLoading(false);
  };

  const runSemanticSearch = async (media?: { data: string; mimeType: string }) => {
    if (!topicSearchText.trim() && !media) return;
    setSearchingTopics(true);

    const flat: Array<{
      id: string;
      text: string;
      title: string;
      subjectId: string;
      moduleId: string;
      topicId: string;
    }> = [];
    semesterSubjects.forEach((sub) => {
      sub.modules.forEach((mod) => {
        mod.topics.forEach((top) => {
          top.subtopics.forEach((st) => {
            flat.push({
              id: st.id,
              text: `${sub.shortName} ${mod.title} ${top.title} ${st.title} ${st.description}`,
              title: `${sub.shortName} · ${st.title}`,
              subjectId: sub.id,
              moduleId: mod.id,
              topicId: top.id,
            });
          });
        });
      });
    });

    const result = await semanticSearchSyllabus(
      topicSearchText,
      flat.slice(0, 40).map((f) => ({ id: f.id, text: f.text })),
      media
    );

    const hits = result.rankedIds
      .map((id) => {
        const found = flat.find((f) => f.id === id);
        if (!found) return null;
        return { ...found, score: result.scores[id] };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .slice(0, 4);

    setMatchingTopics(hits);
    setSearchingTopics(false);
  };

  const handleSemanticTopicJump = async (e: React.FormEvent) => {
    e.preventDefault();
    await runSemanticSearch();
  };

  const handleSearchMediaUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || file.size > 6 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : '';
      if (base64 && file.type) {
        await runSemanticSearch({ data: base64, mimeType: file.type });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handlePresetClick = (mode: string) => {
    const subName = selectedSubtopic?.title || selectedTopic?.title || 'this topic';
    let prompt = '';
    switch (mode) {
      case 'explain':
        prompt = `Explain "${subName}" at peak engineering depth for VTU exams, covering core intuition, complete step-by-step derivation with numerator/denominator LaTeX fractions, SI units, and 8-mark scoring strategy.`;
        break;
      case 'formulas':
        prompt = `Create a complete formula sheet for "${subName}" with every fraction formatted in stacked numerator/denominator notation (\\frac{...}{...}), variable meanings, SI units, and special cases.`;
        break;
      case 'practice':
        prompt = `Solve 3 high-probability VTU exam problems (6 to 8 marks each) on "${subName}" showing every algebraic substitution in numerator/denominator fraction steps.`;
        break;
      case 'viva':
        prompt = `Provide top 5 conceptual & laboratory viva-voce questions with sharp engineering answers for "${subName}".`;
        break;
      case 'out_of_syllabus_ai':
        prompt = `Explain Scaled Dot-Product Self-Attention and Transformer equations in modern LLMs, showing every matrix fraction formula clearly in numerator/denominator format.`;
        break;
      case 'out_of_syllabus_dsa':
        prompt = `Explain Red-Black Trees, B-Trees, and asymptotic amortized cost fractions in modern database engines.`;
        break;
      default:
        prompt = `Explain ${subName}`;
    }

    sendMessage(prompt, mode);
  };

  const copyMessage = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleSaveDoubtFromMsg = (msg: ChatMessage, prevUserMsg?: ChatMessage) => {
    onSaveDoubt({
      question: prevUserMsg?.text || `Doubt regarding ${selectedSubtopic?.title || 'concept'}`,
      answer: msg.text,
      subjectId: selectedSubject?.id || 'general',
      subjectName: selectedSubject?.shortName || 'VTU 1st Year',
      topicId: selectedTopic?.id || 't1',
      topicTitle: selectedTopic?.title || 'Engineering Topic',
    });
    setSaveSuccessId(msg.id);
    setTimeout(() => setSaveSuccessId(null), 3000);
  };

  return (
    <div className="space-y-6">
      {/* Syllabus Context & Controls Card */}
      <div className="bg-white border border-slate-200/80 rounded-[28px] p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center space-x-2 text-indigo-600 text-xs font-bold uppercase tracking-wider">
            <Sparkles className="w-4 h-4" />
            <span>Dhronisync4 Peak AI Tutor · Gemini 4 Hydrogen</span>
          </div>

          {/* Speed/Depth Mode & Live Google Search Grounding */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200/70">
              <button
                type="button"
                onClick={() => setDepthMode('fast')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center space-x-1 transition-all cursor-pointer ${
                  depthMode === 'fast'
                    ? 'bg-white text-amber-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Zap className="w-3 h-3" />
                <span>Fast</span>
              </button>
              <button
                type="button"
                onClick={() => setDepthMode('balanced')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                  depthMode === 'balanced'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>Balanced</span>
              </button>
              <button
                type="button"
                onClick={() => setDepthMode('peak')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center space-x-1 transition-all cursor-pointer ${
                  depthMode === 'peak'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Brain className="w-3 h-3" />
                <span>Peak Mastery</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setUseGoogleSearch((v) => !v)}
              className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold flex items-center space-x-1.5 transition-all cursor-pointer ${
                useGoogleSearch
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900'
              }`}
              title="Use gemini-helium with live Google Search grounding"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{useGoogleSearch ? 'Google Search: ON' : 'Google Search: OFF'}</span>
            </button>
          </div>
        </div>

        {/* Multimodal Semantic Topic Search (gemini-embedding-2) */}
        <form onSubmit={handleSemanticTopicJump} className="flex flex-wrap sm:flex-nowrap gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              value={topicSearchText}
              onChange={(e) => setTopicSearchText(e.target.value)}
              placeholder="Smart AI topic match (e.g. curvature, laser pumping, pointers)..."
              className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900"
            />
          </div>
          <input
            ref={searchMediaInputRef}
            type="file"
            accept="image/*,audio/*"
            onChange={handleSearchMediaUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => searchMediaInputRef.current?.click()}
            disabled={searchingTopics}
            className="px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center space-x-1.5 cursor-pointer"
            title="Match a syllabus topic by uploading a photo or audio clip"
          >
            <ImageIcon className="w-3.5 h-3.5 text-indigo-600" />
            <span>Match Photo/Audio</span>
          </button>
          <button
            type="submit"
            disabled={searchingTopics}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
          >
            {searchingTopics ? 'Matching...' : 'Find Topic'}
          </button>
        </form>

        {matchingTopics.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {matchingTopics.map((hit) => (
              <button
                key={hit.id}
                type="button"
                onClick={() => {
                  setSelectedSubjectId(hit.subjectId);
                  setSelectedModuleId(hit.moduleId);
                  setSelectedTopicId(hit.topicId);
                  setSelectedSubtopicId(hit.id);
                  setMatchingTopics([]);
                }}
                className="px-3 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-800 text-[11px] font-semibold flex items-center space-x-1.5 cursor-pointer"
              >
                <span>{hit.title}</span>
                {typeof hit.score === 'number' && hit.score > 0 && (
                  <span className="text-[10px] font-bold text-indigo-600">
                    ({Math.round(hit.score * 100)}%)
                  </span>
                )}
              </button>
            ))}
          </div>
        )}

        {/* 4 Selectors Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="space-y-1">
            <label className="text-xs text-slate-500 font-semibold">Subject</label>
            <select
              value={selectedSubjectId}
              onChange={(e) => {
                const subId = e.target.value;
                setSelectedSubjectId(subId);
                const sub = semesterSubjects.find((s) => s.id === subId);
                if (sub) {
                  setSelectedModuleId(sub.modules[0]?.id || '');
                  setSelectedTopicId(sub.modules[0]?.topics[0]?.id || '');
                  setSelectedSubtopicId(sub.modules[0]?.topics[0]?.subtopics[0]?.id || '');
                }
              }}
              className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-3.5 py-2 text-xs font-semibold text-slate-800"
            >
              {semesterSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.shortName} ({s.code})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs text-slate-500 font-semibold">Module</label>
            <select
              value={selectedModuleId}
              onChange={(e) => {
                const modId = e.target.value;
                setSelectedModuleId(modId);
                const mod = selectedSubject?.modules.find((m) => m.id === modId);
                if (mod) {
                  setSelectedTopicId(mod.topics[0]?.id || '');
                  setSelectedSubtopicId(mod.topics[0]?.subtopics[0]?.id || '');
                }
              }}
              className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-3.5 py-2 text-xs font-semibold text-slate-800"
            >
              {selectedSubject?.modules.map((m) => (
                <option key={m.id} value={m.id}>
                  Module {m.moduleNumber}: {m.title}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs text-slate-500 font-semibold">Topic</label>
            <select
              value={selectedTopicId}
              onChange={(e) => {
                const topId = e.target.value;
                setSelectedTopicId(topId);
                const t = selectedModule?.topics.find((item) => item.id === topId);
                if (t) {
                  setSelectedSubtopicId(t.subtopics[0]?.id || '');
                }
              }}
              className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-3.5 py-2 text-xs font-semibold text-slate-800"
            >
              {selectedModule?.topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs text-slate-500 font-semibold">Subtopic</label>
            <select
              value={selectedSubtopicId}
              onChange={(e) => setSelectedSubtopicId(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-3.5 py-2 text-xs font-semibold text-slate-800"
            >
              {selectedTopic?.subtopics.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Quick Query Action Chips */}
        <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => handlePresetClick('explain')}
            className="px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-indigo-50 text-indigo-700 border border-slate-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            Explain at Peak Depth
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => handlePresetClick('formulas')}
            className="px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-indigo-50 text-indigo-700 border border-slate-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            Fraction Formula Sheet
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => handlePresetClick('practice')}
            className="px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-indigo-50 text-indigo-700 border border-slate-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            6–8 Mark VTU Questions
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => handlePresetClick('viva')}
            className="px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-indigo-50 text-indigo-700 border border-slate-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            Viva Questions
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => handlePresetClick('out_of_syllabus_ai')}
            className="px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-indigo-50 text-slate-700 border border-slate-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            Transformers & Self-Attention
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => handlePresetClick('out_of_syllabus_dsa')}
            className="px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-indigo-50 text-slate-700 border border-slate-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            Trees & Indexing
          </button>
        </div>
      </div>

      {/* Chat Messages Log */}
      <div className="bg-white border border-slate-200/80 rounded-[28px] p-5 sm:p-7 shadow-sm space-y-5 min-h-[480px] flex flex-col justify-between">
        <div className="space-y-4 overflow-y-auto max-h-[620px] pr-1">
          {messages.map((msg, idx) => {
            const isUser = msg.sender === 'user';
            const prevUserMsg = !isUser ? messages[idx - 1] : undefined;

            return (
              <div
                key={msg.id}
                className={`flex space-x-3 ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                {!isUser && (
                  <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                    <Bot className="w-4 h-4" />
                  </div>
                )}

                <div
                  className={`max-w-3xl rounded-2xl p-4 sm:p-5 text-xs space-y-2.5 leading-relaxed ${
                    isUser
                      ? 'bg-indigo-600 text-white shadow-md shadow-indigo-100'
                      : 'bg-slate-50 border border-slate-200/90 text-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between gap-4 text-[10px] opacity-85 pb-1 border-b border-black/10">
                    <span className="font-bold flex items-center gap-1.5">
                      <span>{isUser ? 'You' : msg.modelName || 'Gemini 4 Hydrogen'}</span>
                      {msg.streaming && (
                        <span className="text-[10px] text-indigo-600 font-bold animate-pulse">
                          · Streaming live
                        </span>
                      )}
                    </span>
                    <span>{msg.timestamp}</span>
                  </div>

                  {msg.attachmentLabel && (
                    <div className="text-[11px] bg-white/15 px-2.5 py-1 rounded-lg inline-flex items-center gap-1.5">
                      <Paperclip className="w-3 h-3" />
                      <span>{msg.attachmentLabel}</span>
                    </div>
                  )}

                  {msg.isFallback && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 flex items-start space-x-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">
                          Fallback Study Reference (Not Generated by Gemini)
                        </p>
                        <p className="text-[11px] mt-0.5">
                          Live Gemini service is unavailable ({msg.fallbackReason || 'connection issue'}). Showing offline Dhronisync4 engineering reference below.
                        </p>
                      </div>
                    </div>
                  )}

                  {isUser ? (
                    <div className="whitespace-pre-wrap font-sans text-white text-xs sm:text-[13px]">
                      {msg.text}
                    </div>
                  ) : msg.text ? (
                    <MathMarkdownRenderer content={msg.text} theme="light" />
                  ) : (
                    <div className="flex items-center space-x-2 text-indigo-600 font-semibold py-1">
                      <Sparkles className="w-4 h-4 animate-spin" />
                      <span>Thinking & typesetting formulas...</span>
                    </div>
                  )}

                  {!isUser && msg.sources && msg.sources.length > 0 && (
                    <div className="pt-2 border-t border-slate-200 space-y-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Grounded Google Search Sources
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {msg.sources.map((src, i) => (
                          <a
                            key={i}
                            href={src.url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[11px] text-indigo-700 hover:underline flex items-center space-x-1"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>{src.title || src.url}</span>
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {!isUser && !msg.streaming && msg.text && (
                    <div className="pt-2 mt-2 border-t border-slate-200 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => copyMessage(msg.id, msg.text)}
                        className="flex items-center space-x-1 text-[11px] text-slate-500 hover:text-indigo-600 font-semibold cursor-pointer"
                      >
                        {copiedId === msg.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            <span className="text-emerald-600">Copied!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy Answer</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSaveDoubtFromMsg(msg, prevUserMsg)}
                        className="flex items-center space-x-1 text-[11px] text-indigo-600 hover:underline font-bold cursor-pointer"
                      >
                        {saveSuccessId === msg.id ? (
                          <span className="text-emerald-600 font-bold">Saved to Doubts!</span>
                        ) : (
                          <>
                            <HelpCircle className="w-3.5 h-3.5" />
                            <span>Save to Doubt Tracker</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>

                {isUser && (
                  <div className="w-8 h-8 rounded-xl bg-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                    <User className="w-4 h-4" />
                  </div>
                )}
              </div>
            );
          })}
          <div ref={chatEndRef} />
        </div>

        <div className="pt-4 border-t border-slate-100 space-y-2.5">
          {attachment && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-semibold">
              <Paperclip className="w-3.5 h-3.5" />
              <span className="truncate max-w-[240px]">{attachment.name || 'Attached file'}</span>
              <button
                type="button"
                onClick={() => setAttachment(null)}
                className="text-indigo-500 hover:text-indigo-900 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(inputPrompt);
            }}
            className="flex items-center space-x-2"
          >
            <input
              ref={attachmentInputRef}
              type="file"
              accept="image/*,application/pdf"
              onChange={handleAttachmentSelect}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => attachmentInputRef.current?.click()}
              disabled={loading}
              className="p-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-2xl text-slate-600 hover:text-indigo-600 transition-colors cursor-pointer disabled:opacity-50"
              title="Upload photo of a math problem, circuit diagram, or PDF"
            >
              <Paperclip className="w-4 h-4" />
            </button>
            <input
              type="text"
              value={inputPrompt}
              onChange={(e) => setInputPrompt(e.target.value)}
              placeholder="Ask any derivation, numerical, code, or upload a question photo..."
              className="flex-1 bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-xs text-slate-900 placeholder-slate-400"
              disabled={loading}
            />
            <button
              type="submit"
              disabled={!inputPrompt.trim() || loading}
              className="px-5 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-2xl font-bold text-xs flex items-center space-x-1.5 cursor-pointer"
            >
              <span>Ask</span>
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
