import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  Clock,
  Download,
  Edit3,
  ImagePlus,
  Loader2,
  MapPin,
  Plus,
  ScanText,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ClassType, ScheduleSlot, Subject } from '../types/academic';
import { ACCENT_STYLES, DAY_NAMES, DAY_SHORT, formatTime12h } from '../utils/formatting';
import { exportTimetableToICS } from '../utils/calendarExport';
import { PreparedFilePayload, prepareFileForAI } from '../utils/fileUpload';

export interface ImportedTimetableSlot {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  subjectCode: string;
  subjectName: string;
  classType: ClassType;
  room: string;
}

interface ReviewSlotRow extends ImportedTimetableSlot {
  _key: string;
  selected: boolean;
}

interface TimetableViewProps {
  semesterName: string;
  subjects: Subject[];
  schedule: ScheduleSlot[];
  onAddSlot: (slot: Omit<ScheduleSlot, 'id' | 'semesterId'>) => void;
  onUpdateSlot: (slot: ScheduleSlot) => void;
  onDeleteSlot: (id: string) => void;
  onImportScheduleSlots: (slots: ImportedTimetableSlot[]) => void;
  onOpenAiReader?: (prepared: PreparedFilePayload) => void;
}

const WEEKDAYS_MON_SAT = [1, 2, 3, 4, 5, 6];

function timesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart < bEnd && bStart < aEnd;
}

function normalizeClassType(val?: string): ClassType {
  const lower = (val ?? '').toLowerCase();
  if (lower.includes('lab') || lower.includes('prac')) return 'Lab';
  if (lower.includes('tut')) return 'Tutorial';
  if (lower.includes('sem')) return 'Seminar';
  return 'Lecture';
}

export const TimetableView: React.FC<TimetableViewProps> = ({
  semesterName,
  subjects,
  schedule,
  onAddSlot,
  onUpdateSlot,
  onDeleteSlot,
  onImportScheduleSlots,
  onOpenAiReader,
}) => {
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [includeSaturday, setIncludeSaturday] = useState<boolean>(
    schedule.some((s) => s.dayOfWeek === 6)
  );
  const [filterSubjectId, setFilterSubjectId] = useState<string>('all');
  const [editingSlot, setEditingSlot] = useState<ScheduleSlot | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Add/Edit Form state
  const [formSubjectId, setFormSubjectId] = useState(subjects[0]?.id ?? '');
  const [formDay, setFormDay] = useState<number>(1);
  const [formStart, setFormStart] = useState('09:00');
  const [formEnd, setFormEnd] = useState('10:00');
  const [formType, setFormType] = useState<ClassType>('Lecture');
  const [formRoom, setFormRoom] = useState('');

  // Photo Import Modal state
  const [isPhotoModalOpen, setIsPhotoModalOpen] = useState(false);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [lastPrepared, setLastPrepared] = useState<PreparedFilePayload | null>(null);
  const [isParsingPhoto, setIsParsingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [extractedRows, setExtractedRows] = useState<ReviewSlotRow[]>([]);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const filteredSchedule = useMemo(() => {
    return schedule
      .filter((s) => (filterSubjectId === 'all' ? true : s.subjectId === filterSubjectId))
      .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime));
  }, [schedule, filterSubjectId]);

  const conflictIds = useMemo(() => {
    const conflicts = new Set<string>();
    for (let i = 0; i < schedule.length; i++) {
      for (let j = i + 1; j < schedule.length; j++) {
        const a = schedule[i];
        const b = schedule[j];
        if (a.dayOfWeek === b.dayOfWeek && timesOverlap(a.startTime, a.endTime, b.startTime, b.endTime)) {
          conflicts.add(a.id);
          conflicts.add(b.id);
        }
      }
    }
    return conflicts;
  }, [schedule]);

  const openAddModal = (day = 1) => {
    setEditingSlot(null);
    const firstSubj = subjects[0];
    setFormSubjectId(firstSubj?.id ?? '');
    setFormDay(day);
    setFormStart('09:00');
    setFormEnd('10:00');
    setFormType('Lecture');
    setFormRoom(firstSubj?.room ?? '');
    setIsModalOpen(true);
  };

  const openEditModal = (slot: ScheduleSlot) => {
    setEditingSlot(slot);
    setFormSubjectId(slot.subjectId);
    setFormDay(slot.dayOfWeek);
    setFormStart(slot.startTime);
    setFormEnd(slot.endTime);
    setFormType(slot.classType);
    setFormRoom(slot.room);
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formSubjectId || !formStart || !formEnd || formStart >= formEnd) return;
    const room = formRoom.trim() || subjectMap.get(formSubjectId)?.room || 'TBA';
    if (editingSlot) {
      onUpdateSlot({
        ...editingSlot,
        subjectId: formSubjectId,
        dayOfWeek: formDay,
        startTime: formStart,
        endTime: formEnd,
        classType: formType,
        room,
      });
    } else {
      onAddSlot({
        subjectId: formSubjectId,
        dayOfWeek: formDay,
        startTime: formStart,
        endTime: formEnd,
        classType: formType,
        room,
      });
    }
    setIsModalOpen(false);
  };

  const openPhotoModal = () => {
    setPhotoError(null);
    setPhotoPreviewUrl(null);
    setExtractedRows([]);
    setIsPhotoModalOpen(true);
  };

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setPhotoError(null);
    setExtractedRows([]);
    setPhotoPreviewUrl(null);
    setLastPrepared(null);
    setIsParsingPhoto(true);

    try {
      const prepared = await prepareFileForAI(file);
      setLastPrepared(prepared);
      if (prepared.previewUrl) {
        setPhotoPreviewUrl(prepared.previewUrl);
      }

      const res = await fetch('/api/parse-timetable', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(prepared.bodyPayload),
      });
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload?.error || 'Failed to read timetable file.');
      }

      const rawSlots = Array.isArray(payload?.slots) ? payload.slots : [];
      if (rawSlots.length === 0) {
        setPhotoError('No class sessions were detected in that file. Try a clearer image, PDF, or CSV.');
        return;
      }

      const normalized: ReviewSlotRow[] = rawSlots.map((item: Record<string, unknown>, idx: number) => ({
        _key: `imp-${idx}-${Date.now()}`,
        selected: true,
        dayOfWeek: Math.min(6, Math.max(0, Number(item.dayOfWeek) || 1)),
        startTime: typeof item.startTime === 'string' && /^\d{2}:\d{2}$/.test(item.startTime)
          ? item.startTime
          : '09:00',
        endTime: typeof item.endTime === 'string' && /^\d{2}:\d{2}$/.test(item.endTime)
          ? item.endTime
          : '10:00',
        subjectCode: String(item.subjectCode || '').trim().toUpperCase() || `CRS${idx + 1}`,
        subjectName: String(item.subjectName || 'Untitled Course').trim(),
        classType: normalizeClassType(String(item.classType || 'Lecture')),
        room: String(item.room || 'TBA').trim() || 'TBA',
      }));
      setExtractedRows(normalized);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Unable to process timetable file.');
    } finally {
      setIsParsingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const handleConfirmPhotoImport = () => {
    const chosen = extractedRows.filter((r) => r.selected);
    if (chosen.length === 0) return;
    if (chosen.some((r) => r.dayOfWeek === 6)) {
      setIncludeSaturday(true);
    }
    onImportScheduleSlots(
      chosen.map(({ _key, selected, ...rest }) => rest)
    );
    setIsPhotoModalOpen(false);
  };

  const matchExistingSubject = (code: string, name: string): Subject | undefined => {
    const cleanCode = code.trim().toLowerCase();
    const cleanName = name.trim().toLowerCase();
    return subjects.find(
      (s) =>
        (cleanCode && s.code.toLowerCase() === cleanCode) ||
        (cleanName && s.name.toLowerCase() === cleanName)
    );
  };

  const visibleDays = includeSaturday ? WEEKDAYS_MON_SAT : WEEKDAYS_MON_SAT.slice(0, 5);
  const todayDow = new Date().getDay();

  const totalWeeklyHours = useMemo(() => {
    let mins = 0;
    for (const slot of filteredSchedule) {
      const [sh, sm] = slot.startTime.split(':').map(Number);
      const [eh, em] = slot.endTime.split(':').map(Number);
      mins += Math.max(0, eh * 60 + em - (sh * 60 + sm));
    }
    return (mins / 60).toFixed(1);
  }, [filteredSchedule]);

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Weekly Class Schedule · {semesterName}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
            {filteredSchedule.length} sessions · {totalWeeklyHours} hrs/week
            {conflictIds.size > 0 ? (
              <span className="text-rose-600 dark:text-rose-400 ml-2 font-sans font-medium">
                · {conflictIds.size} overlapping slots detected
              </span>
            ) : null}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={filterSubjectId}
            onChange={(e) => setFilterSubjectId(e.target.value)}
            aria-label="Filter timetable by subject"
            className="text-xs px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
          >
            <option value="all">All Subjects</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} — {s.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setIncludeSaturday((v) => !v)}
            className={`text-xs px-3 py-2 rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              includeSaturday
                ? 'border-accent text-accent bg-accent-soft'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            {includeSaturday ? 'Mon–Sat' : 'Mon–Fri'}
          </button>

          <button
            type="button"
            onClick={openPhotoModal}
            className="text-xs px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            title="Upload an image or screenshot of your university timetable"
          >
            <ImagePlus className="w-3.5 h-3.5 text-accent" /> Upload Photo
          </button>

          <button
            type="button"
            disabled={schedule.length === 0}
            onClick={() => exportTimetableToICS(semesterName, schedule, subjects)}
            className="text-xs px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            title="Download .ics calendar file for Google/Apple Calendar"
          >
            <Download className="w-3.5 h-3.5" /> Export .ics
          </button>

          <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                viewMode === 'grid'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Week Grid
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                viewMode === 'list'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              List
            </button>
          </div>

          <button
            type="button"
            disabled={subjects.length === 0}
            onClick={() => openAddModal(1)}
            className="px-4 py-2 text-xs font-medium bg-accent disabled:opacity-40 text-white rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" /> Add Class
          </button>
        </div>
      </div>

      {subjects.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-12 text-center">
          <Calendar className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Add subjects or upload a timetable photo
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
            Upload a screenshot or photo of your department timetable to extract courses and class slots automatically, or add courses manually first.
          </p>
          <button
            type="button"
            onClick={openPhotoModal}
            className="mt-4 px-4 py-2 text-xs font-medium bg-accent text-white rounded-md inline-flex items-center gap-1.5"
          >
            <ImagePlus className="w-3.5 h-3.5" /> Upload Timetable Photo
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        <div
          className={`grid grid-cols-1 md:grid-cols-2 ${
            includeSaturday ? 'xl:grid-cols-6' : 'xl:grid-cols-5'
          } gap-4`}
        >
          {visibleDays.map((day) => {
            const daySlots = filteredSchedule.filter((s) => s.dayOfWeek === day);
            const isToday = day === todayDow;
            return (
              <div
                key={day}
                className={`bg-white dark:bg-slate-900 border rounded-lg flex flex-col ${
                  isToday
                    ? 'border-accent'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {DAY_NAMES[day]}
                    </span>
                    {isToday ? (
                      <span className="text-[11px] font-medium text-accent">
                        Today
                      </span>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => openAddModal(day)}
                    className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded transition-colors"
                    title={`Add class on ${DAY_SHORT[day]}`}
                    aria-label={`Add class on ${DAY_NAMES[day]}`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800/80 flex-1">
                  {daySlots.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-400">Free day</div>
                  ) : (
                    daySlots.map((slot) => {
                      const subj = subjectMap.get(slot.subjectId);
                      if (!subj) return null;
                      const accent = ACCENT_STYLES[subj.accent] ?? ACCENT_STYLES.cobalt;
                      const hasConflict = conflictIds.has(slot.id);
                      return (
                        <div
                          key={slot.id}
                          className="p-3.5 group hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              {formatTime12h(slot.startTime)} – {formatTime12h(slot.endTime)}
                            </span>
                            <div className="flex items-center gap-1 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                              <button
                                type="button"
                                onClick={() => openEditModal(slot)}
                                className="p-2 lg:p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded"
                                aria-label="Edit class slot"
                              >
                                <Edit3 className="w-3.5 h-3.5 lg:w-3 lg:h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteSlot(slot.id)}
                                className="p-2 lg:p-1 text-slate-400 hover:text-rose-600 rounded"
                                aria-label="Delete class slot"
                              >
                                <Trash2 className="w-3.5 h-3.5 lg:w-3 lg:h-3" />
                              </button>
                            </div>
                          </div>

                          <div className="mt-1.5 flex items-start gap-2">
                            <span className={`w-1.5 h-1.5 rounded-xs mt-1.5 shrink-0 ${accent.dot}`} />
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-slate-900 dark:text-slate-100 leading-snug">
                                {subj.name}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                                <span className="font-mono">{subj.code}</span> · {slot.classType} ·{' '}
                                {slot.room}
                              </p>
                              {hasConflict ? (
                                <p className="text-xs text-rose-600 dark:text-rose-400 mt-1 inline-flex items-center gap-1">
                                  <AlertCircle className="w-3 h-3" /> Time overlap
                                </p>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          {filteredSchedule.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No classes match your current filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/50">
                    <th className="py-2.5 px-5">Day</th>
                    <th className="py-2.5 px-4">Time</th>
                    <th className="py-2.5 px-4">Subject</th>
                    <th className="py-2.5 px-4">Type</th>
                    <th className="py-2.5 px-4">Room</th>
                    <th className="py-2.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                  {filteredSchedule.map((slot) => {
                    const subj = subjectMap.get(slot.subjectId);
                    if (!subj) return null;
                    return (
                      <tr key={slot.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                        <td className="py-3 px-5 font-medium text-slate-900 dark:text-slate-100">
                          {DAY_NAMES[slot.dayOfWeek]}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300">
                          {formatTime12h(slot.startTime)} – {formatTime12h(slot.endTime)}
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-mono text-xs text-slate-500 mr-2">{subj.code}</span>
                          <span className="font-medium text-slate-900 dark:text-slate-100">
                            {subj.name}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                          {slot.classType}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-slate-400" />
                            {slot.room}
                          </span>
                        </td>
                        <td className="py-3 px-5 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEditModal(slot)}
                              className="text-xs text-slate-600 dark:text-slate-300 hover:text-accent"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteSlot(slot.id)}
                              className="text-xs text-rose-600 dark:text-rose-400 hover:underline"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Upload Timetable Photo Modal */}
      {isPhotoModalOpen ? (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="photo-timetable-title"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-lg w-full max-w-4xl max-h-[90dvh] flex flex-col overflow-hidden pb-safe mobile-sheet-enter">
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mt-2.5 sm:hidden shrink-0" />
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h3 id="photo-timetable-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Import Timetable from Photo / Screenshot
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Upload a university timetable grid image; missing courses will be created automatically in {semesterName}.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {lastPrepared && onOpenAiReader ? (
                  <button
                    type="button"
                    onClick={() => {
                      setIsPhotoModalOpen(false);
                      onOpenAiReader(lastPrepared);
                    }}
                    className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-accent hover:bg-accent-soft inline-flex items-center gap-1"
                  >
                    <ScanText className="w-3.5 h-3.5" /> Read &amp; Ask AI
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setIsPhotoModalOpen(false)}
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  aria-label="Close modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*,.pdf,.txt,.md,.csv"
                  onChange={handlePhotoFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={isParsingPhoto}
                  onClick={() => photoInputRef.current?.click()}
                  className="px-4 py-2.5 text-xs font-medium bg-accent text-white rounded-md inline-flex items-center gap-2 disabled:opacity-50"
                >
                  {isParsingPhoto ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Reading Timetable...
                    </>
                  ) : (
                    <>
                      <Upload className="w-3.5 h-3.5" /> Select Timetable Photo or File
                    </>
                  )}
                </button>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Supports PNG, JPG, WebP photos, PDFs, or CSV/TXT timetables.
                </span>
              </div>

              {photoPreviewUrl ? (
                <div className="border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden bg-slate-50 dark:bg-slate-950 max-h-56 flex items-center justify-center">
                  <img
                    src={photoPreviewUrl}
                    alt="Uploaded timetable preview"
                    className="max-h-56 object-contain"
                  />
                </div>
              ) : null}

              {photoError ? (
                <div className="p-3 rounded-md border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{photoError}</span>
                </div>
              ) : null}

              {extractedRows.length > 0 ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Review Extracted Sessions ({extractedRows.filter((r) => r.selected).length}/{extractedRows.length} selected)
                    </h4>
                    <button
                      type="button"
                      onClick={() => {
                        const allSelected = extractedRows.every((r) => r.selected);
                        setExtractedRows((prev) => prev.map((r) => ({ ...r, selected: !allSelected })));
                      }}
                      className="text-xs text-accent hover:underline"
                    >
                      {extractedRows.every((r) => r.selected) ? 'Deselect all' : 'Select all'}
                    </button>
                  </div>

                  <div className="border border-slate-200 dark:border-slate-800 rounded-md overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400">
                          <th className="py-2 px-3 w-8">Add</th>
                          <th className="py-2 px-2">Day</th>
                          <th className="py-2 px-2">Start</th>
                          <th className="py-2 px-2">End</th>
                          <th className="py-2 px-2">Code</th>
                          <th className="py-2 px-2">Subject Name</th>
                          <th className="py-2 px-2">Type</th>
                          <th className="py-2 px-2">Room</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {extractedRows.map((row) => {
                          const existing = matchExistingSubject(row.subjectCode, row.subjectName);
                          return (
                            <tr key={row._key} className={row.selected ? '' : 'opacity-45'}>
                              <td className="py-2 px-3">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExtractedRows((prev) =>
                                      prev.map((r) =>
                                        r._key === row._key ? { ...r, selected: !r.selected } : r
                                      )
                                    )
                                  }
                                  className={`w-4 h-4 rounded border flex items-center justify-center ${
                                    row.selected
                                      ? 'bg-accent border-transparent text-white'
                                      : 'border-slate-300 dark:border-slate-600'
                                  }`}
                                  aria-label={`Toggle ${row.subjectName}`}
                                >
                                  {row.selected ? <Check className="w-3 h-3" /> : null}
                                </button>
                              </td>
                              <td className="py-2 px-2">
                                <select
                                  value={row.dayOfWeek}
                                  onChange={(e) =>
                                    setExtractedRows((prev) =>
                                      prev.map((r) =>
                                        r._key === row._key
                                          ? { ...r, dayOfWeek: Number(e.target.value) }
                                          : r
                                      )
                                    )
                                  }
                                  className="px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                                >
                                  {DAY_SHORT.map((d, i) => (
                                    <option key={d} value={i}>
                                      {d}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="py-2 px-2">
                                <input
                                  type="time"
                                  value={row.startTime}
                                  onChange={(e) =>
                                    setExtractedRows((prev) =>
                                      prev.map((r) =>
                                        r._key === row._key ? { ...r, startTime: e.target.value } : r
                                      )
                                    )
                                  }
                                  className="font-mono px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                                />
                              </td>
                              <td className="py-2 px-2">
                                <input
                                  type="time"
                                  value={row.endTime}
                                  onChange={(e) =>
                                    setExtractedRows((prev) =>
                                      prev.map((r) =>
                                        r._key === row._key ? { ...r, endTime: e.target.value } : r
                                      )
                                    )
                                  }
                                  className="font-mono px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                                />
                              </td>
                              <td className="py-2 px-2">
                                <input
                                  type="text"
                                  value={row.subjectCode}
                                  onChange={(e) =>
                                    setExtractedRows((prev) =>
                                      prev.map((r) =>
                                        r._key === row._key ? { ...r, subjectCode: e.target.value } : r
                                      )
                                    )
                                  }
                                  className="w-20 font-mono px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                                />
                              </td>
                              <td className="py-2 px-2">
                                <input
                                  type="text"
                                  value={row.subjectName}
                                  onChange={(e) =>
                                    setExtractedRows((prev) =>
                                      prev.map((r) =>
                                        r._key === row._key ? { ...r, subjectName: e.target.value } : r
                                      )
                                    )
                                  }
                                  className="w-40 px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                                />
                                <div className="text-[10px] mt-0.5 text-slate-400">
                                  {existing ? `Matches ${existing.code}` : 'New course will be created'}
                                </div>
                              </td>
                              <td className="py-2 px-2">
                                <select
                                  value={row.classType}
                                  onChange={(e) =>
                                    setExtractedRows((prev) =>
                                      prev.map((r) =>
                                        r._key === row._key
                                          ? { ...r, classType: e.target.value as ClassType }
                                          : r
                                      )
                                    )
                                  }
                                  className="px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                                >
                                  <option value="Lecture">Lecture</option>
                                  <option value="Lab">Lab</option>
                                  <option value="Tutorial">Tutorial</option>
                                  <option value="Seminar">Seminar</option>
                                </select>
                              </td>
                              <td className="py-2 px-2">
                                <input
                                  type="text"
                                  value={row.room}
                                  onChange={(e) =>
                                    setExtractedRows((prev) =>
                                      prev.map((r) =>
                                        r._key === row._key ? { ...r, room: e.target.value } : r
                                      )
                                    )
                                  }
                                  className="w-20 px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                                />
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

            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsPhotoModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={extractedRows.filter((r) => r.selected).length === 0}
                onClick={handleConfirmPhotoImport}
                className="px-4 py-2 text-xs font-medium bg-accent text-white rounded-md disabled:opacity-40"
              >
                Import {extractedRows.filter((r) => r.selected).length} Sessions
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Add / Edit Class Modal */}
      {isModalOpen ? (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="class-modal-title"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-lg w-full max-w-md p-5 sm:p-6 max-h-[90dvh] overflow-y-auto pb-safe mobile-sheet-enter">
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-3 sm:hidden" />
            <h3 id="class-modal-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {editingSlot ? 'Edit Class Session' : 'Add Class Session'}
            </h3>
            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Subject
                </label>
                <select
                  value={formSubjectId}
                  onChange={(e) => {
                    setFormSubjectId(e.target.value);
                    const s = subjectMap.get(e.target.value);
                    if (s && !editingSlot) setFormRoom(s.room);
                  }}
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

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Day of Week
                  </label>
                  <select
                    value={formDay}
                    onChange={(e) => setFormDay(Number(e.target.value))}
                    className="w-full text-sm px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    {DAY_NAMES.map((name, idx) => (
                      <option key={name} value={idx}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Session Type
                  </label>
                  <select
                    value={formType}
                    onChange={(e) => setFormType(e.target.value as ClassType)}
                    className="w-full text-sm px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    <option value="Lecture">Lecture</option>
                    <option value="Lab">Lab</option>
                    <option value="Tutorial">Tutorial</option>
                    <option value="Seminar">Seminar</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Start Time
                  </label>
                  <input
                    type="time"
                    value={formStart}
                    onChange={(e) => setFormStart(e.target.value)}
                    className="w-full text-sm font-mono px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    End Time
                  </label>
                  <input
                    type="time"
                    value={formEnd}
                    onChange={(e) => setFormEnd(e.target.value)}
                    className="w-full text-sm font-mono px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    required
                  />
                </div>
              </div>

              {formStart >= formEnd ? (
                <p className="text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" /> End time must be after start time.
                </p>
              ) : null}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Room / Lab / Hall
                </label>
                <input
                  type="text"
                  value={formRoom}
                  onChange={(e) => setFormRoom(e.target.value)}
                  placeholder="e.g., LH-301 or CC-Lab 2"
                  className="w-full text-sm px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium bg-accent text-white rounded-md transition-colors"
                >
                  {editingSlot ? 'Save Changes' : 'Add to Schedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
};
