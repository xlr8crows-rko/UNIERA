import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  DeadlineItem,
  ScheduleSlot,
  Subject,
  TimeBlock,
} from '../types/academic';
import {
  ACCENT_STYLES,
  DAY_NAMES,
  formatCountdownLabel,
  formatReadableDate,
  formatTime12h,
  getTodayISO,
} from '../utils/formatting';

interface DailyPlannerViewProps {
  semesterName: string;
  subjects: Subject[];
  schedule: ScheduleSlot[];
  deadlines: DeadlineItem[];
  timeBlocks: TimeBlock[];
  onAddBlock: (block: Omit<TimeBlock, 'id' | 'semesterId'>) => void;
  onToggleBlock: (id: string) => void;
  onDeleteBlock: (id: string) => void;
}

function shiftISO(iso: string, deltaDays: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, '0');
  const nd = String(dt.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export const DailyPlannerView: React.FC<DailyPlannerViewProps> = ({
  semesterName,
  subjects,
  schedule,
  deadlines,
  timeBlocks,
  onAddBlock,
  onToggleBlock,
  onDeleteBlock,
}) => {
  const [selectedDate, setSelectedDate] = useState<string>(getTodayISO());
  const [startTime, setStartTime] = useState('17:00');
  const [endTime, setEndTime] = useState('18:30');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<TimeBlock['category']>('Study');
  const [subjectId, setSubjectId] = useState<string>(subjects[0]?.id ?? '');

  const effectiveSubjectId =
    subjectId === ''
      ? ''
      : subjects.some((s) => s.id === subjectId)
      ? subjectId
      : subjects[0]?.id ?? '';

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const selectedDow = useMemo(() => {
    const [y, m, d] = selectedDate.split('-').map(Number);
    return new Date(y, m - 1, d).getDay();
  }, [selectedDate]);

  const dayClasses = useMemo(
    () =>
      schedule
        .filter((s) => s.dayOfWeek === selectedDow)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [schedule, selectedDow]
  );

  const dayBlocks = useMemo(
    () =>
      timeBlocks
        .filter((b) => b.date === selectedDate)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [timeBlocks, selectedDate]
  );

  const unifiedTimeline = useMemo(() => {
    type TimelineEntry =
      | { kind: 'class'; startTime: string; endTime: string; slot: ScheduleSlot }
      | { kind: 'block'; startTime: string; endTime: string; block: TimeBlock };

    const items: TimelineEntry[] = [
      ...dayClasses.map((slot) => ({
        kind: 'class' as const,
        startTime: slot.startTime,
        endTime: slot.endTime,
        slot,
      })),
      ...dayBlocks.map((block) => ({
        kind: 'block' as const,
        startTime: block.startTime,
        endTime: block.endTime,
        block,
      })),
    ];
    return items.sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [dayClasses, dayBlocks]);

  const upcomingDeadlines = useMemo(
    () =>
      deadlines
        .filter((d) => d.status !== 'Completed')
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        .slice(0, 6),
    [deadlines]
  );

  const plannedStudyHours = useMemo(() => {
    let mins = 0;
    for (const b of dayBlocks) {
      if (b.category === 'Break') continue;
      const [sh, sm] = b.startTime.split(':').map(Number);
      const [eh, em] = b.endTime.split(':').map(Number);
      mins += Math.max(0, eh * 60 + em - (sh * 60 + sm));
    }
    return (mins / 60).toFixed(1);
  }, [dayBlocks]);

  const completedBlocks = dayBlocks.filter((b) => b.completed).length;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !startTime || !endTime || startTime >= endTime) return;
    onAddBlock({
      date: selectedDate,
      startTime,
      endTime,
      subjectId: effectiveSubjectId || undefined,
      title: title.trim(),
      category,
      completed: false,
    });
    setTitle('');
  };

  return (
    <div className="space-y-6">
      {/* Header & Date Navigator */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Daily Timeblock Planner · {semesterName}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
            {DAY_NAMES[selectedDow]} · {dayClasses.length} classes · {completedBlocks}/{dayBlocks.length} blocks done · {plannedStudyHours}h planned focus
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedDate((d) => shiftISO(d, -1))}
            className="p-2 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            aria-label="Previous day"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            aria-label="Select date"
            className="text-xs font-mono px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          />
          <button
            type="button"
            onClick={() => setSelectedDate((d) => shiftISO(d, 1))}
            className="p-2 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            aria-label="Next day"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(getTodayISO())}
            className="px-3 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            Today
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Chronological Day Timeline (7 cols) */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Schedule for {formatReadableDate(selectedDate)}
            </h3>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {unifiedTimeline.length} items
            </span>
          </div>

          {unifiedTimeline.length === 0 ? (
            <div className="p-10 text-center">
              <Calendar className="w-7 h-7 text-slate-400 mx-auto mb-2.5" />
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                No classes or study blocks scheduled
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Use the planner form to add focused study, lab prep, or assignment blocks.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {unifiedTimeline.map((entry) => {
                if (entry.kind === 'class') {
                  const subj = subjectMap.get(entry.slot.subjectId);
                  const accent = subj
                    ? ACCENT_STYLES[subj.accent] ?? ACCENT_STYLES.cobalt
                    : ACCENT_STYLES.slate;
                  return (
                    <div
                      key={`cls-${entry.slot.id}`}
                      className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 sm:gap-4 bg-slate-50/50 dark:bg-slate-800/20"
                    >
                      <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
                        <span className="w-20 sm:w-28 shrink-0 text-[11px] sm:text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {formatTime12h(entry.slot.startTime)}
                        </span>
                        <span className={`w-2 h-2 rounded-xs shrink-0 ${accent.dot}`} />
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {subj?.name ?? 'Scheduled Class'}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            <span className="font-mono">{subj?.code ?? 'CLASS'}</span> ·{' '}
                            {entry.slot.classType} · {entry.slot.room} · until{' '}
                            <span className="font-mono">{formatTime12h(entry.slot.endTime)}</span>
                          </div>
                        </div>
                      </div>
                      <span className="text-[11px] font-medium text-slate-400 shrink-0 hidden sm:inline">
                        Class
                      </span>
                    </div>
                  );
                }

                const block = entry.block;
                const subj = block.subjectId ? subjectMap.get(block.subjectId) : undefined;
                return (
                  <div
                    key={`blk-${block.id}`}
                    className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 sm:gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
                      <span className="w-20 sm:w-28 shrink-0 text-[11px] sm:text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {formatTime12h(block.startTime)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onToggleBlock(block.id)}
                        className={`w-5 h-5 sm:w-4 sm:h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                          block.completed
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                        aria-label={`Toggle ${block.title}`}
                      >
                        {block.completed ? <Check className="w-3 h-3" /> : null}
                      </button>
                      <div className="min-w-0">
                        <div
                          className={`text-sm font-medium truncate ${
                            block.completed
                              ? 'line-through text-slate-400'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {block.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {block.category}
                          {subj ? ` · ${subj.code}` : ''} · until{' '}
                          <span className="font-mono">{formatTime12h(block.endTime)}</span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteBlock(block.id)}
                      className="p-2 sm:p-1 text-slate-400 hover:text-rose-600 shrink-0"
                      aria-label={`Delete ${block.title}`}
                    >
                      <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Column: Add Block + Upcoming Deadlines (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          <form
            onSubmit={handleSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3.5"
          >
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Add Study / Task Block
            </h3>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Block Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Solve OS deadlock problems"
                className="w-full text-sm px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Start
                </label>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full text-xs font-mono px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  End
                </label>
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full text-xs font-mono px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as TimeBlock['category'])}
                  className="w-full text-xs px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                >
                  <option value="Study">Study</option>
                  <option value="Assignment">Assignment</option>
                  <option value="Lab Prep">Lab Prep</option>
                  <option value="Revision">Revision</option>
                  <option value="Break">Break</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Course (Optional)
                </label>
                <select
                  value={effectiveSubjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                  className="w-full text-xs px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                >
                  <option value="">General</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {startTime >= endTime ? (
              <p className="text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" /> End time must be after start time.
              </p>
            ) : null}

            <button
              type="submit"
              className="w-full py-2 text-xs font-medium bg-accent text-white rounded-md inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Add Timeblock
            </button>
          </form>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Upcoming Deadlines to Schedule
              </h3>
              <span className="text-xs font-mono text-slate-400">
                {upcomingDeadlines.length}
              </span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {upcomingDeadlines.length === 0 ? (
                <div className="p-5 text-xs text-slate-400 text-center">
                  No pending deadlines.
                </div>
              ) : (
                upcomingDeadlines.map((d) => {
                  const subj = subjectMap.get(d.subjectId);
                  const countdown = formatCountdownLabel(d.dueDate);
                  return (
                    <div
                      key={d.id}
                      className="px-5 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                          {d.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {subj?.code ?? 'Course'} · {d.category}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTitle(`Work on: ${d.title}`)}
                        className="text-[11px] font-mono text-accent hover:underline shrink-0"
                        title="Pre-fill block title"
                      >
                        {countdown.label} +
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
