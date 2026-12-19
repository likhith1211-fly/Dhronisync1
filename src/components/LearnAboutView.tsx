import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Square,
  RotateCcw,
  Volume2,
  BookOpen,
  ArrowLeft,
  Info,
  Film,
  Sparkles,
  Download,
  ChevronRight,
  ChevronLeft,
  Languages,
  Maximize2,
  CheckCircle2,
} from 'lucide-react';
import { LiveTranslatorPanel } from './LiveTranslatorPanel';

interface LearnAboutViewProps {
  onBack: () => void;
}

interface GuideSection {
  id: number;
  title: string;
  body: string;
}

interface VideoScene {
  id: string;
  badge: string;
  title: string;
  narration: string;
  highlights: string[];
  accent: string;
  accentSoft: string;
  sceneKind:
    | 'hero'
    | 'classrooms'
    | 'assignments'
    | 'syllabus'
    | 'revision'
    | 'timetable'
    | 'ai'
    | 'sync';
}

const DEFAULT_VIDEO_SCENES: VideoScene[] = [
  {
    id: 'scene-hero',
    badge: '01 · Overview',
    title: 'Welcome to Dhronisync4 — Built for AIT Chikkamagaluru',
    narration:
      'Hey there! Welcome to Dhronisync4, your all-in-one academic hub made for AIT Chikkamagaluru. Whether you are a student, lecturer, or department admin, everything for your VTU semester stays neat and sorted right here.',
    highlights: ['Students · Teachers · Admins', 'VTU 2025–2026 Scheme', 'AI/ML, CSE-A & CSE-B'],
    accent: '#4f46e5',
    accentSoft: '#eef2ff',
    sceneKind: 'hero',
  },
  {
    id: 'scene-classrooms',
    badge: '02 · Classrooms',
    title: 'Join Classrooms with One Simple Code',
    narration:
      'In the Classrooms tab, your teachers create subject workspaces with a short joining code. Just type the code once to see live announcements, class notes, discussions, and daily teaching logs without refreshing the page.',
    highlights: ['Instant Join Code', 'Real-Time Announcements', 'Daily Teaching Logs'],
    accent: '#0284c7',
    accentSoft: '#e0f2fe',
    sceneKind: 'classrooms',
  },
  {
    id: 'scene-assignments',
    badge: '03 · Assignments',
    title: 'Submit Work & Get Teacher Feedback Directly',
    narration:
      'No more hunting through messy chat groups for homework. Open any assignment, check the deadline, upload your file or notes, and check your marks and teacher feedback right on the same card.',
    highlights: ['Clear Deadlines', 'PDF & File Uploads', 'Direct Marks & Feedback'],
    accent: '#7c3aed',
    accentSoft: '#f3e8ff',
    sceneKind: 'assignments',
  },
  {
    id: 'scene-syllabus',
    badge: '04 · Syllabus Tracker',
    title: 'Turn Every VTU Topic Green as You Finish',
    narration:
      'Your entire Semester 1 and Semester 2 VTU syllabus is broken down module by module. Tap a subtopic when you finish studying it, watch it turn bright green with today’s date, and track your subject percentage live.',
    highlights: ['Modules, Topics & Subtopics', 'Green Completion Indicators', 'Subject-Wise Progress'],
    accent: '#059669',
    accentSoft: '#ecfdf5',
    sceneKind: 'syllabus',
  },
  {
    id: 'scene-revision',
    badge: '05 · Smart Revision',
    title: 'Five Automated Revision Reminders Before Internals',
    narration:
      'The moment you mark a topic complete, Dhronisync4 automatically queues five revision dates at Day 1, Day 3, Day 7, Day 14, and Day 30. Overdue chapters pop right to the top so nothing slips out before internal tests.',
    highlights: ['Day 1 · 3 · 7 · 14 · 30', 'Overdue Priority Alerts', 'Zero Exam Cramming'],
    accent: '#d97706',
    accentSoft: '#fffbeb',
    sceneKind: 'revision',
  },
  {
    id: 'scene-timetable',
    badge: '06 · Timetable',
    title: 'Weekly Class Schedule, Faculty Contacts & Uploaded Images',
    narration:
      'Check your official branch timetable with Indian Standard Time, tick off completed study slots, or upload photos of your notice-board timetable directly into your personal cloud storage.',
    highlights: ['Branch Class Timings', 'Tickable Daily Slots', 'Schedule Photo Uploads'],
    accent: '#0891b2',
    accentSoft: '#ecfeff',
    sceneKind: 'timetable',
  },
  {
    id: 'scene-ai',
    badge: '07 · AI & Voice',
    title: 'Ask the Study Tutor & Translate Concepts Live',
    narration:
      'Stuck on a tough derivation late at night? Open the AI Tutor for clean step-by-step explanations and 6-to-8 mark VTU exam tips, or switch to the Live Voice Translator to hear concepts in Kannada, Hindi, Tamil, or Telugu.',
    highlights: ['VTU Exam-Style Answers', 'Verified Study Sources', 'Live Speech Translation'],
    accent: '#6366f1',
    accentSoft: '#eef2ff',
    sceneKind: 'ai',
  },
  {
    id: 'scene-sync',
    badge: '08 · Cloud Save',
    title: 'Your Profile & Progress Stay Safely Saved',
    narration:
      'All your study streaks, notes, and completed topics stay saved right in your browser. And whenever you sign in with Google or email, Dhronisync4 backs up your browser data first and merges everything safely into Firebase.',
    highlights: ['Automatic Browser Save', 'Zero-Loss Cloud Merge', 'Isolated Private Records'],
    accent: '#16a34a',
    accentSoft: '#f0fdf4',
    sceneKind: 'sync',
  },
];

// Natural Indian English wording (no UK slang or stiff phrasing)
const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: 1,
    title: '1. What Dhronisync4 Is',
    body: 'Dhronisync4 is an all-in-one college management and smart study platform built to keep daily classroom updates, assignments, teaching progress, syllabus mastery, revision plans, timetables, and AI study help neatly sorted in one place.',
  },
  {
    id: 2,
    title: '2. Built for AIT Chikkamagaluru First-Year Engineering',
    body: 'It is designed specifically for first-year B.E. students and faculty at Adichunchanagiri Institute of Technology, Chikkamagaluru, following the VTU 2025 to 2026 academic scheme across AI and ML, CSE-A, and CSE-B batches.',
  },
  {
    id: 3,
    title: '3. Three Roles: Student, Teacher, and Administrator',
    body: 'Students join classrooms, submit assignments, and track syllabus completion. Teachers share announcements, upload study notes, grade work, and log daily topics taught. Administrators approve teacher accounts, manage classrooms, and keep campus records clean.',
  },
  {
    id: 4,
    title: '4. Classrooms and Joining Codes',
    body: 'Approved teachers and administrators set up classrooms per subject, semester, and section. Every classroom gets a quick join code. Students simply enter that code inside the Classrooms tab to join right away.',
  },
  {
    id: 5,
    title: '5. Live Announcements, Notes, and Teaching Logs',
    body: 'As soon as a teacher posts an announcement, reference link, or PDF, students see it live without hitting refresh. Teachers also maintain a daily teaching log showing the exact module, topic taught, date, and class notes.',
  },
  {
    id: 6,
    title: '6. Assignments, Deadlines, and Teacher Feedback',
    body: 'Teachers create assignments with clear deadlines, instructions, and max marks. Students upload their answers directly inside the assignment card and check their marks and remarks once graded.',
  },
  {
    id: 7,
    title: '7. VTU Syllabus Tracker with Green Completion',
    body: 'Every subject is split cleanly into modules, topics, and subtopics. Whenever you finish studying a subtopic, mark it completed—it turns bright green with today’s date and updates your overall VTU completion bar.',
  },
  {
    id: 8,
    title: '8. Automated 5-Step Revision Planner',
    body: 'Marking a subtopic completed automatically queues five revision reminders on Day 1, Day 3, Day 7, Day 14, and Day 30. Overdue revisions show up first so you stay well prepared before internal assessments and semester exams.',
  },
  {
    id: 9,
    title: '9. Timetables and Uploaded Schedule Photos',
    body: 'Check your branch class timings, faculty contact details, custom study slots, and checkable daily sessions. You can also upload photos of your notice-board timetable safely into Firebase Storage.',
  },
  {
    id: 10,
    title: '10. AI Study Tutor and Live Voice Translator',
    body: 'Get clear step-by-step derivations, formulas, and VTU 6-to-8 mark tips from the Study Tutor, or use the Live Voice Translator to hear concepts translated into Kannada, Hindi, Tamil, Telugu, and more. When Gemini is unavailable, Dhronisync4 clearly labels offline study notes as a fallback.',
  },
  {
    id: 11,
    title: '11. Notifications and Preferences',
    body: 'New announcements, deadlines, materials, and teacher grades trigger instant in-app alerts. Inside Notifications, you can pick which alerts you want and check delivery logs anytime.',
  },
  {
    id: 12,
    title: '12. Saved Profiles and Cloud Sync',
    body: 'Your student profile, streak, and syllabus progress continue smoothly every time you reopen the site. Signing in lets you safely back up local browser progress and merge it with your cloud account without losing a single note.',
  },
  {
    id: 13,
    title: '13. Privacy and Campus Security',
    body: 'Your email, phone number, and alert settings sit inside private user records accessible only to you and verified admins. Classroom membership, assignment grading, and role checks are enforced directly in Cloud Firestore rules.',
  },
  {
    id: 14,
    title: '14. Quick Troubleshooting Tips',
    body: 'Google Sign-In works right away. For Email and Password login, make sure the Email/Password sign-in method is switched on in Firebase Console Authentication. Even without browser push keys configured, in-app notifications continue working reliably.',
  },
  {
    id: 15,
    title: '15. Free Spark Mode vs External Mail Relays',
    body: 'Classrooms, syllabus tracking, assignments, and in-app alerts all run cleanly on the free Spark tier. Scheduled background email triggers require upgrading Firebase to Blaze or connecting an external email webhook server.',
  },
  {
    id: 16,
    title: '16. Ready to Get Started',
    body: 'Pick your semester at the top, open Classrooms or VTU Syllabus, and start building your daily streak—Dhronisync4 keeps your entire first-year engineering workflow organized.',
  },
];

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 4
) {
  const words = text.split(/\s+/);
  let line = '';
  let currY = y;
  let lineCount = 0;

  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, currY);
      line = words[i];
      currY += lineHeight;
      lineCount += 1;
      if (lineCount >= maxLines - 1) {
        const rest = [line, ...words.slice(i + 1)].join(' ');
        let trimmed = rest;
        while (ctx.measureText(`${trimmed}...`).width > maxWidth && trimmed.length > 4) {
          trimmed = trimmed.slice(0, -1);
        }
        ctx.fillText(trimmed.length < rest.length ? `${trimmed}...` : trimmed, x, currY);
        return;
      }
    } else {
      line = testLine;
    }
  }
  if (line) ctx.fillText(line, x, currY);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function pickIndianEnglishVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  // Strictly avoid en-GB / British / UK accents per user preference
  const nonUkVoices = voices.filter((v) => {
    const lang = v.lang.toLowerCase();
    const name = v.name.toLowerCase();
    return !lang.includes('gb') && !name.includes('british') && !name.includes('uk');
  });

  // 1. Exact en-IN Indian English voices
  const exactIn = nonUkVoices.find(
    (v) =>
      v.lang.toLowerCase() === 'en-in' ||
      v.lang.toLowerCase().startsWith('en-in') ||
      v.name.toLowerCase().includes('india') ||
      v.name.toLowerCase().includes('indian') ||
      /heera|ravi|neerja|prabhat|veena|aditi|raveena|kajal/i.test(v.name)
  );
  if (exactIn) return exactIn;

  // 2. Neutral/English voice (never UK)
  const neutralEn = nonUkVoices.find((v) => v.lang.toLowerCase().startsWith('en'));
  return neutralEn || nonUkVoices[0] || null;
}

export const LearnAboutView: React.FC<LearnAboutViewProps> = ({ onBack }) => {
  const [activeSubTab, setActiveSubTab] = useState<'video' | 'translate'>('video');

  // Video Walkthrough state
  const [scenes, setScenes] = useState<VideoScene[]>(DEFAULT_VIDEO_SCENES);
  const [sceneIdx, setSceneIdx] = useState<number>(0);
  const [isVideoPlaying, setIsVideoPlaying] = useState<boolean>(false);
  const [aspectMode, setAspectMode] = useState<'16:9' | '9:16'>('16:9');
  const [sceneProgress, setSceneProgress] = useState<number>(0);
  const [selectedVoice, setSelectedVoice] = useState<'Kore' | 'Zephyr' | 'Puck'>('Kore');
  const [voiceEngineLabel, setVoiceEngineLabel] = useState<string>(
    'Smooth Indian English (en-IN)'
  );
  const [customPrompt, setCustomPrompt] = useState<string>('');
  const [isGeneratingScript, setIsGeneratingScript] = useState<boolean>(false);
  const [scriptNotice, setScriptNotice] = useState<string | null>(null);
  const [isExportingVideo, setIsExportingVideo] = useState<boolean>(false);

  // Full 16-Section Text Voice Guide state
  const [speechSupported] = useState<boolean>(
    () => typeof window !== 'undefined' && 'speechSynthesis' in window
  );
  const [playbackState, setPlaybackState] = useState<'idle' | 'playing' | 'paused'>('idle');
  const [activeSectionIndex, setActiveSectionIndex] = useState<number>(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioElemRef = useRef<HTMLAudioElement | null>(null);
  const ttsCacheRef = useRef<Map<string, string>>(new Map());
  const videoRunIdRef = useRef<number>(0);
  const textRunIdRef = useRef<number>(0);
  const animFrameRef = useRef<number>(0);
  const isPlayingRef = useRef<boolean>(false);
  const sceneIdxRef = useRef<number>(0);
  const sceneStartMsRef = useRef<number>(Date.now());

  useEffect(() => {
    isPlayingRef.current = isVideoPlaying;
  }, [isVideoPlaying]);

  useEffect(() => {
    sceneIdxRef.current = sceneIdx;
    sceneStartMsRef.current = Date.now();
    setSceneProgress(0);
  }, [sceneIdx]);

  // Pre-warm speechSynthesis voice list for Indian English fallback
  useEffect(() => {
    if (!speechSupported) return;
    window.speechSynthesis.getVoices();
    const handler = () => {
      window.speechSynthesis.getVoices();
    };
    window.speechSynthesis.onvoiceschanged = handler;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, [speechSupported]);

  const stopAllNarration = () => {
    videoRunIdRef.current += 1;
    textRunIdRef.current += 1;
    if (audioElemRef.current) {
      audioElemRef.current.pause();
      audioElemRef.current.currentTime = 0;
      audioElemRef.current = null;
    }
    if (speechSupported) {
      window.speechSynthesis.cancel();
    }
    setIsVideoPlaying(false);
    setPlaybackState('idle');
  };

  useEffect(() => {
    return () => {
      stopAllNarration();
      cancelAnimationFrame(animFrameRef.current);
      ttsCacheRef.current.forEach((url) => URL.revokeObjectURL(url));
      ttsCacheRef.current.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Smooth Indian English Voice Narrator (Gemini en-IN TTS -> smooth en-IN browser voice fallback)
  const speakSmoothIndianEnglish = async (
    text: string,
    runId: number,
    refToCheck: React.MutableRefObject<number>,
    onComplete: () => void
  ) => {
    const cacheKey = `${selectedVoice}:${text}`;
    let audioUrl = ttsCacheRef.current.get(cacheKey);

    if (!audioUrl) {
      try {
        const resp = await fetch('/api/tts/narrate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, voice: selectedVoice }),
        });
        if (resp.ok) {
          const data = (await resp.json()) as {
            ok?: boolean;
            audioBase64?: string;
            mimeType?: string;
          };
          if (data.ok && data.audioBase64) {
            const binary = atob(data.audioBase64);
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i++) {
              bytes[i] = binary.charCodeAt(i);
            }
            const blob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
            audioUrl = URL.createObjectURL(blob);
            ttsCacheRef.current.set(cacheKey, audioUrl);
            setVoiceEngineLabel(`Gemini Indian English Voice (${selectedVoice} · en-IN)`);
          }
        }
      } catch {
        // Fall through smoothly to device Indian English voice
      }
    } else {
      setVoiceEngineLabel(`Gemini Indian English Voice (${selectedVoice} · en-IN)`);
    }

    if (runId !== refToCheck.current) return;

    if (audioUrl) {
      const audio = new Audio(audioUrl);
      audioElemRef.current = audio;
      audio.onended = () => {
        if (runId === refToCheck.current) onComplete();
      };
      audio.onerror = () => {
        if (runId === refToCheck.current) onComplete();
      };
      try {
        await audio.play();
        return;
      } catch {
        // Browser autoplay blocked or audio error -> fallback to speechSynthesis
      }
    }

    // Fallback: Smooth device Indian English (never UK)
    if (!speechSupported) {
      setTimeout(() => {
        if (runId === refToCheck.current) onComplete();
      }, 6500);
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const inVoice = pickIndianEnglishVoice();
    if (inVoice) {
      utterance.voice = inVoice;
    }
    utterance.lang = 'en-IN';
    utterance.rate = 0.94;
    utterance.pitch = 1.02;
    setVoiceEngineLabel(
      inVoice
        ? `Device Indian English (${inVoice.name.slice(0, 24)} · en-IN)`
        : 'Device Indian English (en-IN · Fallback)'
    );

    utterance.onend = () => {
      if (runId === refToCheck.current) onComplete();
    };
    utterance.onerror = () => {
      if (runId === refToCheck.current) onComplete();
    };
    window.speechSynthesis.speak(utterance);
  };

  // Play Video Walkthrough from a scene index
  const playVideoFromScene = (startIdx: number) => {
    stopAllNarration();
    const runId = ++videoRunIdRef.current;

    const advance = (idx: number) => {
      if (runId !== videoRunIdRef.current) return;
      if (idx >= scenes.length) {
        setIsVideoPlaying(false);
        setSceneIdx(0);
        return;
      }
      setSceneIdx(idx);
      setIsVideoPlaying(true);
      const sc = scenes[idx];
      void speakSmoothIndianEnglish(sc.narration, runId, videoRunIdRef, () => {
        if (runId === videoRunIdRef.current) {
          advance(idx + 1);
        }
      });
    };

    advance(startIdx);
  };

  const pauseVideo = () => {
    videoRunIdRef.current += 1;
    if (audioElemRef.current) {
      audioElemRef.current.pause();
    }
    if (speechSupported) {
      window.speechSynthesis.cancel();
    }
    setIsVideoPlaying(false);
  };

  // Generate Custom Spotlight Video Script via Gemini
  const handleGenerateCustomVideo = async (topicOverride?: string) => {
    const queryFocus = (topicOverride ?? customPrompt).trim();
    if (!queryFocus) return;
    setIsGeneratingScript(true);
    setScriptNotice(null);

    try {
      const resp = await fetch('/api/gemini/walkthrough-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ focus: queryFocus }),
      });
      const data = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        scenes?: Array<{ title: string; badge: string; narration: string; highlights: string[] }>;
      } | null;

      if (!resp.ok || !data?.ok || !data.scenes?.length) {
        const lowerFocus = queryFocus.toLowerCase();
        const filtered = DEFAULT_VIDEO_SCENES.filter(
          (s) =>
            s.title.toLowerCase().includes(lowerFocus) ||
            s.narration.toLowerCase().includes(lowerFocus) ||
            s.highlights.some((h) => h.toLowerCase().includes(lowerFocus))
        );
        const fallbackScenes = filtered.length > 0 ? filtered : DEFAULT_VIDEO_SCENES;
        setScenes(fallbackScenes);
        setSceneIdx(0);
        setScriptNotice(
          `${data?.error || 'Live Gemini script API unavailable.'} Showing curated Indian English walkthrough scenes matching "${queryFocus}".`
        );
        return;
      }

      const kinds: VideoScene['sceneKind'][] = ['classrooms', 'assignments', 'syllabus', 'ai'];
      const accents = ['#4f46e5', '#0284c7', '#059669', '#7c3aed'];
      const softs = ['#eef2ff', '#e0f2fe', '#ecfdf5', '#f3e8ff'];

      const mapped: VideoScene[] = data.scenes.map((sc, i) => ({
        id: `custom-${Date.now()}-${i}`,
        badge: sc.badge || `0${i + 1} · Spotlight`,
        title: sc.title,
        narration: sc.narration,
        highlights: (sc.highlights || []).slice(0, 3),
        accent: accents[i % accents.length],
        accentSoft: softs[i % softs.length],
        sceneKind: kinds[i % kinds.length],
      }));
      setScenes(mapped);
      setSceneIdx(0);
      setScriptNotice(`Generated custom ${mapped.length}-scene Indian English video guide.`);
      playVideoFromScene(0);
    } finally {
      setIsGeneratingScript(false);
    }
  };

  // Export animated video (.webm) directly from Canvas
  const handleDownloadVideo = async () => {
    const canvas = canvasRef.current;
    if (!canvas || typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
      setScriptNotice('Direct .webm video recording is not supported in this browser.');
      return;
    }

    setIsExportingVideo(true);
    setScriptNotice('Rendering animated Dhronisync4 walkthrough video (.webm)...');
    stopAllNarration();

    try {
      const stream = canvas.captureStream(30);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const recorder = new MediaRecorder(stream, { mimeType });
      const chunks: BlobPart[] = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      const donePromise = new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
      });

      recorder.start();
      setIsVideoPlaying(true);

      const perSceneMs = 2400;
      for (let i = 0; i < scenes.length; i++) {
        setSceneIdx(i);
        await new Promise((r) => setTimeout(r, perSceneMs));
      }

      recorder.stop();
      setIsVideoPlaying(false);
      await donePromise;

      const blob = new Blob(chunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `dhronisync4-guide-${aspectMode.replace(':', 'x')}.webm`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      setScriptNotice('Walkthrough video exported as .webm!');
    } catch (err) {
      setScriptNotice(err instanceof Error ? err.message : 'Could not export walkthrough video.');
    } finally {
      setIsExportingVideo(false);
    }
  };

  // Live 60fps Canvas Renderer for the Feature Video Showcase
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = aspectMode === '16:9' ? 1280 : 720;
    const height = aspectMode === '16:9' ? 720 : 1280;
    canvas.width = width;
    canvas.height = height;

    const logoImg = new Image();
    logoImg.src = '/assets/aistudio/image_b7e98fa1.png';

    const renderFrame = () => {
      const currentScene = scenes[sceneIdxRef.current] || scenes[0];
      const elapsedSec = (Date.now() - sceneStartMsRef.current) / 1000;
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 2.4);

      if (isPlayingRef.current) {
        const approxDuration = Math.max(6, currentScene.narration.split(' ').length * 0.42);
        setSceneProgress(Math.min(100, Math.round((elapsedSec / approxDuration) * 100)));
      }

      // Clean gradient background
      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, '#0f172a');
      grad.addColorStop(0.55, '#1e1b4b');
      grad.addColorStop(1, '#0f172a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // Subtle glowing orb
      const orbGrad = ctx.createRadialGradient(
        width * 0.78,
        height * 0.25,
        20,
        width * 0.78,
        height * 0.25,
        width * 0.45
      );
      orbGrad.addColorStop(0, `${currentScene.accent}44`);
      orbGrad.addColorStop(1, 'transparent');
      ctx.fillStyle = orbGrad;
      ctx.fillRect(0, 0, width, height);

      const pad = aspectMode === '16:9' ? 64 : 44;

      // Top brand bar with official logo
      let textStartX = pad;
      if (logoImg.complete && logoImg.naturalWidth > 0) {
        ctx.save();
        drawRoundedRect(ctx, pad, pad - 10, 56, 56, 12);
        ctx.clip();
        ctx.fillStyle = '#f7f6f2';
        ctx.fillRect(pad, pad - 10, 56, 56);
        ctx.drawImage(logoImg, pad, pad - 10, 56, 56);
        ctx.restore();
        textStartX = pad + 72;
      }

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
      ctx.fillText('Dhronisync4', textStartX, pad + 18);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 18px system-ui, -apple-system, sans-serif';
      ctx.fillText('AIT Chikkamagaluru · Smart Campus Guide', textStartX, pad + 46);

      // Scene badge
      ctx.fillStyle = currentScene.accent;
      drawRoundedRect(ctx, width - pad - 240, pad - 6, 240, 40, 12);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 17px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(currentScene.badge, width - pad - 120, pad + 20);
      ctx.textAlign = 'left';

      // Layout coordinates (left copy + right animated UI card in 16:9; stacked in 9:16)
      const isWide = aspectMode === '16:9';
      const cardX = isWide ? width * 0.52 : pad;
      const cardY = isWide ? 150 : 390;
      const cardW = isWide ? width * 0.43 : width - pad * 2;
      const cardH = isWide ? 390 : 470;
      const copyW = isWide ? width * 0.42 : width - pad * 2;

      // Title & Highlights
      ctx.fillStyle = '#f8fafc';
      ctx.font = isWide
        ? 'bold 42px system-ui, -apple-system, sans-serif'
        : 'bold 34px system-ui, -apple-system, sans-serif';
      wrapCanvasText(ctx, currentScene.title, pad, 195, copyW, isWide ? 52 : 42, 3);

      // Highlight rows
      const hlStartY = isWide ? 375 : 310;
      currentScene.highlights.slice(0, 3).forEach((hl, i) => {
        const y = hlStartY + i * (isWide ? 48 : 26);
        if (isWide) {
          ctx.fillStyle = 'rgba(255,255,255,0.08)';
          drawRoundedRect(ctx, pad, y - 26, copyW * 0.88, 38, 10);
          ctx.fill();
          ctx.fillStyle = '#34d399';
          ctx.beginPath();
          ctx.arc(pad + 18, y - 7, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#e2e8f0';
          ctx.font = '600 19px system-ui, -apple-system, sans-serif';
          ctx.fillText(hl, pad + 34, y - 1);
        }
      });

      // Right / Lower Animated Feature Card
      ctx.fillStyle = '#ffffff';
      drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 24);
      ctx.fill();

      // Card Header Strip
      ctx.fillStyle = currentScene.accentSoft;
      drawRoundedRect(ctx, cardX + 16, cardY + 16, cardW - 32, 54, 14);
      ctx.fill();
      ctx.fillStyle = currentScene.accent;
      ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
      ctx.fillText(currentScene.badge, cardX + 34, cardY + 50);

      // Scene-specific animated UI preview inside the card
      const innerX = cardX + 24;
      const innerY = cardY + 96;
      const innerW = cardW - 48;

      if (currentScene.sceneKind === 'syllabus') {
        const items = [
          { label: 'M1 · Calculus & Polar Curves', done: true },
          { label: 'M2 · Matrices & Eigenvalues', done: true },
          { label: 'M3 · Partial Differentiation', done: pulse > 0.35 },
          { label: 'M4 · Vector Calculus', done: false },
        ];
        items.forEach((it, idx) => {
          const ry = innerY + idx * 62;
          ctx.fillStyle = it.done ? '#ecfdf5' : '#f8fafc';
          drawRoundedRect(ctx, innerX, ry, innerW, 50, 12);
          ctx.fill();
          ctx.fillStyle = it.done ? '#10b981' : '#cbd5e1';
          ctx.beginPath();
          ctx.arc(innerX + 24, ry + 25, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = it.done ? '#065f46' : '#334155';
          ctx.font = '600 17px system-ui, -apple-system, sans-serif';
          ctx.fillText(it.label, innerX + 46, ry + 31);
        });
      } else if (currentScene.sceneKind === 'revision') {
        const days = ['Day 1', 'Day 3', 'Day 7', 'Day 14', 'Day 30'];
        days.forEach((d, idx) => {
          const ry = innerY + idx * 52;
          ctx.fillStyle = '#fffbeb';
          drawRoundedRect(ctx, innerX, ry, innerW, 42, 10);
          ctx.fill();
          ctx.fillStyle = '#d97706';
          ctx.font = 'bold 16px system-ui, -apple-system, sans-serif';
          ctx.fillText(d, innerX + 16, ry + 26);
          ctx.fillStyle = '#334155';
          ctx.font = '500 16px system-ui, -apple-system, sans-serif';
          ctx.fillText(`Spaced Revision Checkpoint #${idx + 1}`, innerX + 95, ry + 26);
        });
      } else if (currentScene.sceneKind === 'classrooms' || currentScene.sceneKind === 'assignments') {
        ctx.fillStyle = '#f8fafc';
        drawRoundedRect(ctx, innerX, innerY, innerW, 74, 14);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
        ctx.fillText(
          currentScene.sceneKind === 'classrooms'
            ? 'Join Code: AIML25-CSE'
            : 'Lab Assignment #2 · Due Friday',
          innerX + 20,
          innerY + 32
        );
        ctx.fillStyle = '#64748b';
        ctx.font = '500 16px system-ui, -apple-system, sans-serif';
        ctx.fillText(
          currentScene.sceneKind === 'classrooms'
            ? 'Live Announcements · Materials · Teaching Log'
            : 'Submitted · Teacher Graded: 24 / 25',
          innerX + 20,
          innerY + 58
        );

        // Animated progress bar
        ctx.fillStyle = '#e2e8f0';
        drawRoundedRect(ctx, innerX, innerY + 104, innerW, 18, 9);
        ctx.fill();
        ctx.fillStyle = currentScene.accent;
        drawRoundedRect(ctx, innerX, innerY + 104, innerW * (0.45 + 0.45 * pulse), 18, 9);
        ctx.fill();

        ctx.fillStyle = '#334155';
        ctx.font = '600 17px system-ui, -apple-system, sans-serif';
        ctx.fillText('Real-Time Sync Active for Class Members', innerX, innerY + 160);
      } else {
        // Hero / Timetable / AI / Sync clean feature blocks
        currentScene.highlights.forEach((hl, idx) => {
          const ry = innerY + idx * 78;
          ctx.fillStyle = idx === 0 ? currentScene.accentSoft : '#f8fafc';
          drawRoundedRect(ctx, innerX, ry, innerW, 62, 14);
          ctx.fill();
          ctx.fillStyle = currentScene.accent;
          ctx.beginPath();
          ctx.arc(innerX + 24, ry + 31, 9 + pulse * 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#0f172a';
          ctx.font = 'bold 18px system-ui, -apple-system, sans-serif';
          ctx.fillText(hl, innerX + 46, ry + 37);
        });
      }

      // Bottom Subtitle Box (Indian English narration captions)
      const subY = height - 135;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      drawRoundedRect(ctx, pad, subY, width - pad * 2, 98, 16);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.font = isWide
        ? '500 20px system-ui, -apple-system, sans-serif'
        : '500 18px system-ui, -apple-system, sans-serif';
      wrapCanvasText(ctx, currentScene.narration, pad + 22, subY + 34, width - pad * 2 - 44, 28, 3);

      animFrameRef.current = requestAnimationFrame(renderFrame);
    };

    animFrameRef.current = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(animFrameRef.current);
  }, [scenes, aspectMode]);

  // 16-section Guide Voice Controls (also using Indian English en-IN)
  const speakGuideFromIndex = (startIndex: number) => {
    stopAllNarration();
    const runId = ++textRunIdRef.current;

    const speakStep = (idx: number) => {
      if (runId !== textRunIdRef.current) return;
      if (idx >= GUIDE_SECTIONS.length) {
        setPlaybackState('idle');
        setActiveSectionIndex(0);
        return;
      }

      setActiveSectionIndex(idx);
      setPlaybackState('playing');
      const sec = GUIDE_SECTIONS[idx];
      void speakSmoothIndianEnglish(
        `${sec.title}. ${sec.body}`,
        runId,
        textRunIdRef,
        () => {
          if (runId === textRunIdRef.current) {
            speakStep(idx + 1);
          }
        }
      );
    };

    speakStep(startIndex);
  };

  const handleGuidePlay = () => {
    if (playbackState === 'paused') {
      if (audioElemRef.current) {
        void audioElemRef.current.play();
        setPlaybackState('playing');
        return;
      }
      if (speechSupported) {
        window.speechSynthesis.resume();
        setPlaybackState('playing');
        return;
      }
    }
    speakGuideFromIndex(activeSectionIndex);
  };

  const handleGuidePause = () => {
    if (playbackState !== 'playing') return;
    if (audioElemRef.current && !audioElemRef.current.paused) {
      audioElemRef.current.pause();
    }
    if (speechSupported) {
      window.speechSynthesis.pause();
    }
    setPlaybackState('paused');
  };

  const activeScene = scenes[sceneIdx] || scenes[0];

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Top Header + Mode Tabs */}
      <div className="bg-white border border-slate-200/80 rounded-[28px] p-5 sm:p-8 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-[#f7f6f2] border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
              <img
                src="/assets/aistudio/image_b7e98fa1.png"
                alt="Dhronisync4 Logo"
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <div className="flex items-center space-x-2 text-xs font-bold uppercase tracking-wider text-indigo-600">
                <Info className="w-4 h-4" />
                <span>Interactive Video & Indian English Voice Guide</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mt-1">
                What&apos;s in Dhronisync4?
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                Watch a narrated feature walkthrough in smooth Indian English (en-IN) or translate spoken study guides live.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              stopAllNarration();
              onBack();
            }}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center space-x-1.5 cursor-pointer self-start"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Workspace</span>
          </button>
        </div>

        {/* Sub-view Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex bg-slate-100 p-1 rounded-2xl border border-slate-200">
            <button
              type="button"
              onClick={() => setActiveSubTab('video')}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer ${
                activeSubTab === 'video' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              <span>Video & Voice Walkthrough</span>
            </button>
            <button
              type="button"
              onClick={() => {
                stopAllNarration();
                setActiveSubTab('translate');
              }}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer ${
                activeSubTab === 'translate' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              <Languages className="w-3.5 h-3.5" />
              <span>Live Voice Translator</span>
            </button>
          </div>

          <div className="flex items-center space-x-2 text-xs">
            <span className="font-semibold text-slate-500">Indian English Voice:</span>
            <select
              value={selectedVoice}
              onChange={(e) => setSelectedVoice(e.target.value as 'Kore' | 'Zephyr' | 'Puck')}
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-slate-800 font-semibold text-xs"
            >
              <option value="Kore">Kore (Warm Mentor)</option>
              <option value="Zephyr">Zephyr (Smooth & Calm)</option>
              <option value="Puck">Puck (Bright & Friendly)</option>
            </select>
          </div>
        </div>
      </div>

      {activeSubTab === 'translate' ? (
        <LiveTranslatorPanel />
      ) : (
        <>
          {/* Interactive Feature Video Showcase Player */}
          <div className="bg-white border border-slate-200/80 rounded-[28px] p-5 sm:p-7 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center space-x-2">
                  <Film className="w-4 h-4 text-indigo-600" />
                  <span>Feature Walkthrough Video Showcase</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">{voiceEngineLabel}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAspectMode((m) => (m === '16:9' ? '9:16' : '16:9'))}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center space-x-1.5 cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Ratio: {aspectMode}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadVideo}
                  disabled={isExportingVideo}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{isExportingVideo ? 'Exporting...' : 'Download Video (.webm)'}</span>
                </button>
              </div>
            </div>

            {/* Canvas Video Screen */}
            <div className="flex justify-center bg-slate-950 rounded-2xl p-2 sm:p-3 overflow-hidden">
              <canvas
                ref={canvasRef}
                className={`rounded-xl shadow-lg ${
                  aspectMode === '16:9' ? 'w-full max-w-4xl aspect-video' : 'w-full max-w-xs aspect-[9/16]'
                }`}
              />
            </div>

            {/* Playback & Scene Scrubber */}
            <div className="space-y-3">
              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-indigo-600 transition-all duration-300"
                  style={{
                    width: `${Math.max(
                      8,
                      Math.round(((sceneIdx + sceneProgress / 100) / scenes.length) * 100)
                    )}%`,
                  }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {!isVideoPlaying ? (
                    <button
                      type="button"
                      onClick={() => playVideoFromScene(sceneIdx)}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Play Video Guide</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={pauseVideo}
                      className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
                    >
                      <Pause className="w-3.5 h-3.5" />
                      <span>Pause</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => playVideoFromScene(0)}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restart</span>
                  </button>

                  <button
                    type="button"
                    onClick={stopAllNarration}
                    className="px-3.5 py-2 rounded-xl bg-white border border-rose-200 hover:bg-rose-50 text-rose-700 text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5" />
                    <span>Stop</span>
                  </button>
                </div>

                <div className="flex items-center space-x-2 text-xs">
                  <button
                    type="button"
                    disabled={sceneIdx <= 0}
                    onClick={() => {
                      const prev = Math.max(0, sceneIdx - 1);
                      setSceneIdx(prev);
                      if (isVideoPlaying) playVideoFromScene(prev);
                    }}
                    className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="font-bold text-slate-700">
                    Scene {sceneIdx + 1} / {scenes.length}
                  </span>
                  <button
                    type="button"
                    disabled={sceneIdx >= scenes.length - 1}
                    onClick={() => {
                      const next = Math.min(scenes.length - 1, sceneIdx + 1);
                      setSceneIdx(next);
                      if (isVideoPlaying) playVideoFromScene(next);
                    }}
                    className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Scene Selector Strip */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {scenes.map((sc, idx) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => {
                      setSceneIdx(idx);
                      if (isVideoPlaying) playVideoFromScene(idx);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer border ${
                      sceneIdx === idx
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {sc.badge}
                  </button>
                ))}
              </div>
            </div>

            {/* Custom Spotlight Generator */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  placeholder="Ask for a custom video tour (e.g., How do assignments & grading work?)"
                  className="flex-1 bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-900"
                />
                <button
                  type="button"
                  onClick={() => handleGenerateCustomVideo()}
                  disabled={isGeneratingScript || !customPrompt.trim()}
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center space-x-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{isGeneratingScript ? 'Generating...' : 'Generate Video Spotlight'}</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="font-semibold text-slate-500">Quick tours:</span>
                {['Classrooms & Assignments', 'VTU Syllabus & Revision', 'Cloud Save & Privacy'].map(
                  (preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setCustomPrompt(preset);
                        void handleGenerateCustomVideo(preset);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-indigo-300 text-slate-700 font-semibold cursor-pointer"
                    >
                      {preset}
                    </button>
                  )
                )}
                {scenes !== DEFAULT_VIDEO_SCENES && (
                  <button
                    type="button"
                    onClick={() => {
                      setScenes(DEFAULT_VIDEO_SCENES);
                      setSceneIdx(0);
                      setScriptNotice(null);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-bold cursor-pointer"
                  >
                    Restore Full 8-Feature Tour
                  </button>
                )}
              </div>

              {scriptNotice && (
                <p className="text-xs text-indigo-700 font-medium flex items-center space-x-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{scriptNotice}</span>
                </p>
              )}
            </div>
          </div>

          {/* Full 16-Section Voice Narration Controls + Cards */}
          <div className="bg-white border border-slate-200/80 rounded-[28px] p-5 sm:p-7 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center space-x-2 text-xs font-bold text-slate-900">
                <Volume2 className="w-4 h-4 text-indigo-600" />
                <span>Complete 16-Section Audio Guide (Smooth Indian English · en-IN)</span>
              </div>
              <span className="text-xs font-semibold text-indigo-700">
                {playbackState === 'playing'
                  ? `Narrating Section ${activeSectionIndex + 1} of ${GUIDE_SECTIONS.length}`
                  : playbackState === 'paused'
                  ? `Paused on Section ${activeSectionIndex + 1} of ${GUIDE_SECTIONS.length}`
                  : `Currently viewing: ${activeScene.title}`}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleGuidePlay}
                disabled={playbackState === 'playing'}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{playbackState === 'paused' ? 'Resume' : 'Play Full Audio Guide'}</span>
              </button>

              <button
                type="button"
                onClick={handleGuidePause}
                disabled={playbackState !== 'playing'}
                className="px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-50 text-slate-800 text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5" />
                <span>Pause</span>
              </button>

              <button
                type="button"
                onClick={stopAllNarration}
                disabled={playbackState === 'idle'}
                className="px-4 py-2 rounded-xl bg-white border border-rose-200 hover:bg-rose-50 disabled:opacity-50 text-rose-700 text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" />
                <span>Stop</span>
              </button>

              <button
                type="button"
                onClick={() => speakGuideFromIndex(0)}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Listen Again</span>
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {GUIDE_SECTIONS.map((sec, index) => {
              const isCurrent = playbackState !== 'idle' && activeSectionIndex === index;
              return (
                <div
                  key={sec.id}
                  onClick={() => {
                    setActiveSectionIndex(index);
                    if (playbackState !== 'idle') {
                      speakGuideFromIndex(index);
                    }
                  }}
                  className={`rounded-[24px] p-5 sm:p-6 border transition-all cursor-pointer ${
                    isCurrent
                      ? 'bg-indigo-50 border-indigo-300 shadow-sm'
                      : 'bg-white border-slate-200/80 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm sm:text-base font-bold text-slate-900 flex items-center space-x-2">
                      <BookOpen className="w-4 h-4 text-indigo-600 shrink-0" />
                      <span>{sec.title}</span>
                    </h2>
                    {isCurrent && (
                      <span className="text-[11px] font-bold text-indigo-700 shrink-0">
                        Now Speaking
                      </span>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 mt-2 leading-relaxed">{sec.body}</p>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};
