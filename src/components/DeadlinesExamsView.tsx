import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  Download,
  Edit3,
  FileUp,
  Loader2,
  MapPin,
  Plus,
  ScanText,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  DeadlineCategory,
  DeadlineItem,
  DeadlineStatus,
  PriorityLevel,
  Subject,
} from '../types/academic';
import {
  formatCountdownLabel,
  formatReadableDate,
  formatTime12h,
  getTodayISO,
} from '../utils/formatting';
import { exportDeadlinesToICS } from '../utils/calendarExport';
import { PreparedFilePayload, prepareFileForAI } from '../utils/fileUpload';

export interface ImportedExamItem {
  title: string;
  subjectCode: string;
  subjectName: string;
  category: 'Mid-Sem' | 'Major' | 'Practical' | 'Quiz';
  dueDate: string;
  dueTime: string;
  location?: string;
  weightage?: number;
  notes?: string;
}

interface ReviewExamRow extends ImportedExamItem {
  selected: boolean;
}

interface DeadlinesExamsViewProps {
  semesterName: string;
  subjects: Subject[];
  deadlines: DeadlineItem[];
  onAddDeadline: (item: Omit<DeadlineItem, 'id' | 'semesterId'>) => void;
  onUpdateDeadline: (item: DeadlineItem) => void;
  onDeleteDeadline: (id: string) => void;
  onImportExamDatesheet: (exams: ImportedExamItem[]) => void;
  onOpenAiReader?: (prepared: PreparedFilePayload) => void;
}

const CATEGORIES: DeadlineCategory[] = [
  'Assignment',
  'Lab',
  'Project',
  'Quiz',
  'Mid-Sem',
  'Major',
  'Practical',
];

const EXAM_CATEGORIES = new Set<DeadlineCategory>(['Mid-Sem', 'Major', 'Practical']);

export const DeadlinesExamsView: React.FC<DeadlinesExamsViewProps> = ({
  semesterName,
  subjects,
  deadlines,
  onAddDeadline,
  onUpdateDeadline,
  onDeleteDeadline,
  onImportExamDatesheet,
  onOpenAiReader,
}) => {
  const [tab, setTab] = useState<'all' | 'assignments' | 'exams'>('all');
  const [statusFilter, setStatusFilter] = useState<'active' | 'completed' | 'all'>('active');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<DeadlineItem | null>(null);

  // Datesheet upload modal state
  const datesheetInputRef = useRef<HTMLInputElement>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importFileName, setImportFileName] = useState('');
  const [lastPrepared, setLastPrepared] = useState<PreparedFilePayload | null>(null);
  const [isParsingDatesheet, setIsParsingDatesheet] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [reviewExams, setReviewExams] = useState<ReviewExamRow[]>([]);

  // Form fields
  const [formTitle, setFormTitle] = useState('');
  const [formSubjectId, setFormSubjectId] = useState(subjects[0]?.id ?? '');
  const [formCategory, setFormCategory] = useState<DeadlineCategory>('Assignment');
  const [formDueDate, setFormDueDate] = useState(getTodayISO());
  const [formDueTime, setFormDueTime] = useState('23:59');
  const [formPriority, setFormPriority] = useState<PriorityLevel>('Medium');
  const [formStatus, setFormStatus] = useState<DeadlineStatus>('Pending');
  const [formWeightage, setFormWeightage] = useState<string>('');
  const [formLocation, setFormLocation] = useState('');
  const [formNotes, setFormNotes] = useState('');

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return deadlines
      .filter((item) => {
        if (tab === 'assignments' && EXAM_CATEGORIES.has(item.category)) return false;
        if (tab === 'exams' && !EXAM_CATEGORIES.has(item.category)) return false;
        if (statusFilter === 'active' && item.status === 'Completed') return false;
        if (statusFilter === 'completed' && item.status !== 'Completed') return false;
        if (subjectFilter !== 'all' && item.subjectId !== subjectFilter) return false;
        if (q) {
          const subj = subjectMap.get(item.subjectId);
          const text = `${item.title} ${item.category} ${subj?.code ?? ''} ${subj?.name ?? ''} ${item.location ?? ''}`.toLowerCase();
          if (!text.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.dueTime.localeCompare(b.dueTime));
  }, [deadlines, tab, statusFilter, subjectFilter, searchQuery, subjectMap]);

  const upcomingExams = useMemo(
    () =>
      deadlines
        .filter((d) => EXAM_CATEGORIES.has(d.category) && d.status !== 'Completed')
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    [deadlines]
  );

  const openAddModal = (defaultCat: DeadlineCategory = 'Assignment') => {
    setEditingItem(null);
    setFormTitle('');
    setFormSubjectId(subjects[0]?.id ?? '');
    setFormCategory(defaultCat);
    setFormDueDate(getTodayISO());
    setFormDueTime(EXAM_CATEGORIES.has(defaultCat) ? '09:30' : '23:59');
    setFormPriority(EXAM_CATEGORIES.has(defaultCat) ? 'High' : 'Medium');
    setFormStatus('Pending');
    setFormWeightage(EXAM_CATEGORIES.has(defaultCat) ? '50' : '10');
    setFormLocation('');
    setFormNotes('');
    setIsModalOpen(true);
  };

  const openEditModal = (item: DeadlineItem) => {
    setEditingItem(item);
    setFormTitle(item.title);
    setFormSubjectId(item.subjectId);
    setFormCategory(item.category);
    setFormDueDate(item.dueDate);
    setFormDueTime(item.dueTime);
    setFormPriority(item.priority);
    setFormStatus(item.status);
    setFormWeightage(item.weightage !== undefined ? String(item.weightage) : '');
    setFormLocation(item.location ?? '');
    setFormNotes(item.notes ?? '');
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || !formSubjectId) return;
    const payload = {
      subjectId: formSubjectId,
      title: formTitle.trim(),
      category: formCategory,
      dueDate: formDueDate,
      dueTime: formDueTime,
      priority: formPriority,
      status: formStatus,
      weightage: formWeightage ? Number(formWeightage) : undefined,
      location: formLocation.trim() || undefined,
      notes: formNotes.trim() || undefined,
    };
    if (editingItem) {
      onUpdateDeadline({ ...editingItem, ...payload });
    } else {
      onAddDeadline(payload);
    }
    setIsModalOpen(false);
  };

  const handleDatesheetUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    setImportFileName(file.name);
    setImportError(null);
    setReviewExams([]);
    setLastPrepared(null);
    setIsParsingDatesheet(true);
    setImportModalOpen(true);

    try {
      const prepared = await prepareFileForAI(file);
      setLastPrepared(prepared);
      const res = await fetch('/api/parse-datesheet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(prepared.bodyPayload),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Could not extract exam datesheet.');
      }

      const validCats = new Set(['Mid-Sem', 'Major', 'Practical', 'Quiz']);
      const extracted: ReviewExamRow[] = Array.isArray(json.exams)
        ? json.exams.map((item: Partial<ImportedExamItem>) => ({
            title: String(item.title ?? 'Exam').trim(),
            subjectCode: String(item.subjectCode ?? '').trim().toUpperCase(),
            subjectName: String(item.subjectName ?? 'Course').trim(),
            category: (validCats.has(String(item.category)) ? item.category : 'Major') as ImportedExamItem['category'],
            dueDate: /^\d{4}-\d{2}-\d{2}$/.test(String(item.dueDate ?? ''))
              ? String(item.dueDate)
              : getTodayISO(),
            dueTime: /^\d{2}:\d{2}$/.test(String(item.dueTime ?? ''))
              ? String(item.dueTime)
              : '09:30',
            location: item.location ? String(item.location).trim() : '',
            weightage: typeof item.weightage === 'number' ? item.weightage : undefined,
            notes: item.notes ? String(item.notes).trim() : undefined,
            selected: true,
          }))
        : [];

      if (extracted.length === 0) {
        setImportError('No exam entries were detected in this file. Try a clearer datesheet PDF, screenshot, or text file.');
      } else {
        setReviewExams(extracted);
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to read exam datesheet.');
    } finally {
      setIsParsingDatesheet(false);
    }
  };

  const handleConfirmDatesheetImport = () => {
    const selected = reviewExams
      .filter((r) => r.selected)
      .map(({ selected: _sel, ...rest }) => rest);
    if (selected.length === 0) return;
    onImportExamDatesheet(selected);
    setImportModalOpen(false);
    setReviewExams([]);
  };

  const matchingSubjectForRow = (row: ReviewExamRow) => {
    const c = row.subjectCode.trim().toLowerCase();
    const n = row.subjectName.trim().toLowerCase();
    return subjects.find(
      (s) => (c && s.code.toLowerCase() === c) || (n && s.name.toLowerCase() === n)
    );
  };

  return (
    <div className="space-y-6">
      <input
        ref={datesheetInputRef}
        type="file"
        accept=".pdf,image/*,.txt,.md,.csv"
        onChange={handleDatesheetUpload}
        className="hidden"
      />

      {/* Exam Countdown Strip (when exams exist) */}
      {upcomingExams.length > 0 ? (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Exam Schedule Countdown · {semesterName}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Mid-sems, end-sem majors, and practicals
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => datesheetInputRef.current?.click()}
                className="text-xs font-medium text-accent hover:underline inline-flex items-center gap-1 whitespace-nowrap"
              >
                <FileUp className="w-3.5 h-3.5" /> Import Datesheet File
              </button>
              <button
                type="button"
                disabled={subjects.length === 0}
                onClick={() => openAddModal('Major')}
                className="text-xs font-medium text-accent hover:underline inline-flex items-center gap-1 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" /> Log Exam Date
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {upcomingExams.slice(0, 6).map((exam) => {
              const subj = subjectMap.get(exam.subjectId);
              const cd = formatCountdownLabel(exam.dueDate);
              return (
                <div
                  key={exam.id}
                  className="border border-slate-200 dark:border-slate-800 rounded-md p-3.5 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                      {subj?.code ?? 'Course'} · {exam.category}
                    </div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate mt-0.5">
                      {exam.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
                      {formatReadableDate(exam.dueDate)} · {formatTime12h(exam.dueTime)}
                    </p>
                    {exam.location ? (
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-slate-400" /> {exam.location}
                      </p>
                    ) : null}
                  </div>
                  <div
                    className={`text-xs font-mono tabular-nums font-semibold shrink-0 ${
                      cd.urgency === 'overdue'
                        ? 'text-rose-600 dark:text-rose-400'
                        : cd.urgency === 'soon'
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-accent'
                    }`}
                  >
                    {cd.label}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Filter & Action Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md">
            {(
              [
                ['all', 'All Items'],
                ['assignments', 'Assignments & Labs'],
                ['exams', 'Exams'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  tab === key
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'active' | 'completed' | 'all')}
            aria-label="Filter by completion status"
            className="text-xs px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
          >
            <option value="active">Pending &amp; In Progress</option>
            <option value="completed">Completed</option>
            <option value="all">All Statuses</option>
          </select>

          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            aria-label="Filter by subject"
            className="text-xs px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
          >
            <option value="all">All Subjects</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} — {s.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:flex-initial">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, hall, code..."
              className="w-full sm:w-52 pl-8 pr-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>

          <button
            type="button"
            onClick={() => datesheetInputRef.current?.click()}
            className="px-3 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            title="Upload exam datesheet PDF, photo, or text file"
          >
            <FileUp className="w-3.5 h-3.5 text-accent" /> Import Datesheet
          </button>

          <button
            type="button"
            disabled={deadlines.length === 0}
            onClick={() => exportDeadlinesToICS(semesterName, deadlines, subjects)}
            className="px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            title="Export pending deadlines & exams to .ics calendar"
          >
            <Download className="w-3.5 h-3.5" /> Export .ics
          </button>

          <button
            type="button"
            disabled={subjects.length === 0}
            onClick={() => openAddModal('Assignment')}
            className="px-4 py-2 text-xs font-medium bg-accent disabled:opacity-40 text-white rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" /> Add Deadline / Exam
          </button>
        </div>
      </div>

      {/* Main Deadlines Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        {filteredItems.length === 0 ? (
          <div className="p-12 text-center">
            <Calendar className="w-8 h-8 text-slate-400 mx-auto mb-2.5" />
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              No deadlines or exams match these filters
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Add assignments, lab submissions, mid-sems, or major exam dates to stay ahead.
            </p>
            {subjects.length > 0 ? (
              <button
                type="button"
                onClick={() => openAddModal('Assignment')}
                className="mt-4 px-4 py-2 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-md hover:opacity-90"
              >
                Add First Item
              </button>
            ) : null}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/50">
                  <th className="py-2.5 px-5 w-10">Done</th>
                  <th className="py-2.5 px-4">Item &amp; Notes</th>
                  <th className="py-2.5 px-4">Subject · Type</th>
                  <th className="py-2.5 px-4">Due Date</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Weight</th>
                  <th className="py-2.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {filteredItems.map((item) => {
                  const subj = subjectMap.get(item.subjectId);
                  const countdown = formatCountdownLabel(item.dueDate);
                  const isDone = item.status === 'Completed';
                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      <td className="py-3.5 px-5">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateDeadline({
                              ...item,
                              status: isDone ? 'Pending' : 'Completed',
                            })
                          }
                          className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${
                            isDone
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : 'border-slate-300 dark:border-slate-600 hover:border-accent'
                          }`}
                          aria-label={isDone ? 'Mark pending' : 'Mark completed'}
                        >
                          {isDone ? <Check className="w-3 h-3" /> : null}
                        </button>
                      </td>
                      <td className="py-3.5 px-4 max-w-md">
                        <div
                          className={`font-medium ${
                            isDone
                              ? 'line-through text-slate-400'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {item.title}
                        </div>
                        {item.location || item.notes ? (
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                            {item.location ? `${item.location}` : ''}
                            {item.location && item.notes ? ' · ' : ''}
                            {item.notes ?? ''}
                          </div>
                        ) : null}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        <span className="font-mono text-slate-800 dark:text-slate-200">
                          {subj?.code ?? '—'}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span
                          className={
                            EXAM_CATEGORIES.has(item.category)
                              ? 'font-semibold text-accent'
                              : ''
                          }
                        >
                          {item.category}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>{item.priority} priority</span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="text-xs font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {formatReadableDate(item.dueDate)} · {formatTime12h(item.dueTime)}
                        </div>
                        {!isDone ? (
                          <div
                            className={`text-xs font-mono tabular-nums mt-0.5 ${
                              countdown.urgency === 'overdue'
                                ? 'text-rose-600 dark:text-rose-400 font-medium'
                                : countdown.urgency === 'soon'
                                ? 'text-amber-700 dark:text-amber-400 font-medium'
                                : 'text-slate-400'
                            }`}
                          >
                            {countdown.label}
                          </div>
                        ) : null}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <select
                          value={item.status}
                          onChange={(e) =>
                            onUpdateDeadline({
                              ...item,
                              status: e.target.value as DeadlineStatus,
                            })
                          }
                          aria-label={`Status for ${item.title}`}
                          className="text-xs px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                        >
                          <option value="Pending">Pending</option>
                          <option value="In Progress">In Progress</option>
                          <option value="Completed">Completed</option>
                        </select>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300">
                        {item.weightage !== undefined ? `${item.weightage}%` : '—'}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="p-2 sm:p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100"
                          aria-label={`Edit ${item.title}`}
                        >
                          <Edit3 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteDeadline(item.id)}
                          className="p-2 sm:p-1.5 text-slate-400 hover:text-rose-600"
                          aria-label={`Delete ${item.title}`}
                        >
                          <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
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

      {/* Add / Edit Modal */}
      {isModalOpen ? (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="deadline-modal-title"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-lg w-full max-w-lg p-5 sm:p-6 max-h-[90dvh] overflow-y-auto pb-safe mobile-sheet-enter">
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-3 sm:hidden" />
            <h3
              id="deadline-modal-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              {editingItem ? 'Edit Deadline / Exam' : 'Add Deadline or Exam'}
            </h3>
            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Title
                </label>
                <input
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="e.g., Operating Systems Mid-Sem or Lab 4 Submission"
                  className="w-full text-sm px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Subject
                  </label>
                  <select
                    value={formSubjectId}
                    onChange={(e) => setFormSubjectId(e.target.value)}
                    className="w-full text-sm px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    required
                  >
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Category
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as DeadlineCategory)}
                    className="w-full text-sm px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Due / Exam Date
                  </label>
                  <input
                    type="date"
                    value={formDueDate}
                    onChange={(e) => setFormDueDate(e.target.value)}
                    className="w-full text-sm font-mono px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Time
                  </label>
                  <input
                    type="time"
                    value={formDueTime}
                    onChange={(e) => setFormDueTime(e.target.value)}
                    className="w-full text-sm font-mono px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Priority
                  </label>
                  <select
                    value={formPriority}
                    onChange={(e) => setFormPriority(e.target.value as PriorityLevel)}
                    className="w-full text-sm px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Status
                  </label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as DeadlineStatus)}
                    className="w-full text-sm px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    <option value="Pending">Pending</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Completed">Completed</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Weightage (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={formWeightage}
                    onChange={(e) => setFormWeightage(e.target.value)}
                    placeholder="e.g., 25"
                    className="w-full text-sm font-mono px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Exam Hall / Submission Portal (Optional)
                </label>
                <input
                  type="text"
                  value={formLocation}
                  onChange={(e) => setFormLocation(e.target.value)}
                  placeholder="e.g., Exam Hall A · Seat 42 or Moodle"
                  className="w-full text-sm px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Portions included, allowed calculators, rubric notes..."
                  className="w-full text-sm px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium bg-accent text-white rounded-md"
                >
                  {editingItem ? 'Save Changes' : 'Save Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Exam Datesheet Upload Review Modal */}
      {importModalOpen ? (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="datesheet-import-title"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-lg w-full max-w-3xl p-5 sm:p-6 max-h-[90dvh] flex flex-col pb-safe mobile-sheet-enter">
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-3 sm:hidden shrink-0" />
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3
                  id="datesheet-import-title"
                  className="text-base font-semibold text-slate-900 dark:text-slate-100"
                >
                  Import Exam Datesheet · {importFileName}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Review extracted exam dates, times, and venues. Unmatched course codes will be auto-created in {semesterName}.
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
              {isParsingDatesheet ? (
                <div className="py-12 text-center space-y-3">
                  <Loader2 className="w-7 h-7 animate-spin text-accent mx-auto" />
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Reading exam datesheet...
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Extracting course codes, exam dates, start times, and halls.
                  </p>
                </div>
              ) : importError ? (
                <div className="p-4 rounded-md bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">Could not extract datesheet</div>
                    <p className="mt-1">{importError}</p>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {reviewExams.map((row, idx) => {
                    const matched = matchingSubjectForRow(row);
                    return (
                      <div
                        key={idx}
                        className={`p-3 rounded-md border text-xs space-y-2 ${
                          row.selected
                            ? 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/30'
                            : 'border-slate-100 dark:border-slate-800 opacity-50'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={row.selected}
                              onChange={(e) =>
                                setReviewExams((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, selected: e.target.checked } : r
                                  )
                                )
                              }
                            />
                            <span className="font-mono text-accent">{row.subjectCode || 'COURSE'}</span>
                            <span>{row.subjectName}</span>
                          </label>
                          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                            {matched ? `Matches ${matched.code}` : 'Auto-creates subject'}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                          <input
                            type="text"
                            value={row.title}
                            onChange={(e) =>
                              setReviewExams((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, title: e.target.value } : r))
                              )
                            }
                            placeholder="Exam title"
                            className="sm:col-span-4 px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                          />
                          <select
                            value={row.category}
                            onChange={(e) =>
                              setReviewExams((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? { ...r, category: e.target.value as ImportedExamItem['category'] }
                                    : r
                                )
                              )
                            }
                            className="sm:col-span-2 px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                          >
                            <option value="Mid-Sem">Mid-Sem</option>
                            <option value="Major">Major</option>
                            <option value="Practical">Practical</option>
                            <option value="Quiz">Quiz</option>
                          </select>
                          <input
                            type="date"
                            value={row.dueDate}
                            onChange={(e) =>
                              setReviewExams((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, dueDate: e.target.value } : r))
                              )
                            }
                            className="sm:col-span-2 font-mono px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                          />
                          <input
                            type="time"
                            value={row.dueTime}
                            onChange={(e) =>
                              setReviewExams((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, dueTime: e.target.value } : r))
                              )
                            }
                            className="sm:col-span-2 font-mono px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                          />
                          <input
                            type="text"
                            value={row.location ?? ''}
                            onChange={(e) =>
                              setReviewExams((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, location: e.target.value } : r
                                )
                              )
                            }
                            placeholder="Hall / Room"
                            className="sm:col-span-2 px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => datesheetInputRef.current?.click()}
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
                  disabled={isParsingDatesheet || reviewExams.filter((r) => r.selected).length === 0}
                  onClick={handleConfirmDatesheetImport}
                  className="px-4 py-2 text-xs font-medium bg-accent disabled:opacity-40 text-white rounded-md"
                >
                  Import {reviewExams.filter((r) => r.selected).length} Exam
                  {reviewExams.filter((r) => r.selected).length === 1 ? '' : 's'}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
