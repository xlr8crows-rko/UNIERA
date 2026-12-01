import React, { useMemo, useRef, useState } from 'react';
import { FileUp, GraduationCap } from 'lucide-react';
import { DeadlineItem, Subject, TopicMastery } from '../types/academic';
import { ACCENT_STYLES, formatCountdownLabel, formatReadableDate } from '../utils/formatting';

interface ExamReadinessViewProps {
  semesterName: string;
  subjects: Subject[];
  deadlines: DeadlineItem[];
  onUpdateSubject: (subject: Subject) => void;
  onOpenAiScanner?: (file: File, subjectId?: string) => void;
}

const MASTERY_LABELS: { id: TopicMastery; label: string; textClass: string; activeBg: string }[] = [
  {
    id: 'unstarted',
    label: 'Unstarted',
    textClass: 'text-slate-600 dark:text-slate-300',
    activeBg: 'bg-slate-200/80 dark:bg-slate-700 text-slate-900 dark:text-slate-100',
  },
  {
    id: 'reviewing',
    label: 'Reviewing',
    textClass: 'text-amber-700 dark:text-amber-400',
    activeBg: 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300',
  },
  {
    id: 'confident',
    label: 'Confident',
    textClass: 'text-emerald-700 dark:text-emerald-400',
    activeBg: 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300',
  },
];

function getTopicMastery(completed: boolean, mastery?: TopicMastery): TopicMastery {
  if (mastery) return mastery;
  return completed ? 'confident' : 'unstarted';
}

export const ExamReadinessView: React.FC<ExamReadinessViewProps> = ({
  semesterName,
  subjects,
  deadlines,
  onUpdateSubject,
  onOpenAiScanner,
}) => {
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(subjects[0]?.id ?? '');
  const [filterMastery, setFilterMastery] = useState<'all' | 'needs-work' | 'confident'>('all');
  const guideInputRef = useRef<HTMLInputElement>(null);

  const examDeadlines = useMemo(() => {
    return deadlines
      .filter(
        (d) =>
          (d.category === 'Mid-Sem' ||
            d.category === 'Major' ||
            d.category === 'Practical' ||
            d.category === 'Quiz') &&
          d.status !== 'Completed'
      )
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [deadlines]);

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const effectiveSubjectId = subjects.some((s) => s.id === selectedSubjectId)
    ? selectedSubjectId
    : subjects[0]?.id ?? '';
  const selectedSubject = subjectMap.get(effectiveSubjectId);

  const courseStats = useMemo(() => {
    return subjects.map((subj) => {
      let total = 0;
      let confident = 0;
      let reviewing = 0;
      for (const u of subj.syllabusUnits) {
        for (const t of u.topics) {
          total += 1;
          const m = getTopicMastery(t.completed, t.mastery);
          if (m === 'confident') confident += 1;
          else if (m === 'reviewing') reviewing += 1;
        }
      }
      const nextExam = examDeadlines.find((e) => e.subjectId === subj.id);
      const readinessPct =
        total === 0 ? 0 : Math.round(((confident + reviewing * 0.5) / total) * 100);
      return {
        subject: subj,
        total,
        confident,
        reviewing,
        unstarted: total - confident - reviewing,
        readinessPct,
        nextExam,
      };
    });
  }, [subjects, examDeadlines]);

  const setTopicMastery = (unitId: string, topicId: string, mastery: TopicMastery) => {
    if (!selectedSubject) return;
    const nextUnits = selectedSubject.syllabusUnits.map((u) =>
      u.id === unitId
        ? {
            ...u,
            topics: u.topics.map((t) =>
              t.id === topicId
                ? { ...t, mastery, completed: mastery === 'confident' }
                : t
            ),
          }
        : u
    );
    onUpdateSubject({ ...selectedSubject, syllabusUnits: nextUnits });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Exam Readiness &amp; Topic Mastery · {semesterName}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Pair upcoming Mid-Sem &amp; Major exam dates with topic-level confidence tracking
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onOpenAiScanner ? (
            <>
              <input
                ref={guideInputRef}
                type="file"
                accept=".pdf,image/*,.txt,.md,.csv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) onOpenAiScanner(file, effectiveSubjectId || undefined);
                }}
              />
              <button
                type="button"
                onClick={() => guideInputRef.current?.click()}
                className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <FileUp className="w-3.5 h-3.5 text-accent" /> Scan Paper / Study Guide
              </button>
            </>
          ) : null}

          <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md">
            {(
              [
                { id: 'all', label: 'All Topics' },
                { id: 'needs-work', label: 'Needs Work' },
                { id: 'confident', label: 'Confident' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMastery(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  filterMastery === tab.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Upcoming Exam Cards */}
      {examDeadlines.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {examDeadlines.map((exam) => {
            const subj = subjectMap.get(exam.subjectId);
            const stat = courseStats.find((c) => c.subject.id === exam.subjectId);
            const countdown = formatCountdownLabel(exam.dueDate);
            const accent = subj
              ? ACCENT_STYLES[subj.accent] ?? ACCENT_STYLES.cobalt
              : ACCENT_STYLES.slate;
            return (
              <button
                key={exam.id}
                type="button"
                onClick={() => subj && setSelectedSubjectId(subj.id)}
                className={`text-left bg-white dark:bg-slate-900 border rounded-lg p-4 transition-colors ${
                  effectiveSubjectId === exam.subjectId
                    ? 'border-accent'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-mono text-slate-500 dark:text-slate-400">
                    <span className={`w-1.5 h-1.5 rounded-xs ${accent.dot}`} />
                    {subj?.code ?? 'EXAM'} · {exam.category}
                  </span>
                  <span
                    className={`font-mono font-medium ${
                      countdown.urgency === 'overdue'
                        ? 'text-rose-600 dark:text-rose-400'
                        : countdown.urgency === 'soon'
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {countdown.label}
                  </span>
                </div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1 truncate">
                  {exam.title}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {formatReadableDate(exam.dueDate)}
                  {exam.location ? ` · ${exam.location}` : ''}
                </div>
                {stat ? (
                  <div className="mt-3 space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      <span>Readiness</span>
                      <span>
                        {stat.readinessPct}% ({stat.confident}/{stat.total} confident)
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-sm overflow-hidden">
                      <div
                        className={`h-full ${accent.bar}`}
                        style={{ width: `${stat.readinessPct}%` }}
                      />
                    </div>
                  </div>
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Course Selector + Mastery Checklist */}
      {subjects.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-12 text-center">
          <GraduationCap className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            Add courses and syllabus topics to track exam readiness
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800/80 h-fit">
            {courseStats.map(({ subject, total, confident, reviewing, readinessPct }) => {
              const accent = ACCENT_STYLES[subject.accent] ?? ACCENT_STYLES.cobalt;
              const isSelected = subject.id === effectiveSubjectId;
              return (
                <button
                  key={subject.id}
                  type="button"
                  onClick={() => setSelectedSubjectId(subject.id)}
                  className={`w-full text-left p-4 transition-colors ${
                    isSelected
                      ? 'bg-slate-50 dark:bg-slate-800/50'
                      : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/20'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-mono text-slate-500 dark:text-slate-400">
                      <span className={`w-1.5 h-1.5 rounded-xs ${accent.dot}`} />
                      {subject.code}
                    </span>
                    <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {readinessPct}%
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1 truncate">
                    {subject.name}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-1">
                    {confident} confident · {reviewing} reviewing · {total - confident - reviewing} left
                  </div>
                </button>
              );
            })}
          </div>

          {selectedSubject ? (
            <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-5">
              <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
                <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {selectedSubject.code}
                </div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                  {selectedSubject.name} — Revision Checklist
                </h3>
              </div>

              {selectedSubject.syllabusUnits.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">
                  No syllabus units entered for {selectedSubject.code} yet. Add or import units in the Syllabus tab.
                </p>
              ) : (
                <div className="space-y-4">
                  {selectedSubject.syllabusUnits.map((unit) => {
                    const visibleTopics = unit.topics.filter((t) => {
                      const m = getTopicMastery(t.completed, t.mastery);
                      if (filterMastery === 'needs-work') return m !== 'confident';
                      if (filterMastery === 'confident') return m === 'confident';
                      return true;
                    });
                    if (visibleTopics.length === 0) return null;

                    return (
                      <div
                        key={unit.id}
                        className="border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden"
                      >
                        <div className="px-4 py-2.5 bg-slate-50/70 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200">
                          Unit {String(unit.unitNumber).padStart(2, '0')} · {unit.title}
                        </div>
                        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                          {visibleTopics.map((topic) => {
                            const current = getTopicMastery(topic.completed, topic.mastery);
                            return (
                              <div
                                key={topic.id}
                                className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                              >
                                <span className="text-sm text-slate-800 dark:text-slate-200">
                                  {topic.title}
                                </span>
                                <div className="flex items-center gap-1 shrink-0">
                                  {MASTERY_LABELS.map((opt) => {
                                    const active = current === opt.id;
                                    return (
                                      <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() =>
                                          setTopicMastery(unit.id, topic.id, opt.id)
                                        }
                                        className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                                          active
                                            ? opt.activeBg
                                            : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                                        }`}
                                      >
                                        {opt.label}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
};
