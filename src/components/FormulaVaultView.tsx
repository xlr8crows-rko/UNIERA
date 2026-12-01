import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Calculator,
  Check,
  Copy,
  FileUp,
  Loader2,
  Plus,
  ScanText,
  Search,
  Sigma,
  Trash2,
  X,
} from 'lucide-react';
import {
  FormulaCard,
  GradingScaleType,
  Semester,
  Subject,
} from '../types/academic';
import { computeCGPA } from '../utils/gpa';
import { ACCENT_STYLES } from '../utils/formatting';
import { PreparedFilePayload, prepareFileForAI } from '../utils/fileUpload';

export interface ImportedFormulaItem {
  title: string;
  expression: string;
  variables?: string;
  notes?: string;
  subjectCode?: string;
  subjectName?: string;
}

interface ReviewFormulaRow extends ImportedFormulaItem {
  targetSubjectId: string | 'new';
  selected: boolean;
}

interface FormulaVaultViewProps {
  semesterName: string;
  subjects: Subject[];
  allSubjects: Subject[];
  semesters: Semester[];
  gradingScale: GradingScaleType;
  targetDegreeCredits: number;
  formulas: FormulaCard[];
  onAddFormula: (card: Omit<FormulaCard, 'id' | 'semesterId'>) => void;
  onImportFormulas: (items: (ImportedFormulaItem & { targetSubjectId: string | 'new' })[]) => void;
  onDeleteFormula: (id: string) => void;
  onUpdateTargetDegreeCredits: (credits: number) => void;
  onOpenAiReader?: (prepared: PreparedFilePayload) => void;
}

export const FormulaVaultView: React.FC<FormulaVaultViewProps> = ({
  semesterName,
  subjects,
  allSubjects,
  semesters,
  gradingScale,
  targetDegreeCredits,
  formulas,
  onAddFormula,
  onImportFormulas,
  onDeleteFormula,
  onUpdateTargetDegreeCredits,
  onOpenAiReader,
}) => {
  const [search, setSearch] = useState('');
  const [filterSubjectId, setFilterSubjectId] = useState<string>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Add formula state
  const [subjectId, setSubjectId] = useState(subjects[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [expression, setExpression] = useState('');
  const [variables, setVariables] = useState('');
  const [notes, setNotes] = useState('');

  const effectiveSubjectId = subjects.some((s) => s.id === subjectId)
    ? subjectId
    : subjects[0]?.id ?? '';

  // Import file/photo state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importFileName, setImportFileName] = useState('');
  const [lastPrepared, setLastPrepared] = useState<PreparedFilePayload | null>(null);
  const [isParsingFile, setIsParsingFile] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [reviewFormulas, setReviewFormulas] = useState<ReviewFormulaRow[]>([]);

  // Converter state
  const [cgpa10Input, setCgpa10Input] = useState<string>('8.45');
  const [multiplier, setMultiplier] = useState<number>(9.5);

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const filteredFormulas = useMemo(() => {
    const q = search.trim().toLowerCase();
    return formulas
      .filter((f) => (filterSubjectId === 'all' ? true : f.subjectId === filterSubjectId))
      .filter(
        (f) =>
          !q ||
          f.title.toLowerCase().includes(q) ||
          f.expression.toLowerCase().includes(q) ||
          (f.variables ?? '').toLowerCase().includes(q)
      );
  }, [formulas, filterSubjectId, search]);

  const degreeAudit = useMemo(() => {
    const completedSemIds = new Set(
      semesters.filter((s) => s.status === 'completed').map((s) => s.id)
    );
    const activeSemIds = new Set(
      semesters.filter((s) => s.status === 'active').map((s) => s.id)
    );
    let completedCredits = 0;
    let inProgressCredits = 0;
    for (const s of allSubjects) {
      if (completedSemIds.has(s.semesterId)) completedCredits += s.credits;
      else if (activeSemIds.has(s.semesterId)) inProgressCredits += s.credits;
    }
    const { cgpa } = computeCGPA(semesters, allSubjects, gradingScale, true);
    const pct =
      targetDegreeCredits > 0
        ? Math.min(100, Math.round((completedCredits / targetDegreeCredits) * 100))
        : 0;
    const projectedPct =
      targetDegreeCredits > 0
        ? Math.min(
            100,
            Math.round(((completedCredits + inProgressCredits) / targetDegreeCredits) * 100)
          )
        : 0;
    return {
      completedCredits,
      inProgressCredits,
      remainingAfterActive: Math.max(
        0,
        targetDegreeCredits - completedCredits - inProgressCredits
      ),
      pct,
      projectedPct,
      cgpa,
    };
  }, [semesters, allSubjects, gradingScale, targetDegreeCredits]);

  const convertedStats = useMemo(() => {
    const c10 = Math.min(10, Math.max(0, Number(cgpa10Input) || 0));
    const percentage = Number((c10 * multiplier).toFixed(1));
    const gpa4 = Number(((c10 / 10) * 4.0).toFixed(2));
    return { c10, percentage, gpa4 };
  }, [cgpa10Input, multiplier]);

  const handleCopy = async (card: FormulaCard) => {
    try {
      await navigator.clipboard.writeText(`${card.title}: ${card.expression}`);
      setCopiedId(card.id);
      setTimeout(() => setCopiedId((prev) => (prev === card.id ? null : prev)), 1500);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveSubjectId || !title.trim() || !expression.trim()) return;
    onAddFormula({
      subjectId: effectiveSubjectId,
      title: title.trim(),
      expression: expression.trim(),
      variables: variables.trim() || undefined,
      notes: notes.trim() || undefined,
    });
    setTitle('');
    setExpression('');
    setVariables('');
    setNotes('');
  };

  const resolveSubjectTarget = (code?: string, name?: string): string | 'new' => {
    const c = (code ?? '').trim().toLowerCase();
    const n = (name ?? '').trim().toLowerCase();
    const match = subjects.find(
      (s) => (c && s.code.toLowerCase() === c) || (n && s.name.toLowerCase() === n)
    );
    if (match) return match.id;
    if (filterSubjectId !== 'all' && subjects.some((s) => s.id === filterSubjectId)) {
      return filterSubjectId;
    }
    return effectiveSubjectId || 'new';
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    setImportFileName(file.name);
    setImportError(null);
    setReviewFormulas([]);
    setLastPrepared(null);
    setIsParsingFile(true);
    setImportModalOpen(true);

    try {
      const prepared = await prepareFileForAI(file);
      setLastPrepared(prepared);
      const res = await fetch('/api/parse-formulas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(prepared.bodyPayload),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Could not extract formulas from file.');
      }

      const extracted: ReviewFormulaRow[] = Array.isArray(json.formulas)
        ? json.formulas.map((f: Partial<ImportedFormulaItem>) => ({
            title: String(f.title ?? 'Formula').trim(),
            expression: String(f.expression ?? '').trim(),
            variables: f.variables ? String(f.variables).trim() : '',
            notes: f.notes ? String(f.notes).trim() : '',
            subjectCode: f.subjectCode ? String(f.subjectCode).trim() : undefined,
            subjectName: f.subjectName ? String(f.subjectName).trim() : undefined,
            targetSubjectId: resolveSubjectTarget(f.subjectCode, f.subjectName),
            selected: true,
          }))
        : [];

      if (extracted.length === 0) {
        setImportError('No formulas were detected in this file. Try a clearer photo, PDF, or text notes.');
      } else {
        setReviewFormulas(extracted);
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to parse formula file.');
    } finally {
      setIsParsingFile(false);
    }
  };

  const handleConfirmImport = () => {
    const selected = reviewFormulas
      .filter((r) => r.selected && r.title.trim() && r.expression.trim())
      .map(({ selected: _sel, ...rest }) => ({
        ...rest,
        title: rest.title.trim(),
        expression: rest.expression.trim(),
        variables: rest.variables?.trim() || undefined,
        notes: rest.notes?.trim() || undefined,
      }));
    if (selected.length === 0) return;
    onImportFormulas(selected);
    setImportModalOpen(false);
    setReviewFormulas([]);
  };

  return (
    <div className="space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,image/*,.txt,.md,.csv"
        onChange={handleFileUpload}
        className="hidden"
      />

      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Formula Vault &amp; Grade Converter · {semesterName}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Quick exam formula sheets, 10-point / 4.0 / percentage converter, and graduation credit audit
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search formulas..."
              className="text-xs pl-8 pr-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <select
            value={filterSubjectId}
            onChange={(e) => setFilterSubjectId(e.target.value)}
            aria-label="Filter formulas by subject"
            className="text-xs px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
          >
            <option value="all">All Subjects</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-3 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            title="Extract formulas from photo, PDF, or text notes"
          >
            <FileUp className="w-3.5 h-3.5 text-accent" /> Import File / Photo
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Formula Cards + Add Form (7 cols) */}
        <div className="lg:col-span-7 space-y-5">
          <form
            onSubmit={handleSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3"
          >
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
              <Sigma className="w-4 h-4 text-accent" /> Save Formula / Theorem
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={effectiveSubjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className="text-xs px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Formula title (e.g., Bayes' Theorem)"
                className="sm:col-span-2 text-xs px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                required
              />
            </div>

            <input
              type="text"
              value={expression}
              onChange={(e) => setExpression(e.target.value)}
              placeholder="Expression (e.g., P(A|B) = P(B|A) * P(A) / P(B))"
              className="w-full text-xs font-mono px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              required
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={variables}
                onChange={(e) => setVariables(e.target.value)}
                placeholder="Variables (optional)"
                className="text-xs px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Exam usage note (optional)"
                className="text-xs px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={subjects.length === 0}
                className="px-4 py-2 text-xs font-medium bg-accent text-white rounded-md disabled:opacity-40 inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" /> Add to Vault
              </button>
            </div>
          </form>

          <div className="space-y-3">
            {filteredFormulas.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-10 text-center text-xs text-slate-500 dark:text-slate-400">
                No formulas match your filter.
              </div>
            ) : (
              filteredFormulas.map((card) => {
                const subj = subjectMap.get(card.subjectId);
                const accent = subj
                  ? ACCENT_STYLES[subj.accent] ?? ACCENT_STYLES.cobalt
                  : ACCENT_STYLES.slate;
                return (
                  <div
                    key={card.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                          <span className={`w-1.5 h-1.5 rounded-xs ${accent.dot}`} />
                          {subj?.code ?? 'FORMULA'} · {subj?.name ?? ''}
                        </div>
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                          {card.title}
                        </h4>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopy(card)}
                          className="p-1.5 text-slate-400 hover:text-accent rounded"
                          aria-label="Copy formula"
                        >
                          {copiedId === card.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteFormula(card.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded"
                          aria-label={`Delete ${card.title}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <pre className="p-3 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 text-xs font-mono text-slate-900 dark:text-slate-100 overflow-x-auto whitespace-pre-wrap">
                      {card.expression}
                    </pre>

                    {card.variables ? (
                      <div className="text-xs text-slate-600 dark:text-slate-300">
                        <span className="font-medium">Where:</span> {card.variables}
                      </div>
                    ) : null}
                    {card.notes ? (
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {card.notes}
                      </div>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Grade Scale Converter & Degree Credit Audit (5 cols) */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
              <Calculator className="w-4 h-4 text-accent" /> University Grade &amp; CGPA Converter
            </h3>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  10-Point CGPA
                </label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  step="0.01"
                  value={cgpa10Input}
                  onChange={(e) => setCgpa10Input(e.target.value)}
                  className="w-full text-sm font-mono px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  University Formula
                </label>
                <select
                  value={multiplier}
                  onChange={(e) => setMultiplier(Number(e.target.value))}
                  className="w-full text-xs px-2.5 py-2.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value={9.5}>CBSE / AICTE (× 9.5)</option>
                  <option value={10}>Direct Scale (× 10.0)</option>
                  <option value={9.0}>Conservative (× 9.0)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Equivalent Percentage
                </div>
                <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                  {convertedStats.percentage}%
                </div>
              </div>
              <div className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  US 4.0 Scale Approx.
                </div>
                <div className="text-xl font-semibold font-mono tabular-nums text-accent mt-0.5">
                  {convertedStats.gpa4.toFixed(2)} / 4.00
                </div>
              </div>
            </div>

            {degreeAudit.cgpa !== null ? (
              <button
                type="button"
                onClick={() =>
                  setCgpa10Input(
                    gradingScale === '10-point'
                      ? degreeAudit.cgpa!.toFixed(2)
                      : ((degreeAudit.cgpa! / 4) * 10).toFixed(2)
                  )
                }
                className="text-xs text-accent hover:underline"
              >
                Use my live TermDesk CGPA ({degreeAudit.cgpa.toFixed(2)})
              </button>
            ) : null}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Degree Credit Audit
              </h3>
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-slate-500 dark:text-slate-400">Target:</span>
                <input
                  type="number"
                  min={20}
                  max={300}
                  value={targetDegreeCredits}
                  onChange={(e) =>
                    onUpdateTargetDegreeCredits(Math.max(1, Number(e.target.value) || 160))
                  }
                  aria-label="Target degree credits"
                  className="w-16 font-mono text-xs px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-right"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                <span className="text-slate-600 dark:text-slate-300">
                  {degreeAudit.completedCredits} completed + {degreeAudit.inProgressCredits} active
                </span>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {degreeAudit.projectedPct}% of {targetDegreeCredits}
                </span>
              </div>
              <div className="h-2.5 w-full bg-slate-100 dark:bg-slate-800 rounded-sm overflow-hidden flex">
                <div
                  className="h-full bg-emerald-600"
                  style={{ width: `${degreeAudit.pct}%` }}
                  title="Completed credits"
                />
                <div
                  className="h-full bg-accent opacity-70"
                  style={{
                    width: `${Math.max(0, degreeAudit.projectedPct - degreeAudit.pct)}%`,
                  }}
                  title="Active semester credits"
                />
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {degreeAudit.remainingAfterActive} credits remaining after current semester
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Formula Extraction Review Modal */}
      {importModalOpen ? (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="formula-import-title"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-lg w-full max-w-3xl p-5 sm:p-6 max-h-[90dvh] flex flex-col pb-safe mobile-sheet-enter">
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-3 sm:hidden shrink-0" />
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3
                  id="formula-import-title"
                  className="text-base font-semibold text-slate-900 dark:text-slate-100"
                >
                  Extract Formulas from File · {importFileName}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Review, edit, and assign extracted equations from notes, whiteboard photos, or PDFs.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {lastPrepared && onOpenAiReader ? (
                  <button
                    type="button"
                    onClick={() => {
                      setImportModalOpen(false);
                      onOpenAiReader(lastPrepared);
                    }}
                    className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-accent hover:bg-accent-soft inline-flex items-center gap-1"
                  >
                    <ScanText className="w-3.5 h-3.5" /> Read &amp; Ask AI
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setImportModalOpen(false)}
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  aria-label="Close modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="py-4 overflow-y-auto flex-1">
              {isParsingFile ? (
                <div className="py-12 text-center space-y-3">
                  <Loader2 className="w-7 h-7 animate-spin text-accent mx-auto" />
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Scanning document for formulas...
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Extracting theorem names, mathematical expressions, and variable definitions.
                  </p>
                </div>
              ) : importError ? (
                <div className="p-4 rounded-md bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">Could not extract formulas</div>
                    <p className="mt-1">{importError}</p>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {reviewFormulas.map((row, idx) => (
                    <div
                      key={idx}
                      className={`p-3 rounded-md border text-xs space-y-2 ${
                        row.selected
                          ? 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/30'
                          : 'border-slate-100 dark:border-slate-800 opacity-50'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100 cursor-pointer flex-1 min-w-[180px]">
                          <input
                            type="checkbox"
                            checked={row.selected}
                            onChange={(e) =>
                              setReviewFormulas((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, selected: e.target.checked } : r
                                )
                              )
                            }
                          />
                          <input
                            type="text"
                            value={row.title}
                            onChange={(e) =>
                              setReviewFormulas((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, title: e.target.value } : r))
                              )
                            }
                            placeholder="Formula title"
                            className="flex-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold"
                          />
                        </label>
                        <select
                          value={row.targetSubjectId}
                          onChange={(e) =>
                            setReviewFormulas((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, targetSubjectId: e.target.value } : r
                              )
                            )
                          }
                          aria-label="Destination course"
                          className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                        >
                          {subjects.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.code} — {s.name}
                            </option>
                          ))}
                          <option value="new">
                            + Auto-create ({row.subjectCode || row.subjectName || 'Imported'})
                          </option>
                        </select>
                      </div>

                      <input
                        type="text"
                        value={row.expression}
                        onChange={(e) =>
                          setReviewFormulas((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, expression: e.target.value } : r
                            )
                          )
                        }
                        placeholder="Expression"
                        className="w-full font-mono px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      />

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={row.variables ?? ''}
                          onChange={(e) =>
                            setReviewFormulas((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, variables: e.target.value } : r
                              )
                            )
                          }
                          placeholder="Variables (optional)"
                          className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                        <input
                          type="text"
                          value={row.notes ?? ''}
                          onChange={(e) =>
                            setReviewFormulas((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, notes: e.target.value } : r))
                            )
                          }
                          placeholder="Notes (optional)"
                          className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-xs font-medium text-accent hover:underline"
              >
                Choose Another File
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setImportModalOpen(false)}
                  className="px-3.5 py-2 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={
                    isParsingFile || reviewFormulas.filter((r) => r.selected).length === 0
                  }
                  onClick={handleConfirmImport}
                  className="px-4 py-2 text-xs font-medium bg-accent disabled:opacity-40 text-white rounded-md"
                >
                  Save {reviewFormulas.filter((r) => r.selected).length} Formula
                  {reviewFormulas.filter((r) => r.selected).length === 1 ? '' : 's'}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
