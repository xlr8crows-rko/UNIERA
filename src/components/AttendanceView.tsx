import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Edit3,
  History,
  Plus,
  Slash,
  Trash2,
  X,
} from 'lucide-react';
import {
  AttendanceEntry,
  AttendanceStatus,
  ClassType,
  Subject,
} from '../types/academic';
import { computeAttendanceStats } from '../utils/gpa';
import { ACCENT_STYLES, formatReadableDate, getTodayISO } from '../utils/formatting';

interface AttendanceViewProps {
  semesterName: string;
  subjects: Subject[];
  attendance: AttendanceEntry[];
  onLogAttendance: (
    subjectId: string,
    status: AttendanceStatus,
    classType: ClassType,
    note?: string,
    date?: string
  ) => void;
  onUpdateAttendanceEntry: (entry: AttendanceEntry) => void;
  onDeleteAttendanceEntry: (id: string) => void;
  onUpdateTargetAttendance: (subjectId: string, target: number) => void;
}

export const AttendanceView: React.FC<AttendanceViewProps> = ({
  semesterName,
  subjects,
  attendance,
  onLogAttendance,
  onUpdateAttendanceEntry,
  onDeleteAttendanceEntry,
  onUpdateTargetAttendance,
}) => {
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(subjects[0]?.id ?? '');
  const [logDate, setLogDate] = useState(getTodayISO());
  const [logClassType, setLogClassType] = useState<ClassType>('Lecture');
  const [logNote, setLogNote] = useState('');

  // Inline edit state for logged session history entries
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editStatus, setEditStatus] = useState<AttendanceStatus>('Present');
  const [editClassType, setEditClassType] = useState<ClassType>('Lecture');
  const [editNote, setEditNote] = useState('');

  const effectiveSelectedId = subjects.some((s) => s.id === selectedSubjectId)
    ? selectedSubjectId
    : subjects[0]?.id ?? '';

  const subjectStats = useMemo(() => {
    return subjects.map((subj) => {
      const entries = attendance.filter((a) => a.subjectId === subj.id);
      return {
        subject: subj,
        entries,
        stats: computeAttendanceStats(entries, subj.targetAttendance),
      };
    });
  }, [subjects, attendance]);

  const totalAttended = subjectStats.reduce((s, x) => s + x.stats.attended, 0);
  const totalConducted = subjectStats.reduce((s, x) => s + x.stats.conducted, 0);
  const overallPct =
    totalConducted > 0 ? Number(((totalAttended / totalConducted) * 100).toFixed(1)) : null;

  const selectedData = subjectStats.find((s) => s.subject.id === effectiveSelectedId);
  const sortedLogs = useMemo(() => {
    if (!selectedData) return [];
    return [...selectedData.entries].sort((a, b) => b.date.localeCompare(a.date));
  }, [selectedData]);

  const handleCustomLog = (status: AttendanceStatus) => {
    if (!effectiveSelectedId) return;
    onLogAttendance(effectiveSelectedId, status, logClassType, logNote.trim() || undefined, logDate);
    setLogNote('');
  };

  const startEditEntry = (entry: AttendanceEntry) => {
    setEditingEntryId(entry.id);
    setEditDate(entry.date);
    setEditStatus(entry.status);
    setEditClassType(entry.classType);
    setEditNote(entry.note ?? '');
  };

  const saveEditEntry = (entry: AttendanceEntry) => {
    if (!editDate) return;
    onUpdateAttendanceEntry({
      ...entry,
      date: editDate,
      status: editStatus,
      classType: editClassType,
      note: editNote.trim() || undefined,
    });
    setEditingEntryId(null);
  };

  return (
    <div className="space-y-6">
      {/* Header Summary Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Class Attendance Log · {semesterName}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Track attended vs. conducted sessions and calculate safe skip margins or recovery targets
          </p>
        </div>

        <div className="flex items-center gap-6 shrink-0">
          <div className="sm:text-right">
            <div className="text-xs text-slate-500 dark:text-slate-400">Overall Attendance</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {overallPct !== null ? `${overallPct}%` : '—'}{' '}
              <span className="text-xs font-normal text-slate-400">
                ({totalAttended}/{totalConducted})
              </span>
            </div>
          </div>
        </div>
      </div>

      {subjects.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-12 text-center text-sm text-slate-500 dark:text-slate-400">
          No subjects found in this semester. Add subjects first to start logging attendance.
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Subject Attendance List (7 cols) */}
          <div className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800/80">
            {subjectStats.map(({ subject, stats }) => {
              const accent = ACCENT_STYLES[subject.accent] ?? ACCENT_STYLES.cobalt;
              const isSelected = subject.id === effectiveSelectedId;
              const pct = stats.percentage ?? 0;

              return (
                <div
                  key={subject.id}
                  onClick={() => setSelectedSubjectId(subject.id)}
                  className={`p-5 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-slate-50/90 dark:bg-slate-800/40'
                      : 'hover:bg-slate-50/50 dark:hover:bg-slate-800/20'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-xs shrink-0 ${accent.dot}`} />
                        <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                          {subject.code}
                        </span>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {subject.name}
                        </h3>
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        <span>
                          Attended {stats.attended} / {stats.conducted}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{stats.cancelled} cancelled</span>
                        <span aria-hidden="true">·</span>
                        <span>Target {subject.targetAttendance}%</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                      <div className="sm:text-right">
                        <div
                          className={`text-lg font-semibold font-mono tabular-nums ${
                            stats.status === 'shortage'
                              ? 'text-rose-600 dark:text-rose-400'
                              : stats.status === 'warning'
                              ? 'text-amber-700 dark:text-amber-400'
                              : stats.status === 'safe'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-400'
                          }`}
                        >
                          {stats.percentage !== null ? `${stats.percentage}%` : '—'}
                        </div>
                      </div>

                      {/* Quick 1-click attendance buttons */}
                      <div
                        className="flex items-center gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => onLogAttendance(subject.id, 'Present', 'Lecture')}
                          title="Log Present"
                          className="px-3 py-2 sm:px-2.5 sm:py-1.5 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 hover:border-emerald-600 transition-colors inline-flex items-center gap-1 active:scale-95"
                        >
                          <Check className="w-3.5 h-3.5" /> +1
                        </button>
                        <button
                          type="button"
                          onClick={() => onLogAttendance(subject.id, 'Absent', 'Lecture')}
                          title="Log Absent"
                          className="px-3 py-2 sm:px-2.5 sm:py-1.5 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-rose-600 dark:text-rose-400 hover:border-rose-600 transition-colors inline-flex items-center gap-1 active:scale-95"
                        >
                          <X className="w-3.5 h-3.5" /> Miss
                        </button>
                        <button
                          type="button"
                          onClick={() => onLogAttendance(subject.id, 'Cancelled', 'Lecture')}
                          title="Log Cancelled Class"
                          className="px-2.5 py-2 sm:px-2 sm:py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors active:scale-95"
                          aria-label={`Mark ${subject.name} class cancelled`}
                        >
                          <Slash className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Progress bar & smart guidance */}
                  <div className="mt-3">
                    <div className="relative h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-sm overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          stats.status === 'shortage'
                            ? 'bg-rose-600'
                            : stats.status === 'warning'
                            ? 'bg-amber-600'
                            : 'bg-emerald-600'
                        }`}
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                    <div className="mt-2 flex items-center justify-between text-xs">
                      {stats.status === 'unlogged' ? (
                        <span className="text-slate-400">No classes logged yet</span>
                      ) : stats.status === 'shortage' ? (
                        <span className="text-rose-600 dark:text-rose-400 font-medium inline-flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Shortage: Attend next {stats.needToAttend} consecutive classes to hit{' '}
                          {subject.targetAttendance}%
                        </span>
                      ) : (
                        <span className="text-slate-600 dark:text-slate-300 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          {stats.canSkip > 0
                            ? `Safe margin: You can miss up to ${stats.canSkip} upcoming ${
                                stats.canSkip === 1 ? 'class' : 'classes'
                              } and stay at ${subject.targetAttendance}%+`
                            : `On the edge: Attend the next class to build a buffer above ${subject.targetAttendance}%`}
                        </span>
                      )}
                      <span className="text-slate-400 font-mono text-[11px] hidden sm:inline">
                        {isSelected ? 'Viewing log' : 'Click for log'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Selected Subject Dated Log & Custom Entry Panel (5 cols) */}
          <div className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col">
            {selectedData ? (
              <>
                <div className="p-5 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        {selectedData.subject.code} · Attendance Register
                      </div>
                      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                        {selectedData.subject.name}
                      </h3>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <label className="text-xs text-slate-500 dark:text-slate-400">
                        Target %
                      </label>
                      <input
                        type="number"
                        min={50}
                        max={100}
                        value={selectedData.subject.targetAttendance}
                        onChange={(e) =>
                          onUpdateTargetAttendance(
                            selectedData.subject.id,
                            Math.min(100, Math.max(50, Number(e.target.value) || 75))
                          )
                        }
                        className="w-16 text-xs font-mono px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-right"
                      />
                    </div>
                  </div>

                  {/* Custom Dated Entry Form */}
                  <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                          Date
                        </label>
                        <input
                          type="date"
                          value={logDate}
                          onChange={(e) => setLogDate(e.target.value)}
                          className="w-full text-xs font-mono px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                          Session Type
                        </label>
                        <select
                          value={logClassType}
                          onChange={(e) => setLogClassType(e.target.value as ClassType)}
                          className="w-full text-xs px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                        >
                          <option value="Lecture">Lecture</option>
                          <option value="Lab">Lab</option>
                          <option value="Tutorial">Tutorial</option>
                          <option value="Seminar">Seminar</option>
                        </select>
                      </div>
                    </div>

                    <input
                      type="text"
                      value={logNote}
                      onChange={(e) => setLogNote(e.target.value)}
                      placeholder="Optional note (e.g., Topic covered or medical leave)"
                      className="w-full text-xs px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    />

                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => handleCustomLog('Present')}
                        className="py-2 text-xs font-medium rounded bg-emerald-700 hover:bg-emerald-800 text-white transition-colors inline-flex items-center justify-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" /> Present
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCustomLog('Absent')}
                        className="py-2 text-xs font-medium rounded bg-rose-600 hover:bg-rose-700 text-white transition-colors inline-flex items-center justify-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" /> Absent
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCustomLog('Cancelled')}
                        className="py-2 text-xs font-medium rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        Cancelled
                      </button>
                    </div>
                  </div>
                </div>

                {/* History List */}
                <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <History className="w-3.5 h-3.5" /> Session History ({sortedLogs.length})
                  </span>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800/80 max-h-[420px] overflow-y-auto">
                  {sortedLogs.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-400">
                      No dated entries recorded for this subject yet.
                    </div>
                  ) : (
                    sortedLogs.map((entry) => {
                      const isEditing = editingEntryId === entry.id;
                      if (isEditing) {
                        return (
                          <div
                            key={entry.id}
                            className="px-4 sm:px-5 py-3 bg-slate-50/90 dark:bg-slate-800/40 space-y-2.5 text-xs"
                          >
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <div>
                                <label className="block text-[10px] text-slate-500 dark:text-slate-400 mb-0.5">
                                  Date
                                </label>
                                <input
                                  type="date"
                                  value={editDate}
                                  onChange={(e) => setEditDate(e.target.value)}
                                  aria-label="Edit session date"
                                  className="w-full text-xs font-mono px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] text-slate-500 dark:text-slate-400 mb-0.5">
                                  Status
                                </label>
                                <select
                                  value={editStatus}
                                  onChange={(e) => setEditStatus(e.target.value as AttendanceStatus)}
                                  aria-label="Edit attendance status"
                                  className="w-full text-xs px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                                >
                                  <option value="Present">Present</option>
                                  <option value="Absent">Absent</option>
                                  <option value="Cancelled">Cancelled</option>
                                </select>
                              </div>
                              <div>
                                <label className="block text-[10px] text-slate-500 dark:text-slate-400 mb-0.5">
                                  Type
                                </label>
                                <select
                                  value={editClassType}
                                  onChange={(e) => setEditClassType(e.target.value as ClassType)}
                                  aria-label="Edit session type"
                                  className="w-full text-xs px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                                >
                                  <option value="Lecture">Lecture</option>
                                  <option value="Lab">Lab</option>
                                  <option value="Tutorial">Tutorial</option>
                                  <option value="Seminar">Seminar</option>
                                </select>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={editNote}
                                onChange={(e) => setEditNote(e.target.value)}
                                placeholder="Note (optional)"
                                className="flex-1 text-xs px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                              />
                              <button
                                type="button"
                                onClick={() => saveEditEntry(entry)}
                                className="px-2.5 py-1 rounded bg-accent text-white font-medium inline-flex items-center gap-1 whitespace-nowrap"
                              >
                                <Check className="w-3 h-3" /> Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingEntryId(null)}
                                className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={entry.id}
                          className="px-5 py-2.5 flex items-center justify-between gap-3 text-xs hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span
                                className={`font-semibold ${
                                  entry.status === 'Present'
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : entry.status === 'Absent'
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-slate-500'
                                }`}
                              >
                                {entry.status}
                              </span>
                              <span className="text-slate-400">·</span>
                              <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                                {formatReadableDate(entry.date)}
                              </span>
                              <span className="text-slate-400">·</span>
                              <span className="text-slate-500 dark:text-slate-400">
                                {entry.classType}
                              </span>
                            </div>
                            {entry.note ? (
                              <p className="text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                {entry.note}
                              </p>
                            ) : null}
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => startEditEntry(entry)}
                              className="p-1 text-slate-400 hover:text-accent"
                              title="Edit date or session details"
                              aria-label="Edit attendance entry"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteAttendanceEntry(entry.id)}
                              className="p-1 text-slate-400 hover:text-rose-600"
                              aria-label="Delete attendance entry"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};
