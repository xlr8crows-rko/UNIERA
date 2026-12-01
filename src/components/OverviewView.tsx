import React, { useRef } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  GraduationCap,
  Plus,
  ScanText,
  X,
} from 'lucide-react';
import {
  AcademicStore,
  AttendanceStatus,
  DeadlineItem,
  NavSection,
  ScheduleSlot,
  Subject,
} from '../types/academic';
import {
  computeAttendanceStats,
  computeCGPA,
  computeSemesterSGPA,
  computeSubjectGrade,
  computeSyllabusProgress,
} from '../utils/gpa';
import {
  ACCENT_STYLES,
  DAY_NAMES,
  formatCountdownLabel,
  formatShortDate,
  formatTime12h,
  getDaysDifference,
  getTodayISO,
} from '../utils/formatting';

interface OverviewViewProps {
  store: AcademicStore;
  activeSubjects: Subject[];
  onNavigate: (section: NavSection) => void;
  onLogAttendance: (subjectId: string, status: AttendanceStatus, classType: ScheduleSlot['classType'], note?: string) => void;
  onToggleDeadlineStatus: (deadlineId: string) => void;
  onOpenQuickAdd: (initialTab: 'class' | 'deadline' | 'exam') => void;
  onOpenAiScanner?: (file?: File) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  store,
  activeSubjects,
  onNavigate,
  onLogAttendance,
  onToggleDeadlineStatus,
  onOpenQuickAdd,
  onOpenAiScanner,
}) => {
  const quickScanInputRef = useRef<HTMLInputElement>(null);
  const activeSemester = store.semesters.find((s) => s.id === store.activeSemesterId);
  const todayISO = getTodayISO();
  const todayDow = new Date().getDay();

  // Metrics
  const { sgpa, gradedCredits, totalCredits } = computeSemesterSGPA(
    activeSubjects,
    store.gradingScale
  );
  const { cgpa, totalCredits: cumulativeCredits } = computeCGPA(
    store.semesters,
    store.subjects,
    store.gradingScale,
    true
  );

  // Attendance health across active subjects
  const subjectAttendanceList = activeSubjects.map((subj) => {
    const entries = store.attendance.filter(
      (a) => a.semesterId === store.activeSemesterId && a.subjectId === subj.id
    );
    return {
      subject: subj,
      stats: computeAttendanceStats(entries, subj.targetAttendance),
    };
  });

  const totalAttended = subjectAttendanceList.reduce((s, x) => s + x.stats.attended, 0);
  const totalConducted = subjectAttendanceList.reduce((s, x) => s + x.stats.conducted, 0);
  const overallAttendancePct =
    totalConducted > 0 ? Number(((totalAttended / totalConducted) * 100).toFixed(1)) : null;
  const shortageSubjects = subjectAttendanceList.filter((x) => x.stats.status === 'shortage');

  // Today's classes sorted by startTime
  const todaysClasses = store.schedule
    .filter((slot) => slot.semesterId === store.activeSemesterId && slot.dayOfWeek === todayDow)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  // Upcoming deadlines & exams in active semester
  const activeDeadlines = store.deadlines
    .filter((d) => d.semesterId === store.activeSemesterId && d.status !== 'Completed')
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.dueTime.localeCompare(b.dueTime));

  const dueSoonCount = activeDeadlines.filter((d) => getDaysDifference(d.dueDate) <= 7).length;

  const upcomingExams = activeDeadlines.filter(
    (d) => d.category === 'Mid-Sem' || d.category === 'Major' || d.category === 'Practical'
  );
  const nextExam: DeadlineItem | undefined = upcomingExams[0];

  // SGPA history across semesters for compact trend chart
  const semesterTrend = [...store.semesters]
    .sort((a, b) => a.order - b.order)
    .map((sem) => {
      const subs = store.subjects.filter((s) => s.semesterId === sem.id);
      const res = computeSemesterSGPA(subs, store.gradingScale);
      return {
        semester: sem,
        sgpa: res.sgpa,
      };
    });

  const maxScale = store.gradingScale === '10-point' ? 10 : 4;

  // Weekly study hours (using exact seconds when available)
  const totalStudySeconds = store.studySessions
    .filter((st) => st.semesterId === store.activeSemesterId)
    .reduce((sum, st) => sum + (st.durationSeconds ?? st.durationMinutes * 60), 0);
  const totalStudyMinutes = totalStudySeconds / 60;

  const subjectMap = new Map<string, Subject>(activeSubjects.map((s) => [s.id, s]));

  // Check if attendance already logged today for a subject
  const loggedTodayMap = new Map<string, AttendanceStatus>();
  for (const entry of store.attendance) {
    if (entry.semesterId === store.activeSemesterId && entry.date === todayISO) {
      loggedTodayMap.set(entry.subjectId, entry.status);
    }
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Top 4-Column KPI Strip */}
      <section aria-label="Academic summary metrics" className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 sm:p-5">
          <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
            <span className="truncate">Cumulative CGPA</span>
            <span className="font-mono hidden sm:inline">{store.gradingScale === '10-point' ? '10.0 scale' : '4.0 scale'}</span>
          </div>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <span className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {cgpa !== null ? cgpa.toFixed(2) : '—'}
            </span>
            <span className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              SGPA {sgpa !== null ? sgpa.toFixed(2) : '—'}
            </span>
          </div>
          <p className="mt-2 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
            {cumulativeCredits} cr total · {gradedCredits}/{totalCredits} term
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 sm:p-5">
          <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
            <span className="truncate">Attendance</span>
            {shortageSubjects.length > 0 ? (
              <span className="text-rose-600 dark:text-rose-400 font-medium whitespace-nowrap">
                {shortageSubjects.length} low
              </span>
            ) : (
              <span className="text-emerald-700 dark:text-emerald-400 font-medium whitespace-nowrap">On track</span>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <span className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {overallAttendancePct !== null ? `${overallAttendancePct}%` : '—'}
            </span>
            <span className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {totalAttended}/{totalConducted}
            </span>
          </div>
          <p className="mt-2 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
            {shortageSubjects.length > 0
              ? `${shortageSubjects.map((s) => s.subject.code).join(', ')} recovery`
              : 'All subjects meet target'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 sm:p-5">
          <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
            <span className="truncate">Deadlines</span>
            <button
              type="button"
              onClick={() => onNavigate('deadlines')}
              className="text-accent hover:underline whitespace-nowrap shrink-0"
            >
              View
            </button>
          </div>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <span className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {activeDeadlines.length}
            </span>
            <span className="text-[11px] sm:text-xs text-amber-700 dark:text-amber-400 font-mono tabular-nums">
              {dueSoonCount} within 7d
            </span>
          </div>
          <p className="mt-2 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
            {(totalStudyMinutes / 60).toFixed(1)}h focused study logged
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 sm:p-5">
          <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
            <span className="truncate">Next Exam</span>
            <span className="font-mono whitespace-nowrap">{nextExam ? formatShortDate(nextExam.dueDate) : 'None'}</span>
          </div>
          {nextExam ? (
            <>
              <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                  {Math.max(0, getDaysDifference(nextExam.dueDate))}d
                </span>
                <span className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-300 truncate">
                  {subjectMap.get(nextExam.subjectId)?.code ?? ''} · {nextExam.category}
                </span>
              </div>
              <p className="mt-2 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                {nextExam.title}
                {nextExam.location ? ` · ${nextExam.location}` : ''}
              </p>
            </>
          ) : (
            <>
              <div className="mt-2 text-2xl font-semibold text-slate-900 dark:text-slate-100">
                Clear
              </div>
              <p className="mt-2 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                No upcoming exams logged
              </p>
            </>
          )}
        </div>
      </section>

      {/* Main Two-Column Grid: Today's Classes + Upcoming Deadlines & Exams */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Today's Classes (5 cols) */}
        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Today&apos;s Classes
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {DAY_NAMES[todayDow]} · {activeSemester?.termLabel ?? ''} · Quick attendance log
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('timetable')}
              className="text-xs font-medium text-accent hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              Full week <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {todaysClasses.length === 0 ? (
            <div className="p-8 text-center flex-1 flex flex-col items-center justify-center">
              <CalendarClock className="w-7 h-7 text-slate-400 mb-2" />
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                No classes scheduled for {DAY_NAMES[todayDow]}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs">
                Add lectures, labs, or tutorials to your weekly timetable to track attendance directly from here.
              </p>
              <button
                type="button"
                onClick={() => onOpenQuickAdd('class')}
                className="mt-4 px-3.5 py-2 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-md hover:opacity-90 transition-opacity inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" /> Add Class Slot
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {todaysClasses.map((slot) => {
                const subj = subjectMap.get(slot.subjectId);
                if (!subj) return null;
                const todayStatus = loggedTodayMap.get(subj.id);
                return (
                  <div
                    key={slot.id}
                    className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        <span>
                          {formatTime12h(slot.startTime)} – {formatTime12h(slot.endTime)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{slot.classType}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{slot.room}</span>
                      </div>
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate mt-0.5">
                        <span className="font-mono text-xs text-slate-500 dark:text-slate-400 mr-2">
                          {subj.code}
                        </span>
                        {subj.name}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {todayStatus ? (
                        <span
                          className={`text-xs font-medium px-2 py-1 rounded hidden sm:inline-block ${
                            todayStatus === 'Present'
                              ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50'
                              : todayStatus === 'Absent'
                              ? 'text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50'
                              : 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800'
                          }`}
                        >
                          {todayStatus}
                        </span>
                      ) : null}
                      <button
                        type="button"
                        title="Mark Present today"
                        onClick={() =>
                          onLogAttendance(subj.id, 'Present', slot.classType, `${slot.classType} (${slot.room})`)
                        }
                        className="min-h-[38px] min-w-[38px] sm:min-h-0 sm:min-w-0 p-2 sm:p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-600 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors flex items-center justify-center active:scale-95"
                        aria-label={`Mark ${subj.name} present`}
                      >
                        <Check className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Mark Absent today"
                        onClick={() =>
                          onLogAttendance(subj.id, 'Absent', slot.classType, `${slot.classType} missed`)
                        }
                        className="min-h-[38px] min-w-[38px] sm:min-h-0 sm:min-w-0 p-2 sm:p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-rose-600 hover:text-rose-700 dark:hover:text-rose-400 transition-colors flex items-center justify-center active:scale-95"
                        aria-label={`Mark ${subj.name} absent`}
                      >
                        <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Upcoming Deadlines & Exams (7 cols) */}
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Deadlines &amp; Exam Dates
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Assignments, labs, mid-sems, and end-semester majors ordered by due date
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onOpenQuickAdd('deadline')}
                className="text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white inline-flex items-center gap-1 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" /> Add item
              </button>
              <button
                type="button"
                onClick={() => onNavigate('deadlines')}
                className="text-xs font-medium text-accent hover:underline inline-flex items-center gap-1 whitespace-nowrap"
              >
                All ({activeDeadlines.length}) <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {activeDeadlines.length === 0 ? (
            <div className="p-8 text-center flex-1 flex flex-col items-center justify-center">
              <CheckCircle2 className="w-7 h-7 text-emerald-600 mb-2" />
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                All deadlines completed
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Log upcoming assignments, lab submissions, or exam dates.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {activeDeadlines.slice(0, 6).map((item) => {
                const subj = subjectMap.get(item.subjectId);
                const countdown = formatCountdownLabel(item.dueDate);
                const isExam =
                  item.category === 'Mid-Sem' ||
                  item.category === 'Major' ||
                  item.category === 'Practical';

                return (
                  <div
                    key={item.id}
                    className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 sm:gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => onToggleDeadlineStatus(item.id)}
                        className="mt-0.5 w-5 h-5 sm:w-4 sm:h-4 rounded border border-slate-300 dark:border-slate-600 hover:border-accent flex items-center justify-center shrink-0 transition-colors"
                        aria-label={`Mark ${item.title} completed`}
                        title="Mark completed"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono text-slate-700 dark:text-slate-300">
                            {subj?.code ?? 'Course'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className={isExam ? 'font-semibold text-accent' : ''}>
                            {item.category}
                          </span>
                          {item.weightage ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">{item.weightage}%</span>
                            </>
                          ) : null}
                          {item.location ? (
                            <>
                              <span aria-hidden="true" className="hidden sm:inline">·</span>
                              <span className="truncate hidden sm:inline">{item.location}</span>
                            </>
                          ) : null}
                        </div>
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate mt-0.5">
                          {item.title}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div
                        className={`text-xs font-mono tabular-nums font-medium ${
                          countdown.urgency === 'overdue'
                            ? 'text-rose-600 dark:text-rose-400'
                            : countdown.urgency === 'soon'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {countdown.label}
                      </div>
                      <div className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
                        {formatShortDate(item.dueDate)} · {formatTime12h(item.dueTime)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Bottom Split: Subject Academic Matrix + SGPA Progression */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Subject Health Matrix (8 cols) */}
        <section className="xl:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Course Standing — {activeSemester?.name}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Attendance margin, syllabus coverage, and current marks projection per subject
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              {onOpenAiScanner ? (
                <>
                  <input
                    ref={quickScanInputRef}
                    type="file"
                    accept="image/*,.pdf,.txt,.md,.csv"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) onOpenAiScanner(file);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => quickScanInputRef.current?.click()}
                    className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <ScanText className="w-3.5 h-3.5 text-accent" /> Scan File / Photo
                  </button>
                </>
              ) : null}
              <button
                type="button"
                onClick={() => onNavigate('courses')}
                className="text-xs font-medium text-accent hover:underline whitespace-nowrap shrink-0"
              >
                Manage courses
              </button>
            </div>
          </div>

          {activeSubjects.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No subjects added for this semester yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/60 dark:bg-slate-900/50">
                    <th className="py-2.5 px-5">Subject</th>
                    <th className="py-2.5 px-4 text-right">Credits</th>
                    <th className="py-2.5 px-4 text-right">Attendance</th>
                    <th className="py-2.5 px-4">Buffer / Recovery</th>
                    <th className="py-2.5 px-4 text-right">Syllabus</th>
                    <th className="py-2.5 px-5 text-right">Current Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                  {activeSubjects.map((subj) => {
                    const att = computeAttendanceStats(
                      store.attendance.filter(
                        (a) => a.semesterId === store.activeSemesterId && a.subjectId === subj.id
                      ),
                      subj.targetAttendance
                    );
                    const syl = computeSyllabusProgress(subj);
                    const grade = computeSubjectGrade(subj, store.gradingScale);
                    const accentStyle = ACCENT_STYLES[subj.accent] ?? ACCENT_STYLES.cobalt;

                    return (
                      <tr
                        key={subj.id}
                        className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors"
                      >
                        <td className="py-3 px-5">
                          <div className="flex items-center gap-2.5">
                            <span className={`w-2 h-2 rounded-xs shrink-0 ${accentStyle.dot}`} />
                            <div>
                              <div className="font-medium text-slate-900 dark:text-slate-100">
                                {subj.name}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                                {subj.code} · {subj.instructor}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {subj.credits}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {att.percentage !== null ? (
                            <span
                              className={
                                att.status === 'shortage'
                                  ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                  : att.status === 'warning'
                                  ? 'text-amber-700 dark:text-amber-400 font-medium'
                                  : 'text-emerald-700 dark:text-emerald-400 font-medium'
                              }
                            >
                              {att.percentage}%{' '}
                              <span className="text-xs text-slate-400 font-normal">
                                ({att.attended}/{att.conducted})
                              </span>
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs">
                          {att.status === 'unlogged' ? (
                            <span className="text-slate-400">No logs yet</span>
                          ) : att.status === 'shortage' ? (
                            <span className="text-rose-600 dark:text-rose-400 inline-flex items-center gap-1 font-medium">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              Attend next {att.needToAttend}
                            </span>
                          ) : (
                            <span className="text-slate-600 dark:text-slate-300">
                              Can skip {att.canSkip} {att.canSkip === 1 ? 'class' : 'classes'}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300">
                          {syl.total > 0 ? `${syl.percent}%` : '—'}
                        </td>
                        <td className="py-3 px-5 text-right font-mono tabular-nums">
                          {grade.percentage !== null ? (
                            <span className="text-slate-900 dark:text-slate-100 font-medium">
                              {grade.percentage}%{' '}
                              <span className="text-xs text-slate-500 dark:text-slate-400">
                                ({grade.letter})
                              </span>
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* SGPA Progression Chart (4 cols) */}
        <section className="xl:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                SGPA Progression
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('marks')}
                className="text-xs font-medium text-accent hover:underline whitespace-nowrap"
              >
                Marks &amp; GPA
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Term-over-term GPA trajectory across semesters
            </p>
          </div>

          <div className="mt-6 space-y-3.5">
            {semesterTrend.map(({ semester, sgpa: semGpa }) => {
              const widthPct = semGpa !== null ? Math.min(100, (semGpa / maxScale) * 100) : 0;
              const isCurrent = semester.id === store.activeSemesterId;
              return (
                <div key={semester.id}>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      {semester.name} ·{' '}
                      <span className="text-slate-500 dark:text-slate-400 font-normal">
                        {semester.termLabel}
                        {semester.status === 'active' ? ' (Active)' : ''}
                      </span>
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                      {semGpa !== null ? semGpa.toFixed(2) : '—'}
                    </span>
                  </div>
                  <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-sm overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        isCurrent ? 'bg-accent' : 'bg-slate-700 dark:bg-slate-400'
                      }`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <GraduationCap className="w-4 h-4 text-slate-400" />
              {store.programName}
            </span>
            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
              <Clock className="w-3.5 h-3.5" />
              {(totalStudyMinutes / 60).toFixed(1)}h studied
            </span>
          </div>
        </section>
      </div>
    </div>
  );
};
