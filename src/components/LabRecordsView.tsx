import React, { useMemo, useRef, useState } from 'react';
import { AlertCircle, FileUp, FlaskConical, Loader2, Plus, ScanText, Trash2, X } from 'lucide-react';
import { LabRecord, LabStage, Subject } from '../types/academic';
import { ACCENT_STYLES, formatShortDate, getTodayISO } from '../utils/formatting';
import { PreparedFilePayload, prepareFileForAI } from '../utils/fileUpload';

export interface ImportedLabItem {
  experimentNumber: number;
  title: string;
  maxMarks?: number;
  note?: string;
  subjectCode?: string;
  subjectName?: string;
}

interface ReviewLabRow extends ImportedLabItem {
  selected: boolean;
}

interface LabRecordsViewProps {
  semesterName: string;
  subjects: Subject[];
  records: LabRecord[];
  onAddRecord: (record: Omit<LabRecord, 'id' | 'semesterId'>) => void;
  onUpdateRecord: (record: LabRecord) => void;
  onDeleteRecord: (id: string) => void;
  onOpenAiReader?: (prepared: PreparedFilePayload, subjectId?: string) => void;
}

const LAB_STAGES: LabStage[] = [
  'Pending',
  'Performed',
  'Writeup Done',
  'Submitted',
  'Viva Cleared',
];

const STAGE_TEXT_CLASS: Record<LabStage, string> = {
  Pending: 'text-slate-500 dark:text-slate-400',
  Performed: 'text-sky-700 dark:text-sky-400',
  'Writeup Done': 'text-amber-700 dark:text-amber-400',
  Submitted: 'text-indigo-700 dark:text-indigo-400',
  'Viva Cleared': 'text-emerald-700 dark:text-emerald-400',
};

export const LabRecordsView: React.FC<LabRecordsViewProps> = ({
  semesterName,
  subjects,
  records,
  onAddRecord,
  onUpdateRecord,
  onDeleteRecord,
  onOpenAiReader,
}) => {
  const [filterSubjectId, setFilterSubjectId] = useState<string>('all');
  const [filterStage, setFilterStage] = useState<'all' | LabStage>('all');

  // Form state
  const [subjectId, setSubjectId] = useState(subjects[0]?.id ?? '');
  const [expNum, setExpNum] = useState(1);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [stage, setStage] = useState<LabStage>('Performed');
  const [maxMarks, setMaxMarks] = useState(10);
  const [note, setNote] = useState('');

  // AI Lab Manual Upload state
  const labFileInputRef = useRef<HTMLInputElement>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importFileName, setImportFileName] = useState<string | null>(null);
  const [lastPrepared, setLastPrepared] = useState<PreparedFilePayload | null>(null);
  const [isParsingLabFile, setIsParsingLabFile] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [reviewLabs, setReviewLabs] = useState<ReviewLabRow[]>([]);
  const [importTargetSubjectId, setImportTargetSubjectId] = useState<string>(subjects[0]?.id ?? '');

  const effectiveSubjectId = subjects.some((s) => s.id === subjectId)
    ? subjectId
    : subjects[0]?.id ?? '';

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const filtered = useMemo(() => {
    return records
      .filter((r) => (filterSubjectId === 'all' ? true : r.subjectId === filterSubjectId))
      .filter((r) => (filterStage === 'all' ? true : r.stage === filterStage))
      .sort((a, b) => a.experimentNumber - b.experimentNumber || b.date.localeCompare(a.date));
  }, [records, filterSubjectId, filterStage]);

  const stats = useMemo(() => {
    const total = records.length;
    const vivaCleared = records.filter((r) => r.stage === 'Viva Cleared').length;
    const pendingAction = records.filter(
      (r) => r.stage === 'Pending' || r.stage === 'Performed' || r.stage === 'Writeup Done'
    ).length;
    const graded = records.filter((r) => r.marks !== undefined && r.marks !== null && (r.maxMarks ?? 0) > 0);
    const avgPct =
      graded.length > 0
        ? Math.round(
            (graded.reduce((s, r) => s + (r.marks ?? 0) / (r.maxMarks || 10), 0) /
              graded.length) *
              100
          )
        : null;
    return { total, vivaCleared, pendingAction, avgPct };
  }, [records]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveSubjectId || !title.trim()) return;
    onAddRecord({
      subjectId: effectiveSubjectId,
      experimentNumber: expNum,
      title: title.trim(),
      date,
      stage,
      maxMarks: maxMarks > 0 ? maxMarks : 10,
      note: note.trim() || undefined,
    });
    setExpNum((n) => n + 1);
    setTitle('');
    setNote('');
  };

  const handleLabFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    setImportFileName(file.name);
    setImportError(null);
    setReviewLabs([]);
    setLastPrepared(null);
    setImportTargetSubjectId(effectiveSubjectId);
    setIsParsingLabFile(true);
    setImportModalOpen(true);

    try {
      const prepared = await prepareFileForAI(file);
      setLastPrepared(prepared);
      const res = await fetch('/api/parse-labs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(prepared.bodyPayload),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Could not extract lab experiments from file.');
      }

      const extracted: ReviewLabRow[] = Array.isArray(json.labs)
        ? json.labs.map((item: Partial<ImportedLabItem>, idx: number) => ({
            experimentNumber: Number(item.experimentNumber) || idx + 1,
            title: String(item.title ?? `Experiment ${idx + 1}`).trim(),
            maxMarks: Number(item.maxMarks) > 0 ? Number(item.maxMarks) : 10,
            note: item.note ? String(item.note).trim() : '',
            subjectCode: item.subjectCode ? String(item.subjectCode).trim() : undefined,
            subjectName: item.subjectName ? String(item.subjectName).trim() : undefined,
            selected: true,
          }))
        : [];

      if (extracted.length === 0) {
        setImportError('No lab experiments were recognized in this file. Try a clearer photo, PDF, or text list.');
      } else {
        const firstCode = extracted[0]?.subjectCode?.toLowerCase();
        const match = firstCode ? subjects.find((s) => s.code.toLowerCase() === firstCode) : undefined;
        if (match) setImportTargetSubjectId(match.id);
        setReviewLabs(extracted);
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to scan lab file.');
    } finally {
      setIsParsingLabFile(false);
    }
  };

  const handleConfirmLabImport = () => {
    const chosen = reviewLabs.filter((r) => r.selected && r.title.trim());
    if (chosen.length === 0 || !importTargetSubjectId) return;
    for (const item of chosen) {
      onAddRecord({
        subjectId: importTargetSubjectId,
        experimentNumber: item.experimentNumber,
        title: item.title.trim(),
        date: getTodayISO(),
        stage: 'Pending',
        maxMarks: item.maxMarks ?? 10,
        note: item.note?.trim() || undefined,
      });
    }
    setImportModalOpen(false);
    setReviewLabs([]);
  };

  return (
    <div className="space-y-6">
      <input
        ref={labFileInputRef}
        type="file"
        accept=".pdf,image/*,.txt,.md,.csv"
        onChange={handleLabFileUpload}
        className="hidden"
      />
      {/* Header & KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Experiments Logged</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {stats.total}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Viva Cleared</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
            {stats.vivaCleared}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Pending Submission</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-1">
            {stats.pendingAction}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Lab Score Avg</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {stats.avgPct !== null ? `${stats.avgPct}%` : '—'}
          </div>
        </div>
      </div>

      {/* Add Experiment Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Log Practical / Lab Experiment · {semesterName}
          </h2>
          <button
            type="button"
            onClick={() => labFileInputRef.current?.click()}
            className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <FileUp className="w-3.5 h-3.5 text-accent" /> Scan Lab Manual / Photo
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <select
            value={effectiveSubjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            aria-label="Course"
            className="lg:col-span-3 text-xs px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          >
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} — {s.name}
              </option>
            ))}
          </select>

          <input
            type="number"
            min={1}
            value={expNum}
            onChange={(e) => setExpNum(Number(e.target.value) || 1)}
            placeholder="Exp #"
            aria-label="Experiment number"
            className="lg:col-span-1 text-xs font-mono px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          />

          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Experiment title (e.g., Dijkstra Shortest Path Lab)"
            className="lg:col-span-4 text-xs px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            required
          />

          <select
            value={stage}
            onChange={(e) => setStage(e.target.value as LabStage)}
            aria-label="Stage"
            className="lg:col-span-2 text-xs px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          >
            {LAB_STAGES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <button
            type="submit"
            disabled={subjects.length === 0}
            className="lg:col-span-2 px-4 py-2 text-xs font-medium bg-accent text-white rounded-md disabled:opacity-40 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" /> Add Record
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            aria-label="Lab date"
            className="text-xs font-mono px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          />
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <span className="whitespace-nowrap">Max Marks:</span>
            <input
              type="number"
              min={1}
              value={maxMarks}
              onChange={(e) => setMaxMarks(Number(e.target.value) || 10)}
              className="w-20 text-xs font-mono px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional note (e.g., Need TA sign-off)"
            className="text-xs px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          />
        </div>
      </form>

      {/* Lab Ledger Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Practical Record &amp; Viva Status
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filterSubjectId}
              onChange={(e) => setFilterSubjectId(e.target.value)}
              aria-label="Filter by subject"
              className="text-xs px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              <option value="all">All Subjects</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code}
                </option>
              ))}
            </select>
            <select
              value={filterStage}
              onChange={(e) => setFilterStage(e.target.value as 'all' | LabStage)}
              aria-label="Filter by stage"
              className="text-xs px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              <option value="all">All Stages</option>
              {LAB_STAGES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <FlaskConical className="w-7 h-7 text-slate-400 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              No lab records match this filter
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-4">Exp</th>
                  <th className="py-2.5 px-4">Course</th>
                  <th className="py-2.5 px-4">Experiment Title</th>
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4">Progress Stage</th>
                  <th className="py-2.5 px-4">Marks</th>
                  <th className="py-2.5 px-4 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {filtered.map((rec) => {
                  const subj = subjectMap.get(rec.subjectId);
                  const accent = subj
                    ? ACCENT_STYLES[subj.accent] ?? ACCENT_STYLES.cobalt
                    : ACCENT_STYLES.slate;
                  return (
                    <tr key={rec.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                      <td className="py-3 px-4 font-mono text-xs text-slate-500 dark:text-slate-400">
                        #{String(rec.experimentNumber).padStart(2, '0')}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-mono text-slate-700 dark:text-slate-300">
                          <span className={`w-1.5 h-1.5 rounded-xs ${accent.dot}`} />
                          {subj?.code ?? 'LAB'}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          {rec.title}
                        </div>
                        {rec.note ? (
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {rec.note}
                          </div>
                        ) : null}
                      </td>
                      <td className="py-3 px-4 text-xs font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatShortDate(rec.date)}
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={rec.stage}
                          onChange={(e) =>
                            onUpdateRecord({ ...rec, stage: e.target.value as LabStage })
                          }
                          className={`text-xs font-medium px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 ${STAGE_TEXT_CLASS[rec.stage]}`}
                        >
                          {LAB_STAGES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4 text-xs font-mono whitespace-nowrap">
                        <input
                          type="number"
                          min={0}
                          max={rec.maxMarks ?? 100}
                          step="0.5"
                          value={rec.marks ?? ''}
                          placeholder="—"
                          onChange={(e) => {
                            const val = e.target.value === '' ? null : Number(e.target.value);
                            onUpdateRecord({ ...rec, marks: val });
                          }}
                          className="w-14 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-right font-mono"
                        />
                        <span className="text-slate-400 ml-1">/ {rec.maxMarks ?? 10}</span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteRecord(rec.id)}
                          className="p-1 text-slate-400 hover:text-rose-600"
                          aria-label={`Delete ${rec.title}`}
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
        )}
      </div>

      {/* Lab Manual Scan & Import Modal */}
      {importModalOpen ? (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-lab-title"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-lg w-full max-w-3xl max-h-[90dvh] flex flex-col p-5 sm:p-6 pb-safe mobile-sheet-enter">
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-3 sm:hidden shrink-0" />
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 id="import-lab-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Import Lab Experiments · {importFileName}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  AI scanned your lab manual or experiment sheet — review items before adding
                </p>
              </div>
              <div className="flex items-center gap-2">
                {lastPrepared && onOpenAiReader ? (
                  <button
                    type="button"
                    onClick={() => {
                      setImportModalOpen(false);
                      onOpenAiReader(lastPrepared, importTargetSubjectId);
                    }}
                    className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-accent hover:bg-accent-soft inline-flex items-center gap-1"
                  >
                    <ScanText className="w-3.5 h-3.5" /> Read &amp; Ask AI
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setImportModalOpen(false)}
                  className="p-1 text-slate-400 hover:text-slate-700"
                  aria-label="Close modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto py-4 space-y-3">
              {isParsingLabFile ? (
                <div className="py-12 text-center space-y-2">
                  <Loader2 className="w-6 h-6 animate-spin text-accent mx-auto" />
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Reading lab manual &amp; extracting experiments...
                  </p>
                </div>
              ) : importError ? (
                <div className="p-4 rounded-md bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">Could not extract lab experiments</div>
                    <p className="mt-1">{importError}</p>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Assign extracted experiments to:
                    </span>
                    <select
                      value={importTargetSubjectId}
                      onChange={(e) => setImportTargetSubjectId(e.target.value)}
                      className="text-xs px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                    >
                      {subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.code} — {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    {reviewLabs.map((row, idx) => (
                      <div
                        key={idx}
                        className={`p-3 rounded-md border text-xs space-y-2 ${
                          row.selected
                            ? 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/30'
                            : 'border-slate-100 dark:border-slate-800 opacity-50'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={row.selected}
                            onChange={(e) =>
                              setReviewLabs((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, selected: e.target.checked } : r))
                              )
                            }
                          />
                          <span className="font-mono text-slate-500">Exp #{row.experimentNumber}</span>
                          <input
                            type="text"
                            value={row.title}
                            onChange={(e) =>
                              setReviewLabs((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, title: e.target.value } : r))
                              )
                            }
                            className="flex-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-medium"
                          />
                        </div>
                        {row.note ? (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 pl-6">{row.note}</p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <button
                type="button"
                onClick={() => labFileInputRef.current?.click()}
                className="text-xs font-medium text-accent hover:underline"
              >
                Choose Another File
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setImportModalOpen(false)}
                  className="px-3.5 py-2 text-xs text-slate-600 dark:text-slate-300 rounded-md"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isParsingLabFile || reviewLabs.filter((r) => r.selected).length === 0 || !importTargetSubjectId}
                  onClick={handleConfirmLabImport}
                  className="px-4 py-2 text-xs font-medium bg-accent disabled:opacity-40 text-white rounded-md"
                >
                  Import {reviewLabs.filter((r) => r.selected).length} Experiments
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
