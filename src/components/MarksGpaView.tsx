import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calculator,
  ChevronDown,
  ChevronRight,
  Download,
  Plus,
  Target,
  Trash2,
} from 'lucide-react';
import {
  AssessmentCategory,
  AssessmentComponent,
  GradingScaleType,
  Semester,
  Subject,
} from '../types/academic';
import {
  computeCGPA,
  computeRequiredRemainingPercent,
  computeSemesterSGPA,
  computeSubjectGrade,
} from '../utils/gpa';
import { ACCENT_STYLES, createId } from '../utils/formatting';

interface MarksGpaViewProps {
  semesters: Semester[];
  activeSemesterId: string;
  allSubjects: Subject[];
  gradingScale: GradingScaleType;
  onChangeGradingScale: (scale: GradingScaleType) => void;
  onSelectSemester: (semesterId: string) => void;
  onUpdateSubjectAssessments: (subjectId: string, assessments: AssessmentComponent[]) => void;
  onUpdateSubjectCredits: (subjectId: string, credits: number) => void;
}

const ASSESSMENT_CATEGORIES: AssessmentCategory[] = [
  'Internal',
  'Mid-Sem',
  'External',
  'Major',
];

export const MarksGpaView: React.FC<MarksGpaViewProps> = ({
  semesters,
  activeSemesterId,
  allSubjects,
  gradingScale,
  onChangeGradingScale,
  onSelectSemester,
  onUpdateSubjectAssessments,
  onUpdateSubjectCredits,
}) => {
  const [expandedSubjectIds, setExpandedSubjectIds] = useState<Set<string>>(
    () => new Set(allSubjects.filter((s) => s.semesterId === activeSemesterId).slice(0, 2).map((s) => s.id))
  );
  const [includeActiveInCgpa, setIncludeActiveInCgpa] = useState(true);

  // What-If Simulator state
  const activeSubjects = useMemo(
    () => allSubjects.filter((s) => s.semesterId === activeSemesterId),
    [allSubjects, activeSemesterId]
  );
  const [simSubjectId, setSimSubjectId] = useState<string>(activeSubjects[0]?.id ?? '');
  const [simTargetPercent, setSimTargetPercent] = useState<number>(80);

  // Target CGPA Planner state
  const [desiredCgpa, setDesiredCgpa] = useState<number>(gradingScale === '10-point' ? 9.0 : 3.7);
  const [remainingCredits, setRemainingCredits] = useState<number>(40);
  const prevScaleRef = useRef<GradingScaleType>(gradingScale);

  useEffect(() => {
    if (prevScaleRef.current === gradingScale) return;
    prevScaleRef.current = gradingScale;
    setDesiredCgpa((prev) =>
      gradingScale === '4-point'
        ? Math.min(4.0, Math.max(1.0, Number(((prev / 10) * 4).toFixed(2))))
        : Math.min(10.0, Math.max(1.0, Number(((prev / 4) * 10).toFixed(2))))
    );
  }, [gradingScale]);

  const effectiveSimSubjId = activeSubjects.some((s) => s.id === simSubjectId)
    ? simSubjectId
    : activeSubjects[0]?.id ?? '';

  const simSubject = activeSubjects.find((s) => s.id === effectiveSimSubjId);
  const simResult = simSubject
    ? computeRequiredRemainingPercent(simSubject.assessments, simTargetPercent)
    : null;

  const { sgpa, gradedCredits, totalCredits } = computeSemesterSGPA(
    activeSubjects,
    gradingScale
  );
  const { cgpa, totalCredits: cumulativeCredits } = computeCGPA(
    semesters,
    allSubjects,
    gradingScale,
    includeActiveInCgpa
  );

  const sortedSemesters = useMemo(
    () => [...semesters].sort((a, b) => a.order - b.order),
    [semesters]
  );

  const toggleExpanded = (id: string) => {
    setExpandedSubjectIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleUpdateComponent = (
    subject: Subject,
    compId: string,
    patch: Partial<AssessmentComponent>
  ) => {
    const next = subject.assessments.map((c) => (c.id === compId ? { ...c, ...patch } : c));
    onUpdateSubjectAssessments(subject.id, next);
  };

  const handleAddComponent = (subject: Subject) => {
    const next: AssessmentComponent[] = [
      ...subject.assessments,
      {
        id: createId('comp'),
        name: 'New Assessment',
        category: 'Internal',
        obtainedMarks: null,
        maxMarks: 25,
        weightage: 10,
      },
    ];
    onUpdateSubjectAssessments(subject.id, next);
  };

  const handleDeleteComponent = (subject: Subject, compId: string) => {
    onUpdateSubjectAssessments(
      subject.id,
      subject.assessments.filter((c) => c.id !== compId)
    );
  };

  const maxScale = gradingScale === '10-point' ? 10 : 4;
  const requiredFutureSgpa = useMemo(() => {
    if (cgpa === null || cumulativeCredits <= 0 || remainingCredits <= 0) return null;
    const needed =
      (desiredCgpa * (cumulativeCredits + remainingCredits) - cgpa * cumulativeCredits) /
      remainingCredits;
    return Number(needed.toFixed(2));
  }, [cgpa, cumulativeCredits, desiredCgpa, remainingCredits]);

  const handleExportGradesCSV = () => {
    const rows: string[] = [
      'Semester,Term,Subject Code,Subject Name,Credits,Percentage,Grade Letter,Grade Point',
    ];
    for (const sem of sortedSemesters) {
      const subs = allSubjects.filter((s) => s.semesterId === sem.id);
      for (const s of subs) {
        const g = computeSubjectGrade(s, gradingScale);
        rows.push(
          `"${sem.name}","${sem.termLabel}","${s.code}","${s.name}",${s.credits},${
            g.percentage ?? ''
          },"${g.letter}",${g.gradePoint ?? ''}`
        );
      }
    }
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `termdesk-grades-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Top GPA Summary & Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Cumulative CGPA</span>
            <button
              type="button"
              onClick={() => setIncludeActiveInCgpa((v) => !v)}
              className="text-accent hover:underline"
            >
              {includeActiveInCgpa ? 'Includes current term' : 'Completed terms only'}
            </button>
          </div>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="text-3xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {cgpa !== null ? cgpa.toFixed(2) : '—'}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
              / {gradingScale === '10-point' ? '10.00' : '4.00'}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {cumulativeCredits} total graded credits across {semesters.length} semesters
          </p>
        </div>

        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Selected Semester SGPA</span>
            <select
              value={activeSemesterId}
              onChange={(e) => onSelectSemester(e.target.value)}
              aria-label="Select semester for marks"
              className="text-xs px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
            >
              {sortedSemesters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.termLabel})
                </option>
              ))}
            </select>
          </div>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="text-3xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {sgpa !== null ? sgpa.toFixed(2) : '—'}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {gradedCredits}/{totalCredits} credits graded
            </span>
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400">Scale:</span>
            <div className="inline-flex p-0.5 bg-slate-100 dark:bg-slate-800 rounded">
              <button
                type="button"
                onClick={() => onChangeGradingScale('10-point')}
                className={`px-2 py-0.5 text-xs rounded ${
                  gradingScale === '10-point'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-medium'
                    : 'text-slate-500'
                }`}
              >
                10-Point
              </button>
              <button
                type="button"
                onClick={() => onChangeGradingScale('4-point')}
                className={`px-2 py-0.5 text-xs rounded ${
                  gradingScale === '4-point'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-medium'
                    : 'text-slate-500'
                }`}
              >
                4.0 Scale
              </button>
            </div>
          </div>
        </div>

        {/* Target "What-If" Exam Simulator */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <Calculator className="w-3.5 h-3.5 text-accent" />
              Final Exam Target Simulator
            </span>
          </div>
          {simSubject && simResult ? (
            <div className="mt-2.5 space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  value={effectiveSimSubjId}
                  onChange={(e) => setSimSubjectId(e.target.value)}
                  aria-label="Subject for target simulator"
                  className="sm:col-span-2 text-xs px-2 py-2 sm:py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                >
                  {activeSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={40}
                    max={100}
                    value={simTargetPercent}
                    onChange={(e) => setSimTargetPercent(Number(e.target.value) || 75)}
                    className="w-full text-xs font-mono px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-right"
                    aria-label="Target overall percentage"
                  />
                  <span className="text-xs text-slate-500">%</span>
                </div>
              </div>

              <div className="text-xs text-slate-600 dark:text-slate-300">
                {simResult.remainingWeight === 0 ? (
                  <span>All assessments already graded for {simSubject.code}.</span>
                ) : simResult.neededPercent !== null && simResult.neededPercent <= 0 ? (
                  <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                    Target {simTargetPercent}% already secured!
                  </span>
                ) : simResult.neededPercent !== null && simResult.neededPercent > 100 ? (
                  <span className="text-rose-600 dark:text-rose-400 font-medium">
                    Requires {simResult.neededPercent}% in remaining {simResult.remainingWeight}% weight (above max).
                  </span>
                ) : (
                  <span>
                    Need{' '}
                    <span className="font-mono font-semibold text-accent">
                      {simResult.neededPercent}%
                    </span>{' '}
                    in remaining ungraded exams ({simResult.remainingWeight}% weight) to reach{' '}
                    <span className="font-mono">{simTargetPercent}%</span> overall.
                  </span>
                )}
              </div>
            </div>
          ) : (
            <p className="mt-3 text-xs text-slate-400">Add a subject to simulate target scores.</p>
          )}
        </div>
      </div>

      {/* Semester Marks Breakdown Matrix */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Subject Marks Ledger (Internals, Mid-Sems, Externals &amp; Majors)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Expand any course to enter or adjust marks, max scores, and component weightages
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportGradesCSV}
            className="px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        </div>

        {activeSubjects.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No subjects in this semester yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {activeSubjects.map((subj) => {
              const isExpanded = expandedSubjectIds.has(subj.id);
              const grade = computeSubjectGrade(subj, gradingScale);
              const accent = ACCENT_STYLES[subj.accent] ?? ACCENT_STYLES.cobalt;

              // Quick category summaries
              const internalComps = subj.assessments.filter((a) => a.category === 'Internal');
              const midComps = subj.assessments.filter((a) => a.category === 'Mid-Sem');
              const finalComps = subj.assessments.filter(
                (a) => a.category === 'Major' || a.category === 'External'
              );

              const summarize = (comps: AssessmentComponent[]) => {
                const graded = comps.filter((c) => c.obtainedMarks !== null);
                if (graded.length === 0) return '—';
                const obt = graded.reduce((s, c) => s + (c.obtainedMarks ?? 0), 0);
                const max = graded.reduce((s, c) => s + c.maxMarks, 0);
                return `${obt}/${max}`;
              };

              return (
                <div key={subj.id}>
                  <div
                    onClick={() => toggleExpanded(subj.id)}
                    className="px-5 py-4 flex flex-wrap items-center justify-between gap-4 cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {isExpanded ? (
                        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                      <span className={`w-2 h-2 rounded-xs shrink-0 ${accent.dot}`} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                            {subj.code}
                          </span>
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {subj.name}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                          {subj.credits} credits · Internals: {summarize(internalComps)} · Mid-Sem:{' '}
                          {summarize(midComps)} · Major/Ext: {summarize(finalComps)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-6 shrink-0 font-mono tabular-nums">
                      <div className="text-right">
                        <div className="text-xs text-slate-400">Score</div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {grade.percentage !== null ? `${grade.percentage}%` : '—'}
                        </div>
                      </div>
                      <div className="text-right w-14">
                        <div className="text-xs text-slate-400">Grade</div>
                        <div className="text-sm font-semibold text-accent">
                          {grade.letter}{' '}
                          {grade.gradePoint !== null ? (
                            <span className="text-xs text-slate-500 font-normal">
                              ({grade.gradePoint})
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </div>

                  {isExpanded ? (
                    <div className="px-5 pb-5 pt-2 bg-slate-50/60 dark:bg-slate-950/40 border-t border-slate-100 dark:border-slate-800/80">
                      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                        <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
                          <label className="inline-flex items-center gap-1.5">
                            Credits:
                            <input
                              type="number"
                              min={1}
                              max={10}
                              value={subj.credits}
                              onChange={(e) =>
                                onUpdateSubjectCredits(
                                  subj.id,
                                  Math.max(1, Math.min(10, Number(e.target.value) || 1))
                                )
                              }
                              className="w-14 font-mono px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                            />
                          </label>
                          <span className="font-mono tabular-nums text-slate-500">
                            Total configured weight: {grade.totalWeightConfigured}%
                            {grade.totalWeightConfigured !== 100 ? (
                              <span className="text-amber-700 dark:text-amber-400 ml-1">
                                (recommend 100%)
                              </span>
                            ) : null}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleAddComponent(subj)}
                          className="text-xs font-medium text-accent hover:underline inline-flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" /> Add Component
                        </button>
                      </div>

                      <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-md bg-white dark:bg-slate-900">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                              <th className="py-2 px-3">Assessment Name</th>
                              <th className="py-2 px-3">Category</th>
                              <th className="py-2 px-3 text-right">Obtained</th>
                              <th className="py-2 px-3 text-right">Max Marks</th>
                              <th className="py-2 px-3 text-right">Weight (%)</th>
                              <th className="py-2 px-3 text-right">Weighted</th>
                              <th className="py-2 px-3 text-right w-10"></th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                            {subj.assessments.map((comp) => {
                              const weighted =
                                comp.obtainedMarks !== null && comp.maxMarks > 0
                                  ? ((comp.obtainedMarks / comp.maxMarks) * comp.weightage).toFixed(1)
                                  : '—';
                              return (
                                <tr key={comp.id}>
                                  <td className="py-2 px-3">
                                    <input
                                      type="text"
                                      value={comp.name}
                                      onChange={(e) =>
                                        handleUpdateComponent(subj, comp.id, { name: e.target.value })
                                      }
                                      className="w-full min-w-[160px] px-2 py-1 rounded border border-transparent hover:border-slate-200 focus:border-accent dark:hover:border-slate-700 bg-transparent text-slate-900 dark:text-slate-100"
                                    />
                                  </td>
                                  <td className="py-2 px-3">
                                    <select
                                      value={comp.category}
                                      onChange={(e) =>
                                        handleUpdateComponent(subj, comp.id, {
                                          category: e.target.value as AssessmentCategory,
                                        })
                                      }
                                      className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                                    >
                                      {ASSESSMENT_CATEGORIES.map((cat) => (
                                        <option key={cat} value={cat}>
                                          {cat}
                                        </option>
                                      ))}
                                    </select>
                                  </td>
                                  <td className="py-2 px-3 text-right">
                                    <input
                                      type="number"
                                      min={0}
                                      step="0.5"
                                      value={comp.obtainedMarks === null ? '' : comp.obtainedMarks}
                                      placeholder="—"
                                      onChange={(e) =>
                                        handleUpdateComponent(subj, comp.id, {
                                          obtainedMarks:
                                            e.target.value === '' ? null : Number(e.target.value),
                                        })
                                      }
                                      className="w-20 text-right font-mono px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                                    />
                                  </td>
                                  <td className="py-2 px-3 text-right">
                                    <input
                                      type="number"
                                      min={1}
                                      value={comp.maxMarks}
                                      onChange={(e) =>
                                        handleUpdateComponent(subj, comp.id, {
                                          maxMarks: Math.max(1, Number(e.target.value) || 1),
                                        })
                                      }
                                      className="w-20 text-right font-mono px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                                    />
                                  </td>
                                  <td className="py-2 px-3 text-right">
                                    <input
                                      type="number"
                                      min={0}
                                      max={100}
                                      value={comp.weightage}
                                      onChange={(e) =>
                                        handleUpdateComponent(subj, comp.id, {
                                          weightage: Math.max(0, Number(e.target.value) || 0),
                                        })
                                      }
                                      className="w-16 text-right font-mono px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                                    />
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                                    {weighted !== '—' ? `${weighted}/${comp.weightage}` : 'Pending'}
                                  </td>
                                  <td className="py-2 px-3 text-right">
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteComponent(subj, comp.id)}
                                      className="p-1 text-slate-400 hover:text-rose-600"
                                      aria-label={`Remove ${comp.name}`}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Semester-by-Semester Transcript + Graduation CGPA Target Planner */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              All-Semester SGPA &amp; Credit Summary
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/50">
                  <th className="py-2.5 px-5">Semester</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Subjects</th>
                  <th className="py-2.5 px-4 text-right">Credits</th>
                  <th className="py-2.5 px-5 text-right">SGPA</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {sortedSemesters.map((sem) => {
                  const subs = allSubjects.filter((s) => s.semesterId === sem.id);
                  const res = computeSemesterSGPA(subs, gradingScale);
                  const isSelected = sem.id === activeSemesterId;
                  return (
                    <tr
                      key={sem.id}
                      onClick={() => onSelectSemester(sem.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-accent-soft'
                          : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/30'
                      }`}
                    >
                      <td className="py-3 px-5 font-medium text-slate-900 dark:text-slate-100">
                        {sem.name}{' '}
                        <span className="text-xs text-slate-500 dark:text-slate-400 font-normal">
                          · {sem.termLabel}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs capitalize text-slate-600 dark:text-slate-300">
                        {sem.status}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {subs.length}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {res.totalCredits}
                      </td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {res.sgpa !== null ? res.sgpa.toFixed(2) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
              <Target className="w-4 h-4 text-accent" /> Graduation CGPA Planner
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Calculate the average SGPA needed across upcoming semesters to hit your goal CGPA.
            </p>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Target CGPA
                </label>
                <input
                  type="number"
                  step="0.05"
                  min={1}
                  max={maxScale}
                  value={desiredCgpa}
                  onChange={(e) => setDesiredCgpa(Math.min(maxScale, Math.max(0, Number(e.target.value) || 0)))}
                  className="w-full text-xs font-mono px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Remaining Credits
                </label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={remainingCredits}
                  onChange={(e) => setRemainingCredits(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full text-xs font-mono px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs">
            {requiredFutureSgpa === null ? (
              <span className="text-slate-400">Grade at least one subject to calculate.</span>
            ) : requiredFutureSgpa > maxScale ? (
              <span className="text-rose-600 dark:text-rose-400 font-medium">
                Needs <span className="font-mono">{requiredFutureSgpa.toFixed(2)}</span> SGPA (above {maxScale.toFixed(1)} max). Try increasing remaining credits or adjusting target.
              </span>
            ) : requiredFutureSgpa <= 0 ? (
              <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                Target CGPA of {desiredCgpa.toFixed(2)} is already secured.
              </span>
            ) : (
              <span className="text-slate-700 dark:text-slate-200">
                Average{' '}
                <span className="font-mono font-semibold text-accent text-sm">
                  {requiredFutureSgpa.toFixed(2)}
                </span>{' '}
                SGPA needed over your next <span className="font-mono">{remainingCredits}</span> credits.
              </span>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
