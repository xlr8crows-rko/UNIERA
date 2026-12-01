import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Coffee,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { StudySession, Subject } from '../types/academic';
import { ACCENT_STYLES, formatReadableDate, getTodayISO } from '../utils/formatting';

interface FocusStudyViewProps {
  semesterName: string;
  subjects: Subject[];
  sessions: StudySession[];
  onAddSession: (session: Omit<StudySession, 'id' | 'semesterId'>) => void;
  onDeleteSession: (id: string) => void;
}

type StudyMethodId = 'pomodoro' | '52-17' | 'deep' | 'custom' | 'stopwatch';

interface StudyMethodConfig {
  id: StudyMethodId;
  label: string;
  focusMinutes: number;
  breakMinutes: number;
  isStopwatch?: boolean;
}

const STUDY_METHODS: StudyMethodConfig[] = [
  { id: 'pomodoro', label: 'Pomodoro (25/5)', focusMinutes: 25, breakMinutes: 5 },
  { id: 'deep', label: 'Deep Focus (50/10)', focusMinutes: 50, breakMinutes: 10 },
  { id: '52-17', label: '52/17 Rule', focusMinutes: 52, breakMinutes: 17 },
  { id: 'custom', label: 'Custom Timer', focusMinutes: 30, breakMinutes: 5 },
  { id: 'stopwatch', label: 'Flowtime Stopwatch', focusMinutes: 0, breakMinutes: 0, isStopwatch: true },
];

function getSessionSeconds(s: StudySession): number {
  if (typeof s.durationSeconds === 'number' && s.durationSeconds >= 0) {
    return Math.round(s.durationSeconds);
  }
  return Math.round((s.durationMinutes ?? 0) * 60);
}

function formatDurationCompact(totalSeconds: number): string {
  const secs = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  if (m > 0) return s > 0 && m < 10 ? `${m}m ${s}s` : `${m}m`;
  return `${s}s`;
}

function playGentleChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(659.25, ctx.currentTime + 0.25);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.6);
  } catch {
    // ignore audio errors
  }
}

export const FocusStudyView: React.FC<FocusStudyViewProps> = ({
  semesterName,
  subjects,
  sessions,
  onAddSession,
  onDeleteSession,
}) => {
  const [selectedSubjectId, setSelectedSubjectId] = useState(subjects[0]?.id ?? '');
  const [methodId, setMethodId] = useState<StudyMethodId>('pomodoro');
  const [phase, setPhase] = useState<'focus' | 'break'>('focus');
  const [customFocusMins, setCustomFocusMins] = useState(30);
  const [customBreakMins, setCustomBreakMins] = useState(5);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [sessionTopic, setSessionTopic] = useState('');

  // Exact wall-clock timer state (seconds)
  const [displaySeconds, setDisplaySeconds] = useState(25 * 60);
  const [isRunning, setIsRunning] = useState(false);

  // Refs to guarantee accurate real-time elapsed seconds without React StrictMode double-logging
  const startEpochRef = useRef<number | null>(null);
  const baseElapsedRef = useRef<number>(0); // seconds already elapsed before current resume
  const completedRef = useRef<boolean>(false);

  // Manual log state
  const [manualMins, setManualMins] = useState(45);
  const [manualTopic, setManualTopic] = useState('');
  const [manualDate, setManualDate] = useState(getTodayISO());

  const effectiveSubjectId = subjects.some((s) => s.id === selectedSubjectId)
    ? selectedSubjectId
    : subjects[0]?.id ?? '';

  const activeMethod = STUDY_METHODS.find((m) => m.id === methodId) ?? STUDY_METHODS[0];
  const isStopwatch = Boolean(activeMethod.isStopwatch);

  const targetSecondsForCurrentPhase = useMemo(() => {
    if (isStopwatch) return 0;
    if (methodId === 'custom') {
      return (phase === 'focus' ? customFocusMins : customBreakMins) * 60;
    }
    return (phase === 'focus' ? activeMethod.focusMinutes : activeMethod.breakMinutes) * 60;
  }, [isStopwatch, methodId, phase, customFocusMins, customBreakMins, activeMethod]);

  const onAddSessionRef = useRef(onAddSession);
  onAddSessionRef.current = onAddSession;
  const sessionTopicRef = useRef(sessionTopic);
  sessionTopicRef.current = sessionTopic;
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const activeMethodRef = useRef(activeMethod);
  activeMethodRef.current = activeMethod;
  const effectiveSubjectIdRef = useRef(effectiveSubjectId);
  effectiveSubjectIdRef.current = effectiveSubjectId;

  // Accurate wall-clock ticker (1s = 1 real second, never 1s = 1m)
  useEffect(() => {
    if (!isRunning) return;
    if (startEpochRef.current === null) {
      startEpochRef.current = Date.now();
    }
    completedRef.current = false;

    const tick = () => {
      const now = Date.now();
      const runningDeltaSec = Math.floor((now - (startEpochRef.current ?? now)) / 1000);
      const totalElapsedSec = baseElapsedRef.current + runningDeltaSec;

      if (isStopwatch) {
        setDisplaySeconds(totalElapsedSec);
        return;
      }

      const remaining = Math.max(0, targetSecondsForCurrentPhase - totalElapsedSec);
      setDisplaySeconds(remaining);

      if (remaining === 0 && !completedRef.current) {
        completedRef.current = true;
        setIsRunning(false);
        startEpochRef.current = null;
        baseElapsedRef.current = 0;

        if (soundEnabledRef.current) playGentleChime();

        const currentMethod = activeMethodRef.current;
        const currentSubjectId = effectiveSubjectIdRef.current;

        if (phase === 'focus' && currentSubjectId && targetSecondsForCurrentPhase > 0) {
          onAddSessionRef.current({
            subjectId: currentSubjectId,
            date: getTodayISO(),
            durationSeconds: targetSecondsForCurrentPhase,
            durationMinutes: Number((targetSecondsForCurrentPhase / 60).toFixed(2)),
            method: currentMethod.label,
            topic: sessionTopicRef.current.trim() || `${currentMethod.label} session`,
          });
          // Automatically queue break phase
          const nextBreakSecs =
            (methodId === 'custom' ? customBreakMins : currentMethod.breakMinutes) * 60;
          if (nextBreakSecs > 0) {
            setPhase('break');
            setDisplaySeconds(nextBreakSecs);
          } else {
            setDisplaySeconds(targetSecondsForCurrentPhase);
          }
        } else if (phase === 'break') {
          setPhase('focus');
          const nextFocusSecs =
            (methodId === 'custom' ? customFocusMins : currentMethod.focusMinutes) * 60;
          setDisplaySeconds(nextFocusSecs);
        }
      }
    };

    tick();
    const interval = window.setInterval(tick, 250);
    return () => window.clearInterval(interval);
  }, [
    isRunning,
    isStopwatch,
    targetSecondsForCurrentPhase,
    phase,
    methodId,
    customFocusMins,
    customBreakMins,
  ]);

  const handlePauseToggle = () => {
    if (isRunning) {
      // Pause: bank elapsed real seconds
      if (startEpochRef.current !== null) {
        const deltaSec = Math.floor((Date.now() - startEpochRef.current) / 1000);
        baseElapsedRef.current += deltaSec;
        startEpochRef.current = null;
      }
      setIsRunning(false);
    } else {
      startEpochRef.current = Date.now();
      setIsRunning(true);
    }
  };

  const resetTimerState = (nextMethodId: StudyMethodId, nextPhase: 'focus' | 'break', focusM?: number, breakM?: number) => {
    setIsRunning(false);
    startEpochRef.current = null;
    baseElapsedRef.current = 0;
    completedRef.current = false;
    const m = STUDY_METHODS.find((x) => x.id === nextMethodId) ?? STUDY_METHODS[0];
    if (m.isStopwatch) {
      setDisplaySeconds(0);
      return;
    }
    const mins =
      nextMethodId === 'custom'
        ? nextPhase === 'focus'
          ? focusM ?? customFocusMins
          : breakM ?? customBreakMins
        : nextPhase === 'focus'
        ? m.focusMinutes
        : m.breakMinutes;
    setDisplaySeconds(mins * 60);
  };

  const handleSelectMethod = (id: StudyMethodId) => {
    setMethodId(id);
    setPhase('focus');
    resetTimerState(id, 'focus');
  };

  const getElapsedSecondsNow = (): number => {
    const runningDelta =
      isRunning && startEpochRef.current !== null
        ? Math.floor((Date.now() - startEpochRef.current) / 1000)
        : 0;
    return baseElapsedRef.current + runningDelta;
  };

  const handleLogElapsedNow = () => {
    const elapsedSec = getElapsedSecondsNow();
    if (elapsedSec < 1 || !effectiveSubjectId) return;

    onAddSession({
      subjectId: effectiveSubjectId,
      date: getTodayISO(),
      durationSeconds: elapsedSec,
      durationMinutes: Number((elapsedSec / 60).toFixed(2)),
      method: activeMethod.label,
      topic: sessionTopic.trim() || `${activeMethod.label} session`,
    });
    setSessionTopic('');
    resetTimerState(methodId, 'focus');
    setPhase('focus');
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveSubjectId || manualMins <= 0) return;
    onAddSession({
      subjectId: effectiveSubjectId,
      date: manualDate,
      durationMinutes: manualMins,
      durationSeconds: Math.round(manualMins * 60),
      method: 'Manual Log',
      topic: manualTopic.trim() || 'Self-study & revision',
    });
    setManualTopic('');
  };

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const subjectTotals = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of sessions) {
      map.set(s.subjectId, (map.get(s.subjectId) ?? 0) + getSessionSeconds(s));
    }
    return subjects.map((subj) => ({
      subject: subj,
      seconds: map.get(subj.id) ?? 0,
    }));
  }, [sessions, subjects]);

  const totalSecondsAll = sessions.reduce((s, x) => s + getSessionSeconds(x), 0);

  const hoursPart = Math.floor(displaySeconds / 3600);
  const minsPart = Math.floor((displaySeconds % 3600) / 60);
  const secsPart = displaySeconds % 60;
  const formattedClock =
    hoursPart > 0
      ? `${String(hoursPart).padStart(2, '0')}:${String(minsPart).padStart(2, '0')}:${String(
          secsPart
        ).padStart(2, '0')}`
      : `${String(minsPart).padStart(2, '0')}:${String(secsPart).padStart(2, '0')}`;

  const canLogPartial =
    phase === 'focus' &&
    (isStopwatch ? displaySeconds >= 1 : displaySeconds < targetSecondsForCurrentPhase);

  const sortedSessions = [...sessions].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Focus Timer Card (5 cols) */}
        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Study Focus Timer · {semesterName}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Pomodoro, 52/17, Deep Focus, or Flowtime stopwatch with exact second logging
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSoundEnabled((s) => !s)}
                className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                title={soundEnabled ? 'Mute completion chime' : 'Enable completion chime'}
                aria-label="Toggle timer sound"
              >
                {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>
            </div>

            {/* Study Method Selector */}
            <div className="mt-5 flex flex-wrap gap-1.5">
              {STUDY_METHODS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleSelectMethod(m.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                    methodId === m.id
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Custom duration inputs when Custom Timer selected */}
            {methodId === 'custom' ? (
              <div className="mt-3 grid grid-cols-2 gap-2.5 p-3 rounded-md bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    Focus (mins)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={customFocusMins}
                    onChange={(e) => {
                      const val = Math.max(1, Math.min(180, Number(e.target.value) || 1));
                      setCustomFocusMins(val);
                      if (phase === 'focus') resetTimerState('custom', 'focus', val, customBreakMins);
                    }}
                    className="w-full text-xs font-mono px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    Break (mins)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={customBreakMins}
                    onChange={(e) => {
                      const val = Math.max(0, Math.min(60, Number(e.target.value) || 0));
                      setCustomBreakMins(val);
                      if (phase === 'break') resetTimerState('custom', 'break', customFocusMins, val);
                    }}
                    className="w-full text-xs font-mono px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
            ) : null}

            {/* Focus / Break Phase toggle (when not stopwatch) */}
            {!isStopwatch ? (
              <div className="mt-4 flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPhase('focus');
                    resetTimerState(methodId, 'focus');
                  }}
                  className={`px-3 py-1 text-xs rounded transition-colors ${
                    phase === 'focus'
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-medium'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Focus Block
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPhase('break');
                    resetTimerState(methodId, 'break');
                  }}
                  className={`px-3 py-1 text-xs rounded transition-colors inline-flex items-center gap-1 ${
                    phase === 'break'
                      ? 'bg-emerald-700 text-white font-medium'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <Coffee className="w-3 h-3" /> Break
                </button>
              </div>
            ) : null}

            <div className="my-7 text-center">
              <div className="text-6xl font-semibold font-mono tabular-nums tracking-tight text-slate-900 dark:text-slate-100">
                {formattedClock}
              </div>
              <div className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                {phase === 'break'
                  ? 'Rest & recharge before your next block'
                  : `${subjectMap.get(effectiveSubjectId)?.code ?? 'No Subject'} · ${
                      subjectMap.get(effectiveSubjectId)?.name ?? 'Add a course first'
                    }`}
              </div>
            </div>

            <div className="space-y-3">
              <select
                value={effectiveSubjectId}
                onChange={(e) => setSelectedSubjectId(e.target.value)}
                aria-label="Subject to study"
                className="w-full text-xs px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={sessionTopic}
                onChange={(e) => setSessionTopic(e.target.value)}
                placeholder="What are you studying? (e.g., Unit 2 OSPF routing)"
                className="w-full text-xs px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="mt-6 flex items-center gap-2">
            <button
              type="button"
              disabled={!effectiveSubjectId}
              onClick={handlePauseToggle}
              className="flex-1 py-2.5 text-xs font-medium bg-accent disabled:opacity-40 text-white rounded-md inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              {isRunning ? (
                <>
                  <Pause className="w-4 h-4" /> Pause
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" /> {phase === 'break' ? 'Start Break' : 'Start Focus'}
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => resetTimerState(methodId, phase)}
              className="p-2.5 rounded-md border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Reset timer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            {canLogPartial ? (
              <button
                type="button"
                onClick={handleLogElapsedNow}
                className="px-3 py-2.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                Log {formatDurationCompact(getElapsedSecondsNow())}
              </button>
            ) : null}
          </div>
        </section>

        {/* Study Hours Breakdown & Manual Entry (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Study Time by Subject
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  Total logged this semester: {formatDurationCompact(totalSecondsAll)}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {subjectTotals.map(({ subject, seconds }) => {
                const maxSecs = Math.max(3600, ...subjectTotals.map((x) => x.seconds));
                const accent = ACCENT_STYLES[subject.accent] ?? ACCENT_STYLES.cobalt;
                return (
                  <div key={subject.id}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        <span className="font-mono text-slate-500 mr-2">{subject.code}</span>
                        {subject.name}
                      </span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {formatDurationCompact(seconds)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-sm overflow-hidden">
                      <div
                        className={`h-full ${accent.bar}`}
                        style={{ width: `${(seconds / maxSecs) * 100}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Quick Manual Log */}
            <form
              onSubmit={handleManualSubmit}
              className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-2.5"
            >
              <input
                type="date"
                value={manualDate}
                onChange={(e) => setManualDate(e.target.value)}
                className="sm:col-span-3 text-xs font-mono px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
              <input
                type="number"
                min={1}
                max={600}
                value={manualMins}
                onChange={(e) => setManualMins(Math.max(1, Number(e.target.value) || 1))}
                className="sm:col-span-2 text-xs font-mono px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                title="Minutes studied"
              />
              <input
                type="text"
                value={manualTopic}
                onChange={(e) => setManualTopic(e.target.value)}
                placeholder="Topic studied (manual minutes)..."
                className="sm:col-span-5 text-xs px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={!effectiveSubjectId}
                className="sm:col-span-2 py-2 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded inline-flex items-center justify-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Log
              </button>
            </form>
          </section>

          {/* Recent Study Log */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Study Session History
              </h3>
              <span className="text-xs font-mono text-slate-400">{sortedSessions.length} entries</span>
            </div>
            {sortedSessions.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                <Clock className="w-6 h-6 mx-auto mb-2 text-slate-400" />
                No study sessions logged for this semester yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80 max-h-72 overflow-y-auto">
                {sortedSessions.map((sess) => {
                  const subj = subjectMap.get(sess.subjectId);
                  const secs = getSessionSeconds(sess);
                  return (
                    <div
                      key={sess.id}
                      className="px-5 py-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          {sess.topic}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                          {subj?.code ?? 'Course'} · {formatReadableDate(sess.date)}
                          {sess.method ? ` · ${sess.method}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono tabular-nums font-medium text-slate-700 dark:text-slate-200">
                          {formatDurationCompact(secs)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeleteSession(sess.id)}
                          className="text-slate-400 hover:text-rose-600 p-1"
                          aria-label="Delete study session"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
