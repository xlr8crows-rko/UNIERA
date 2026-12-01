import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  CalendarClock,
  Check,
  Edit3,
  GraduationCap,
  Mail,
  MapPin,
  Plus,
  Search,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  AttendanceEntry,
  AttendanceStatus,
  ClassType,
  DeadlineItem,
  GradingScaleType,
  NavSection,
  ScheduleSlot,
  Subject,
  SubjectAccent,
} from '../types/academic';
import {
  computeAttendanceStats,
  computeSemesterSGPA,
  computeSubjectGrade,
  computeSyllabusProgress,
} from '../utils/gpa';
import {
  ACCENT_OPTIONS,
  ACCENT_STYLES,
  DAY_SHORT,
  formatCountdownLabel,
  formatShortDate,
  formatTime12h,
} from '../utils/formatting';

interface ManageCoursesViewProps {
  semesterName: string;
  subjects: Subject[];
  schedule: ScheduleSlot[];
  attendance: AttendanceEntry[];
  deadlines: DeadlineItem[];
  gradingScale: GradingScaleType;
  onOpenAddSubject: () => void;
  onUpdateSubject: (subject: Subject) => void;
  onDeleteSubject: (subjectId: string) => void;
  onLogAttendance: (
    subjectId: string,
    status: AttendanceStatus,
    classType: ClassType,
    note?: string
  ) => void;
  onNavigate: (section: NavSection) => void;
}

interface NextClassOccurrence {
  slot: ScheduleSlot;
  dayOffset: number;
  label: string;
}

function getNextClassForSubject(
  slots: ScheduleSlot[],
  now: Date
): NextClassOccurrence | null {
  if (slots.length === 0) return null;
  const currentDay = now.getDay();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  let best: NextClassOccurrence | null = null;
  let bestScore = Infinity;

  for (const slot of slots) {
    const [hStr, mStr] = slot.startTime.split(':');
    const slotMinutes = (Number(hStr) || 0) * 60 + (Number(mStr) || 0);
    let dayOffset = (slot.dayOfWeek - currentDay + 7) % 7;
    if (dayOffset === 0 && slotMinutes <= nowMinutes) {
      dayOffset = 7;
    }
    const score = dayOffset * 1440 + slotMinutes;
    if (score < bestScore) {
      bestScore = score;
      const dayText =
        dayOffset === 0
          ? 'Today'
          : dayOffset === 1
          ? 'Tomorrow'
          : DAY_SHORT[slot.dayOfWeek] ?? 'Next';
      best = {
        slot,
        dayOffset,
        label: `${dayText}, ${formatTime12h(slot.startTime)} – ${formatTime12h(slot.endTime)}`,
      };
    }
  }
  return best;
}

export const ManageCoursesView: React.FC<ManageCoursesViewProps> = ({
  semesterName,
  subjects,
  schedule,
  attendance,
  deadlines,
  gradingScale,
  onOpenAddSubject,
  onUpdateSubject,
  onDeleteSubject,
  onLogAttendance,
  onNavigate,
}) => {
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'risk' | 'graded' | 'today'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);

  // Edit form state
  const [editCode, setEditCode] = useState('');
  const [editName, setEditName] = useState('');
  const [editCredits, setEditCredits] = useState(4);
  const [editInstructor, setEditInstructor] = useState('');
  const [editInstructorEmail, setEditInstructorEmail] = useState('');
  const [editRoom, setEditRoom] = useState('');
  const [editTargetAtt, setEditTargetAtt] = useState(75);
  const [editAccent, setEditAccent] = useState<SubjectAccent>('cobalt');

  const now = useMemo(() => new Date(), []);
  const todayDow = now.getDay();

  const startEdit = (subj: Subject) => {
    setEditingSubject(subj);
    setEditCode(subj.code);
    setEditName(subj.name);
    setEditCredits(subj.credits);
    setEditInstructor(subj.instructor);
    setEditInstructorEmail(subj.instructorEmail ?? '');
    setEditRoom(subj.room);
    setEditTargetAtt(subj.targetAttendance);
    setEditAccent(subj.accent);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSubject || !editCode.trim() || !editName.trim()) return;
    onUpdateSubject({
      ...editingSubject,
      code: editCode.trim().toUpperCase(),
      name: editName.trim(),
      credits: Math.max(1, editCredits || 1),
      instructor: editInstructor.trim() || 'Faculty TBA',
      instructorEmail: editInstructorEmail.trim() || undefined,
      room: editRoom.trim() || 'TBA',
      targetAttendance: Math.min(100, Math.max(1, editTargetAtt || 75)),
      accent: editAccent,
    });
    setEditingSubject(null);
  };

  const enrichedCourses = useMemo(() => {
    return subjects.map((subject) => {
      const subjSlots = schedule.filter((s) => s.subjectId === subject.id);
      const subjAttendance = attendance.filter((a) => a.subjectId === subject.id);
      const attStats = computeAttendanceStats(subjAttendance, subject.targetAttendance);
      const grade = computeSubjectGrade(subject, gradingScale);
      const syllabus = computeSyllabusProgress(subject);
      const nextClass = getNextClassForSubject(subjSlots, now);
      const hasClassToday = subjSlots.some((s) => s.dayOfWeek === todayDow);
      const nextDeadline = deadlines
        .filter((d) => d.subjectId === subject.id && d.status !== 'Completed')
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.dueTime.localeCompare(b.dueTime))[0];

      return {
        subject,
        slotsCount: subjSlots.length,
        hasClassToday,
        nextClass,
        attStats,
        grade,
        syllabus,
        nextDeadline,
      };
    });
  }, [subjects, schedule, attendance, deadlines, gradingScale, now, todayDow]);

  const summary = useMemo(() => {
    const totalCredits = subjects.reduce((s, x) => s + x.credits, 0);
    const totalAttended = enrichedCourses.reduce((s, x) => s + x.attStats.attended, 0);
    const totalConducted = enrichedCourses.reduce((s, x) => s + x.attStats.conducted, 0);
    const overallPct =
      totalConducted > 0 ? Number(((totalAttended / totalConducted) * 100).toFixed(1)) : null;
    const { sgpa } = computeSemesterSGPA(subjects, gradingScale);
    const gradedCount = enrichedCourses.filter((c) => c.grade.gradePoint !== null).length;

    let overallNextClass: { subjectCode: string; next: NextClassOccurrence } | null = null;
    for (const c of enrichedCourses) {
      if (!c.nextClass) continue;
      if (
        !overallNextClass ||
        c.nextClass.dayOffset < overallNextClass.next.dayOffset ||
        (c.nextClass.dayOffset === overallNextClass.next.dayOffset &&
          c.nextClass.slot.startTime.localeCompare(overallNextClass.next.slot.startTime) < 0)
      ) {
        overallNextClass = { subjectCode: c.subject.code, next: c.nextClass };
      }
    }

    return {
      totalCourses: subjects.length,
      totalCredits,
      totalAttended,
      totalConducted,
      overallPct,
      weeklySlots: schedule.length,
      overallNextClass,
      sgpa,
      gradedCount,
    };
  }, [subjects, enrichedCourses, schedule.length, gradingScale]);

  const filteredCourses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedCourses.filter((item) => {
      if (filterMode === 'risk') {
        if (item.attStats.status !== 'shortage' && item.attStats.status !== 'warning') return false;
      } else if (filterMode === 'graded') {
        if (item.grade.gradePoint === null) return false;
      } else if (filterMode === 'today') {
        if (!item.hasClassToday) return false;
      }

      if (!q) return true;
      return (
        item.subject.code.toLowerCase().includes(q) ||
        item.subject.name.toLowerCase().includes(q) ||
        item.subject.instructor.toLowerCase().includes(q) ||
        item.subject.room.toLowerCase().includes(q)
      );
    });
  }, [enrichedCourses, filterMode, search]);

  return (
    <div className="space-y-6">
      {/* Top 4-Card KPI Summary Strip */}
      <section aria-label="Course load summary" className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 sm:p-5">
          <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
            Enrolled Courses
          </div>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {summary.totalCourses}
            </span>
            <span className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {summary.totalCredits} cr
            </span>
          </div>
          <p className="mt-2 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
            {semesterName}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 sm:p-5">
          <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
            Classes Attended
          </div>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {summary.overallPct !== null ? `${summary.overallPct}%` : '—'}
            </span>
            <span className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {summary.totalAttended}/{summary.totalConducted} held
            </span>
          </div>
          <p className="mt-2 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
            Across active semester
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 sm:p-5">
          <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
            Next Class
          </div>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100 font-mono truncate">
              {summary.overallNextClass ? summary.overallNextClass.subjectCode : 'None'}
            </span>
            <span className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {summary.weeklySlots}/wk
            </span>
          </div>
          <p className="mt-2 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
            {summary.overallNextClass
              ? summary.overallNextClass.next.label
              : 'Add timetable slots'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 sm:p-5">
          <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
            Term SGPA
          </div>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {summary.sgpa !== null ? summary.sgpa.toFixed(2) : '—'}
            </span>
            <span className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {summary.gradedCount}/{summary.totalCourses} graded
            </span>
          </div>
          <p className="mt-2 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
            {gradingScale === '10-point' ? '10.0 CGPA scale' : '4.0 GPA scale'}
          </p>
        </div>
      </section>

      {/* Search, Filter & Add Course Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, course, professor, or room..."
              className="w-full text-xs pl-8 pr-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
            {(
              [
                { id: 'all', label: 'All Courses' },
                { id: 'today', label: 'Class Today' },
                { id: 'risk', label: 'Attendance Watch' },
                { id: 'graded', label: 'Graded' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  filterMode === tab.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenAddSubject}
          className="px-4 py-2 text-xs font-medium bg-accent text-white rounded-md inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" /> Add Course
        </button>
      </div>

      {/* Course Cards Grid */}
      {filteredCourses.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-12 text-center space-y-3">
          <BookOpen className="w-7 h-7 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {subjects.length === 0
              ? 'No courses added to this semester yet'
              : 'No courses match your current search or filter'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {subjects.length === 0
              ? 'Add your first course with professor details, credit weight, and attendance threshold to track classes and grades.'
              : 'Clear your search query or switch back to All Courses.'}
          </p>
          {subjects.length === 0 ? (
            <button
              type="button"
              onClick={onOpenAddSubject}
              className="px-4 py-2 text-xs font-medium bg-accent text-white rounded-md inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Add First Course
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setFilterMode('all');
              }}
              className="px-3.5 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-200"
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          {filteredCourses.map(
            ({
              subject,
              slotsCount,
              nextClass,
              attStats,
              grade,
              syllabus,
              nextDeadline,
            }) => {
              const accent = ACCENT_STYLES[subject.accent] ?? ACCENT_STYLES.cobalt;
              const isDeleting = confirmDeleteId === subject.id;
              const attendanceLabel =
                attStats.status === 'shortage'
                  ? `Shortage · Attend next ${attStats.needToAttend}`
                  : attStats.status === 'warning'
                  ? `Borderline · Skip max ${attStats.canSkip}`
                  : attStats.status === 'safe'
                  ? `Safe · Can skip ${attStats.canSkip}`
                  : 'No classes logged yet';

              const attendanceColorClass =
                attStats.status === 'shortage'
                  ? 'text-rose-600 dark:text-rose-400'
                  : attStats.status === 'warning'
                  ? 'text-amber-600 dark:text-amber-400'
                  : attStats.status === 'safe'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-slate-500 dark:text-slate-400';

              return (
                <article
                  key={subject.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-col justify-between gap-4"
                >
                  {/* Top Row: Identity & Edit/Delete */}
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span
                            className={`w-2.5 h-2.5 rounded-xs shrink-0 ${accent.dot}`}
                            aria-hidden="true"
                          />
                          <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                            {subject.code}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{subject.credits} cr</span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 truncate">
                            <MapPin className="w-3 h-3 shrink-0" />
                            {subject.room}
                          </span>
                        </div>
                        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-1 truncate">
                          {subject.name}
                        </h3>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEdit(subject)}
                          className="p-2.5 sm:p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-95"
                          title={`Edit ${subject.code}`}
                          aria-label={`Edit ${subject.code}`}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>

                        {isDeleting ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteSubject(subject.id);
                                setConfirmDeleteId(null);
                              }}
                              className="px-2.5 py-1.5 sm:py-1 text-xs font-medium bg-rose-600 text-white rounded-md whitespace-nowrap"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2.5 py-1.5 sm:py-1 text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-md"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(subject.id)}
                            className="p-2.5 sm:p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300 hover:text-rose-600 hover:border-rose-200 dark:hover:border-rose-900 active:scale-95"
                            title={`Delete ${subject.code}`}
                            aria-label={`Delete ${subject.code}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Instructor & Next Class */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                      <div className="space-y-1 min-w-0">
                        <div className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 shrink-0" />
                          <span>Instructor</span>
                        </div>
                        <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          {subject.instructor}
                        </div>
                        {subject.instructorEmail ? (
                          <a
                            href={`mailto:${subject.instructorEmail}`}
                            className="text-accent hover:underline inline-flex items-center gap-1 truncate max-w-full"
                          >
                            <Mail className="w-3 h-3 shrink-0" />
                            <span className="truncate">{subject.instructorEmail}</span>
                          </a>
                        ) : null}
                      </div>

                      <div className="space-y-1 min-w-0">
                        <div className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                          <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                          <span>Next Class ({slotsCount}/wk)</span>
                        </div>
                        {nextClass ? (
                          <>
                            <div className="font-medium text-slate-900 dark:text-slate-100 font-mono tabular-nums truncate">
                              {nextClass.label}
                            </div>
                            <div className="text-slate-500 dark:text-slate-400 truncate">
                              {nextClass.slot.classType} · {nextClass.slot.room}
                            </div>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onNavigate('timetable')}
                            className="text-accent hover:underline text-left font-medium"
                          >
                            No slots scheduled · Add in Timetable
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Attendance (Total Classes Held) & Grades */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                          <span>Classes Held &amp; Attendance</span>
                          <span className="font-mono tabular-nums">Target {subject.targetAttendance}%</span>
                        </div>
                        <div className="flex items-baseline gap-2">
                          <span className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                            {attStats.percentage !== null ? `${attStats.percentage}%` : '—'}
                          </span>
                          <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {attStats.attended}/{attStats.conducted} held
                            {attStats.cancelled > 0 ? ` (${attStats.cancelled} cancelled)` : ''}
                          </span>
                        </div>
                        <div className={`font-medium ${attendanceColorClass}`}>{attendanceLabel}</div>

                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => onLogAttendance(subject.id, 'Present', 'Lecture')}
                            className="px-3 py-2 sm:px-2 sm:py-1 text-xs sm:text-[11px] font-medium rounded border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 inline-flex items-center gap-1 whitespace-nowrap active:scale-95"
                          >
                            <Check className="w-3.5 h-3.5 sm:w-3 sm:h-3" /> Present
                          </button>
                          <button
                            type="button"
                            onClick={() => onLogAttendance(subject.id, 'Absent', 'Lecture')}
                            className="px-3 py-2 sm:px-2 sm:py-1 text-xs sm:text-[11px] font-medium rounded border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 inline-flex items-center gap-1 whitespace-nowrap active:scale-95"
                          >
                            <X className="w-3.5 h-3.5 sm:w-3 sm:h-3" /> Absent
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <GraduationCap className="w-3.5 h-3.5" /> Current Grade
                          </span>
                          <span className="font-mono tabular-nums">
                            {grade.gradedWeightTotal}/{grade.totalWeightConfigured}% graded
                          </span>
                        </div>
                        <div className="flex items-baseline gap-2.5">
                          <span className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                            {grade.letter}
                          </span>
                          <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {grade.percentage !== null ? `${grade.percentage}%` : 'No marks yet'}
                          </span>
                          {grade.gradePoint !== null ? (
                            <span className="font-mono tabular-nums text-accent font-medium">
                              GP {grade.gradePoint.toFixed(1)}
                            </span>
                          ) : null}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400 truncate">
                          {subject.assessments
                            .slice(0, 3)
                            .map((a) =>
                              `${a.category}: ${
                                a.obtainedMarks !== null ? `${a.obtainedMarks}/${a.maxMarks}` : `—/${a.maxMarks}`
                              }`
                            )
                            .join(' · ')}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Footer: Syllabus Progress, Upcoming Deadline & Deep Links */}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-slate-500 dark:text-slate-400">
                        Syllabus:{' '}
                        <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {syllabus.completed}/{syllabus.total} topics ({syllabus.percent}%)
                        </span>
                      </span>
                      {nextDeadline ? (
                        <span className="text-slate-500 dark:text-slate-400 truncate">
                          Next: {nextDeadline.title} ({formatShortDate(nextDeadline.dueDate)} ·{' '}
                          {formatCountdownLabel(nextDeadline.dueDate).label})
                        </span>
                      ) : (
                        <span className="text-slate-400">No pending deadlines</span>
                      )}
                    </div>

                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${accent.bar}`}
                        style={{
                          width: `${syllabus.percent}%`,
                        }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-0.5">
                      <button
                        type="button"
                        onClick={() => onNavigate('attendance')}
                        className="text-slate-600 dark:text-slate-300 hover:text-accent inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        Attendance Log <ArrowUpRight className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('marks')}
                        className="text-slate-600 dark:text-slate-300 hover:text-accent inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        Marks &amp; GPA <ArrowUpRight className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('syllabus')}
                        className="text-slate-600 dark:text-slate-300 hover:text-accent inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        Syllabus &amp; Notes <ArrowUpRight className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('timetable')}
                        className="text-slate-600 dark:text-slate-300 hover:text-accent inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        Timetable <ArrowUpRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            }
          )}
        </div>
      )}

      {/* Edit Course Modal */}
      {editingSubject ? (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-course-title"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-lg w-full max-w-md p-5 sm:p-6 max-h-[90dvh] overflow-y-auto pb-safe mobile-sheet-enter">
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 id="edit-course-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Edit Course · {editingSubject.code}
              </h3>
              <button
                type="button"
                onClick={() => setEditingSubject(null)}
                className="p-2 -mr-1 text-slate-400 hover:text-slate-700"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Course Code
                  </label>
                  <input
                    type="text"
                    value={editCode}
                    onChange={(e) => setEditCode(e.target.value)}
                    className="w-full text-sm font-mono px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    required
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Course Name
                  </label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full text-sm px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Credits
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={editCredits}
                    onChange={(e) => setEditCredits(Number(e.target.value) || 3)}
                    className="w-full text-sm font-mono px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Target Att. %
                  </label>
                  <input
                    type="number"
                    min={50}
                    max={100}
                    value={editTargetAtt}
                    onChange={(e) => setEditTargetAtt(Number(e.target.value) || 75)}
                    className="w-full text-sm font-mono px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Room
                  </label>
                  <input
                    type="text"
                    value={editRoom}
                    onChange={(e) => setEditRoom(e.target.value)}
                    className="w-full text-sm px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Professor / Instructor
                  </label>
                  <input
                    type="text"
                    value={editInstructor}
                    onChange={(e) => setEditInstructor(e.target.value)}
                    className="w-full text-sm px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Faculty Email (optional)
                  </label>
                  <input
                    type="email"
                    value={editInstructorEmail}
                    onChange={(e) => setEditInstructorEmail(e.target.value)}
                    placeholder="prof@university.edu"
                    className="w-full text-sm px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Color Tag ({ACCENT_OPTIONS.find((a) => a.id === editAccent)?.label})
                </label>
                <div className="grid grid-cols-6 sm:grid-cols-11 gap-2 sm:gap-1.5">
                  {ACCENT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setEditAccent(opt.id)}
                      title={opt.label}
                      aria-label={`Color tag ${opt.label}`}
                      className={`h-8 sm:h-6 rounded border transition-transform ${
                        editAccent === opt.id
                          ? 'ring-2 ring-offset-1 ring-slate-900 dark:ring-white scale-105 border-transparent'
                          : 'border-black/10 dark:border-white/10 hover:scale-105'
                      }`}
                      style={{ backgroundColor: opt.hex }}
                    />
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingSubject(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium bg-accent text-white rounded-md"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
};
