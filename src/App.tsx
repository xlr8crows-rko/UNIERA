import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Briefcase,
  CalendarDays,
  CalendarRange,
  CheckSquare,
  Clock,
  FlaskConical,
  GraduationCap,
  Layers,
  LayoutDashboard,
  LibraryBig,
  ListChecks,
  Menu,
  Moon,
  Palette,
  Plus,
  ScanText,
  Settings,
  Sigma,
  Sun,
  X,
} from 'lucide-react';
import { SEED_ACADEMIC_STORE } from './data/seedData';
import {
  AcademicStore,
  AssessmentComponent,
  AttendanceEntry,
  AttendanceStatus,
  CampusContact,
  ClassType,
  DeadlineItem,
  Flashcard,
  FlashcardConfidence,
  FormulaCard,
  GradingScaleType,
  LabRecord,
  NavSection,
  QuickTask,
  ScheduleSlot,
  Semester,
  SemesterExpense,
  StudySession,
  Subject,
  ThemePreferences,
  TimeBlock,
} from './types/academic';
import { computeCGPA, computeSemesterSGPA } from './utils/gpa';
import { ACCENT_OPTIONS, createId, getTodayISO } from './utils/formatting';
import { OverviewView } from './components/OverviewView';
import { DailyPlannerView } from './components/DailyPlannerView';
import { ImportedTimetableSlot, TimetableView } from './components/TimetableView';
import { DeadlinesExamsView, ImportedExamItem } from './components/DeadlinesExamsView';
import { ExamReadinessView } from './components/ExamReadinessView';
import { AttendanceView } from './components/AttendanceView';
import { MarksGpaView } from './components/MarksGpaView';
import { ImportedSyllabusPayload, SyllabusView } from './components/SyllabusView';
import { LabRecordsView } from './components/LabRecordsView';
import { FormulaVaultView, ImportedFormulaItem } from './components/FormulaVaultView';
import { FlashcardsView, ImportedFlashcardItem } from './components/FlashcardsView';
import { FocusStudyView } from './components/FocusStudyView';
import { ToolkitView } from './components/ToolkitView';
import { ManageCoursesView } from './components/ManageCoursesView';
import { AiDeadlineSaveItem, InbuiltAiScannerModal } from './components/InbuiltAiScannerModal';
import { PreparedFilePayload } from './utils/fileUpload';
import { ThemeModal } from './components/ThemeModal';
import {
  AddSubjectModal,
  BackupSettingsModal,
  ManageSemestersModal,
} from './components/Modals';

const STORAGE_KEY = 'termdesk_academic_store_v1';
const THEME_PREFS_KEY = 'termdesk_theme_prefs_v1';
const LEGACY_THEME_KEY = 'termdesk_theme_v1';

const DEFAULT_THEME: ThemePreferences = {
  mode: 'light',
  oledDark: false,
  preset: 'cobalt',
  headingFont: 'jakarta',
  bodyFont: 'dmsans',
  compactMode: false,
  backgroundPattern: 'solid',
  backgroundScrimOpacity: 0.82,
};

const NAV_ITEMS: { id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'courses', label: 'Manage Courses', icon: LibraryBig },
  { id: 'planner', label: 'Daily Planner', icon: CalendarRange },
  { id: 'timetable', label: 'Class Timetable', icon: CalendarDays },
  { id: 'deadlines', label: 'Deadlines & Exams', icon: ListChecks },
  { id: 'readiness', label: 'Exam Readiness', icon: GraduationCap },
  { id: 'attendance', label: 'Attendance Log', icon: CheckSquare },
  { id: 'marks', label: 'Marks & SGPA/CGPA', icon: Award },
  { id: 'syllabus', label: 'Syllabus & Notes', icon: BookOpen },
  { id: 'labs', label: 'Lab Records & Viva', icon: FlaskConical },
  { id: 'formulas', label: 'Formulas & Converter', icon: Sigma },
  { id: 'flashcards', label: 'Flashcards', icon: Layers },
  { id: 'focus', label: 'Study Focus', icon: Clock },
  { id: 'toolkit', label: 'Campus Toolkit', icon: Briefcase },
];

function createDefaultAssessments(): AssessmentComponent[] {
  return [
    {
      id: createId('comp'),
      name: 'Internals (Quizzes & Assignments)',
      category: 'Internal',
      obtainedMarks: null,
      maxMarks: 25,
      weightage: 25,
    },
    {
      id: createId('comp'),
      name: 'Mid-Sem Examination',
      category: 'Mid-Sem',
      obtainedMarks: null,
      maxMarks: 25,
      weightage: 25,
    },
    {
      id: createId('comp'),
      name: 'End-Sem Major Exam',
      category: 'Major',
      obtainedMarks: null,
      maxMarks: 100,
      weightage: 50,
    },
  ];
}

export default function App() {
  const [store, setStore] = useState<AcademicStore>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.semesters) && Array.isArray(parsed.subjects)) {
          return {
            ...SEED_ACADEMIC_STORE,
            ...parsed,
            flashcards: Array.isArray(parsed.flashcards)
              ? parsed.flashcards
              : SEED_ACADEMIC_STORE.flashcards,
            quickTasks: Array.isArray(parsed.quickTasks)
              ? parsed.quickTasks
              : SEED_ACADEMIC_STORE.quickTasks,
            contacts: Array.isArray(parsed.contacts)
              ? parsed.contacts
              : SEED_ACADEMIC_STORE.contacts,
            expenses: Array.isArray(parsed.expenses)
              ? parsed.expenses
              : SEED_ACADEMIC_STORE.expenses,
            labRecords: Array.isArray(parsed.labRecords)
              ? parsed.labRecords
              : SEED_ACADEMIC_STORE.labRecords,
            timeBlocks: Array.isArray(parsed.timeBlocks)
              ? parsed.timeBlocks
              : SEED_ACADEMIC_STORE.timeBlocks,
            formulas: Array.isArray(parsed.formulas)
              ? parsed.formulas
              : SEED_ACADEMIC_STORE.formulas,
            targetDegreeCredits:
              typeof parsed.targetDegreeCredits === 'number'
                ? parsed.targetDegreeCredits
                : SEED_ACADEMIC_STORE.targetDegreeCredits,
          } as AcademicStore;
        }
      }
    } catch {
      // ignore parse errors
    }
    return SEED_ACADEMIC_STORE;
  });

  const [theme, setTheme] = useState<ThemePreferences>(() => {
    try {
      const raw = localStorage.getItem(THEME_PREFS_KEY);
      if (raw) {
        return { ...DEFAULT_THEME, ...JSON.parse(raw) };
      }
      const legacy = localStorage.getItem(LEGACY_THEME_KEY);
      if (legacy === 'dark') {
        return { ...DEFAULT_THEME, mode: 'dark' };
      }
    } catch {
      // ignore
    }
    return DEFAULT_THEME;
  });

  const [activeNav, setActiveNav] = useState<NavSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Modals
  const [semestersModalOpen, setSemestersModalOpen] = useState(false);
  const [addSubjectModalOpen, setAddSubjectModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [themeModalOpen, setThemeModalOpen] = useState(false);

  // Inbuilt AI Scanner Modal (accessible across tabs)
  const [aiScannerOpen, setAiScannerOpen] = useState(false);
  const [aiScannerFile, setAiScannerFile] = useState<File | null>(null);
  const [aiScannerPrepared, setAiScannerPrepared] = useState<PreparedFilePayload | null>(null);
  const [aiScannerSubjectId, setAiScannerSubjectId] = useState<string | undefined>(undefined);
  const [aiScannerHint, setAiScannerHint] = useState<string | undefined>(undefined);

  const openAiScanner = (opts?: {
    file?: File;
    prepared?: PreparedFilePayload;
    subjectId?: string;
    hint?: string;
  }) => {
    setAiScannerFile(opts?.file ?? null);
    setAiScannerPrepared(opts?.prepared ?? null);
    setAiScannerSubjectId(opts?.subjectId);
    setAiScannerHint(opts?.hint);
    setAiScannerOpen(true);
  };

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch {
      // ignore storage quota error
    }
  }, [store]);

  useEffect(() => {
    const root = document.documentElement;

    const applyAccentVars = (isDark: boolean) => {
      const hex = theme.customAccentHex;
      if (hex && /^#[0-9a-fA-F]{6}$/.test(hex)) {
        root.style.setProperty('--accent-solid', hex);
        root.style.setProperty('--accent-hover', `color-mix(in srgb, ${hex} 84%, black)`);
        root.style.setProperty(
          '--accent-text',
          isDark ? `color-mix(in srgb, ${hex} 60%, white)` : hex
        );
        root.style.setProperty(
          '--accent-soft',
          isDark
            ? `color-mix(in srgb, ${hex} 24%, transparent)`
            : `color-mix(in srgb, ${hex} 11%, white)`
        );
        root.style.setProperty('--accent-border', hex);
      } else {
        root.style.removeProperty('--accent-solid');
        root.style.removeProperty('--accent-hover');
        root.style.removeProperty('--accent-text');
        root.style.removeProperty('--accent-soft');
        root.style.removeProperty('--accent-border');
      }
    };

    const applyDark = (isDark: boolean) => {
      if (isDark) root.classList.add('dark');
      else root.classList.remove('dark');
      applyAccentVars(isDark);
    };

    root.setAttribute('data-theme', theme.preset);
    root.setAttribute('data-heading-font', theme.headingFont);
    root.setAttribute('data-body-font', theme.bodyFont ?? 'dmsans');
    root.setAttribute('data-oled', theme.oledDark ? 'true' : 'false');

    if (theme.mode === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      applyDark(mq.matches);
      const listener = (e: MediaQueryListEvent) => applyDark(e.matches);
      mq.addEventListener('change', listener);
      try {
        localStorage.setItem(THEME_PREFS_KEY, JSON.stringify(theme));
      } catch {
        // ignore
      }
      return () => mq.removeEventListener('change', listener);
    } else {
      applyDark(theme.mode === 'dark');
    }

    try {
      localStorage.setItem(THEME_PREFS_KEY, JSON.stringify(theme));
    } catch {
      // ignore
    }
  }, [theme]);

  const sortedSemesters = useMemo(
    () => [...store.semesters].sort((a, b) => a.order - b.order),
    [store.semesters]
  );

  const activeSemester =
    store.semesters.find((s) => s.id === store.activeSemesterId) ?? store.semesters[0];

  const activeSubjects = useMemo(
    () => store.subjects.filter((s) => s.semesterId === activeSemester?.id),
    [store.subjects, activeSemester]
  );

  const activeSchedule = useMemo(
    () => store.schedule.filter((s) => s.semesterId === activeSemester?.id),
    [store.schedule, activeSemester]
  );

  const activeDeadlines = useMemo(
    () => store.deadlines.filter((d) => d.semesterId === activeSemester?.id),
    [store.deadlines, activeSemester]
  );

  const activeAttendance = useMemo(
    () => store.attendance.filter((a) => a.semesterId === activeSemester?.id),
    [store.attendance, activeSemester]
  );

  const activeStudySessions = useMemo(
    () => store.studySessions.filter((st) => st.semesterId === activeSemester?.id),
    [store.studySessions, activeSemester]
  );

  const activeFlashcards = useMemo(
    () => (store.flashcards ?? []).filter((f) => f.semesterId === activeSemester?.id),
    [store.flashcards, activeSemester]
  );

  const activeTasks = useMemo(
    () => (store.quickTasks ?? []).filter((t) => t.semesterId === activeSemester?.id),
    [store.quickTasks, activeSemester]
  );

  const activeExpenses = useMemo(
    () => (store.expenses ?? []).filter((ex) => ex.semesterId === activeSemester?.id),
    [store.expenses, activeSemester]
  );

  const activeLabRecords = useMemo(
    () => (store.labRecords ?? []).filter((r) => r.semesterId === activeSemester?.id),
    [store.labRecords, activeSemester]
  );

  const activeTimeBlocks = useMemo(
    () => (store.timeBlocks ?? []).filter((b) => b.semesterId === activeSemester?.id),
    [store.timeBlocks, activeSemester]
  );

  const activeFormulas = useMemo(
    () => (store.formulas ?? []).filter((f) => f.semesterId === activeSemester?.id),
    [store.formulas, activeSemester]
  );

  const { cgpa } = useMemo(
    () => computeCGPA(store.semesters, store.subjects, store.gradingScale, true),
    [store.semesters, store.subjects, store.gradingScale]
  );

  const { sgpa } = useMemo(
    () => computeSemesterSGPA(activeSubjects, store.gradingScale),
    [activeSubjects, store.gradingScale]
  );

  // Handlers
  const handleSelectSemester = (semesterId: string) => {
    setStore((prev) => ({ ...prev, activeSemesterId: semesterId }));
  };

  const handleAddSemester = (sem: Omit<Semester, 'id'>) => {
    const newId = createId('sem');
    setStore((prev) => ({
      ...prev,
      semesters: [...prev.semesters, { ...sem, id: newId }],
      activeSemesterId: newId,
    }));
  };

  const handleUpdateSemesterStatus = (id: string, status: Semester['status']) => {
    setStore((prev) => ({
      ...prev,
      semesters: prev.semesters.map((s) => (s.id === id ? { ...s, status } : s)),
    }));
  };

  const handleDeleteSemester = (id: string) => {
    setStore((prev) => {
      const remaining = prev.semesters.filter((s) => s.id !== id);
      const nextActive =
        prev.activeSemesterId === id ? remaining[remaining.length - 1]?.id ?? '' : prev.activeSemesterId;
      return {
        ...prev,
        semesters: remaining,
        activeSemesterId: nextActive,
        subjects: prev.subjects.filter((sub) => sub.semesterId !== id),
        schedule: prev.schedule.filter((sch) => sch.semesterId !== id),
        deadlines: prev.deadlines.filter((d) => d.semesterId !== id),
        attendance: prev.attendance.filter((a) => a.semesterId !== id),
        studySessions: prev.studySessions.filter((st) => st.semesterId !== id),
        flashcards: (prev.flashcards ?? []).filter((f) => f.semesterId !== id),
        quickTasks: (prev.quickTasks ?? []).filter((t) => t.semesterId !== id),
        expenses: (prev.expenses ?? []).filter((e) => e.semesterId !== id),
        labRecords: (prev.labRecords ?? []).filter((r) => r.semesterId !== id),
        timeBlocks: (prev.timeBlocks ?? []).filter((b) => b.semesterId !== id),
        formulas: (prev.formulas ?? []).filter((f) => f.semesterId !== id),
      };
    });
  };

  const handleAddSubject = (
    payload: Omit<
      Subject,
      'id' | 'semesterId' | 'syllabusUnits' | 'textbooks' | 'resources' | 'notes' | 'assessments'
    >
  ) => {
    const newSubj: Subject = {
      ...payload,
      id: createId('subj'),
      semesterId: activeSemester.id,
      syllabusUnits: [],
      textbooks: [],
      resources: [],
      notes: '',
      assessments: createDefaultAssessments(),
    };
    setStore((prev) => ({ ...prev, subjects: [...prev.subjects, newSubj] }));
  };

  const handleUpdateSubject = (updated: Subject) => {
    setStore((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) => (s.id === updated.id ? updated : s)),
    }));
  };

  const handleDeleteSubject = (subjectId: string) => {
    setStore((prev) => ({
      ...prev,
      subjects: prev.subjects.filter((s) => s.id !== subjectId),
      schedule: prev.schedule.filter((s) => s.subjectId !== subjectId),
      deadlines: prev.deadlines.filter((d) => d.subjectId !== subjectId),
      attendance: prev.attendance.filter((a) => a.subjectId !== subjectId),
      studySessions: prev.studySessions.filter((st) => st.subjectId !== subjectId),
      flashcards: (prev.flashcards ?? []).filter((f) => f.subjectId !== subjectId),
      labRecords: (prev.labRecords ?? []).filter((r) => r.subjectId !== subjectId),
      timeBlocks: (prev.timeBlocks ?? []).filter((b) => b.subjectId !== subjectId),
      formulas: (prev.formulas ?? []).filter((f) => f.subjectId !== subjectId),
    }));
  };

  const handleAppendNotesToSubject = (subjectId: string, notesMarkdown: string) => {
    setStore((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) =>
        s.id === subjectId
          ? {
              ...s,
              notes: s.notes.trim() ? `${s.notes.trim()}\n\n${notesMarkdown}` : notesMarkdown,
            }
          : s
      ),
    }));
  };

  const handleAddScheduleSlot = (slot: Omit<ScheduleSlot, 'id' | 'semesterId'>) => {
    setStore((prev) => ({
      ...prev,
      schedule: [...prev.schedule, { ...slot, id: createId('sch'), semesterId: activeSemester.id }],
    }));
  };

  const handleImportScheduleSlots = (importedSlots: ImportedTimetableSlot[]) => {
    setStore((prev) => {
      const semId = prev.activeSemesterId;
      const semSubjects = prev.subjects.filter((s) => s.semesterId === semId);
      const newlyCreatedSubjects: Subject[] = [];
      const newSlots: ScheduleSlot[] = [];

      const findOrCreateSubjectId = (code: string, name: string, room: string): string => {
        const cLower = code.trim().toLowerCase();
        const nLower = name.trim().toLowerCase();
        const pool = [...semSubjects, ...newlyCreatedSubjects];
        const match = pool.find(
          (s) =>
            (cLower && s.code.toLowerCase() === cLower) ||
            (nLower && s.name.toLowerCase() === nLower)
        );
        if (match) return match.id;

        const accentOpt = ACCENT_OPTIONS[pool.length % ACCENT_OPTIONS.length];
        const created: Subject = {
          id: createId('subj'),
          semesterId: semId,
          code: code.trim().toUpperCase() || `CRS${pool.length + 1}`,
          name: name.trim() || code.trim().toUpperCase() || 'New Course',
          credits: 4,
          instructor: 'Faculty TBA',
          room: room || 'TBA',
          accent: accentOpt.id,
          targetAttendance: 75,
          syllabusUnits: [],
          textbooks: [],
          resources: [],
          notes: '',
          assessments: createDefaultAssessments(),
        };
        newlyCreatedSubjects.push(created);
        return created.id;
      };

      for (const slot of importedSlots) {
        const subjectId = findOrCreateSubjectId(slot.subjectCode, slot.subjectName, slot.room);
        newSlots.push({
          id: createId('sch'),
          semesterId: semId,
          subjectId,
          dayOfWeek: slot.dayOfWeek,
          startTime: slot.startTime,
          endTime: slot.endTime,
          classType: slot.classType,
          room: slot.room || 'TBA',
        });
      }

      return {
        ...prev,
        subjects: [...prev.subjects, ...newlyCreatedSubjects],
        schedule: [...prev.schedule, ...newSlots],
      };
    });
  };

  const handleImportSyllabus = (
    payload: ImportedSyllabusPayload,
    targetSubjectId: string | 'new',
    mode: 'merge' | 'replace'
  ) => {
    setStore((prev) => {
      const semId = prev.activeSemesterId;
      const semSubjects = prev.subjects.filter((s) => s.semesterId === semId);

      const buildUnits = (startNum: number) =>
        payload.units.map((u, idx) => ({
          id: createId('unit'),
          unitNumber: startNum + idx,
          title: u.title,
          hours: u.hours,
          topics: (u.topics ?? []).map((t) => ({
            id: createId('topic'),
            title: t,
            completed: false,
            mastery: 'unstarted' as const,
          })),
        }));

      if (targetSubjectId === 'new') {
        const accentOpt = ACCENT_OPTIONS[semSubjects.length % ACCENT_OPTIONS.length];
        const created: Subject = {
          id: createId('subj'),
          semesterId: semId,
          code: (payload.subjectCode || `CRS${semSubjects.length + 1}`).toUpperCase(),
          name: payload.subjectName || 'Imported Course',
          credits: payload.credits && payload.credits > 0 ? payload.credits : 4,
          instructor: payload.instructor || 'Faculty TBA',
          room: 'TBA',
          accent: accentOpt.id,
          targetAttendance: 75,
          syllabusUnits: buildUnits(1),
          textbooks: payload.textbooks ?? [],
          resources: [],
          notes: payload.notes ?? '',
          assessments: createDefaultAssessments(),
        };
        return {
          ...prev,
          subjects: [...prev.subjects, created],
        };
      }

      return {
        ...prev,
        subjects: prev.subjects.map((s) => {
          if (s.id !== targetSubjectId) return s;
          const nextUnits =
            mode === 'replace'
              ? buildUnits(1)
              : [...s.syllabusUnits, ...buildUnits(s.syllabusUnits.length + 1)];
          const mergedBooks = Array.from(
            new Set([...s.textbooks, ...(payload.textbooks ?? [])])
          );
          const mergedNotes = payload.notes
            ? s.notes
              ? `${s.notes}\n\n${payload.notes}`
              : payload.notes
            : s.notes;
          return {
            ...s,
            syllabusUnits: nextUnits,
            textbooks: mergedBooks,
            notes: mergedNotes,
          };
        }),
      };
    });
  };

  const handleUpdateScheduleSlot = (slot: ScheduleSlot) => {
    setStore((prev) => ({
      ...prev,
      schedule: prev.schedule.map((s) => (s.id === slot.id ? slot : s)),
    }));
  };

  const handleDeleteScheduleSlot = (id: string) => {
    setStore((prev) => ({
      ...prev,
      schedule: prev.schedule.filter((s) => s.id !== id),
    }));
  };

  const handleAddDeadline = (item: Omit<DeadlineItem, 'id' | 'semesterId'>) => {
    setStore((prev) => ({
      ...prev,
      deadlines: [
        ...prev.deadlines,
        { ...item, id: createId('dl'), semesterId: activeSemester.id },
      ],
    }));
  };

  const handleUpdateDeadline = (item: DeadlineItem) => {
    setStore((prev) => ({
      ...prev,
      deadlines: prev.deadlines.map((d) => (d.id === item.id ? item : d)),
    }));
  };

  const handleToggleDeadlineStatus = (id: string) => {
    setStore((prev) => ({
      ...prev,
      deadlines: prev.deadlines.map((d) =>
        d.id === id
          ? { ...d, status: d.status === 'Completed' ? 'Pending' : 'Completed' }
          : d
      ),
    }));
  };

  const handleImportExamDatesheet = (exams: ImportedExamItem[]) => {
    setStore((prev) => {
      const semId = prev.activeSemesterId;
      const semSubjects = prev.subjects.filter((s) => s.semesterId === semId);
      const newlyCreatedSubjects: Subject[] = [];
      const newDeadlines: DeadlineItem[] = [];

      const findOrCreateSubjectId = (code: string, name: string): string => {
        const cLower = code.trim().toLowerCase();
        const nLower = name.trim().toLowerCase();
        const pool = [...semSubjects, ...newlyCreatedSubjects];
        const match = pool.find(
          (s) =>
            (cLower && s.code.toLowerCase() === cLower) ||
            (nLower && s.name.toLowerCase() === nLower)
        );
        if (match) return match.id;

        const accentOpt = ACCENT_OPTIONS[pool.length % ACCENT_OPTIONS.length];
        const created: Subject = {
          id: createId('subj'),
          semesterId: semId,
          code: code.trim().toUpperCase() || `CRS${pool.length + 1}`,
          name: name.trim() || code.trim().toUpperCase() || 'New Course',
          credits: 4,
          instructor: 'Faculty TBA',
          room: 'TBA',
          accent: accentOpt.id,
          targetAttendance: 75,
          syllabusUnits: [],
          textbooks: [],
          resources: [],
          notes: '',
          assessments: createDefaultAssessments(),
        };
        newlyCreatedSubjects.push(created);
        return created.id;
      };

      for (const exam of exams) {
        const subjectId = findOrCreateSubjectId(exam.subjectCode, exam.subjectName);
        newDeadlines.push({
          id: createId('dl'),
          semesterId: semId,
          subjectId,
          title: exam.title,
          category: exam.category,
          dueDate: exam.dueDate,
          dueTime: exam.dueTime || '09:30',
          priority: 'High',
          status: 'Pending',
          weightage: exam.weightage,
          location: exam.location || undefined,
          notes: exam.notes || undefined,
        });
      }

      return {
        ...prev,
        subjects: [...prev.subjects, ...newlyCreatedSubjects],
        deadlines: [...prev.deadlines, ...newDeadlines],
      };
    });
  };

  const handleSaveAiDeadlines = (items: AiDeadlineSaveItem[]) => {
    setStore((prev) => {
      const semId = prev.activeSemesterId;
      const semSubjects = prev.subjects.filter((s) => s.semesterId === semId);
      const newlyCreatedSubjects: Subject[] = [];
      const newDeadlines: DeadlineItem[] = [];

      const findOrCreateSubjectId = (code?: string): string => {
        const cLower = (code ?? '').trim().toLowerCase();
        const pool = [...semSubjects, ...newlyCreatedSubjects];
        const match = pool.find((s) => cLower && s.code.toLowerCase() === cLower);
        if (match) return match.id;
        const accentOpt = ACCENT_OPTIONS[pool.length % ACCENT_OPTIONS.length];
        const created: Subject = {
          id: createId('subj'),
          semesterId: semId,
          code: (code ?? '').trim().toUpperCase() || `CRS${pool.length + 1}`,
          name: (code ?? '').trim().toUpperCase() || 'Imported Course',
          credits: 4,
          instructor: 'Faculty TBA',
          room: 'TBA',
          accent: accentOpt.id,
          targetAttendance: 75,
          syllabusUnits: [],
          textbooks: [],
          resources: [],
          notes: '',
          assessments: createDefaultAssessments(),
        };
        newlyCreatedSubjects.push(created);
        return created.id;
      };

      for (const item of items) {
        const subjectId =
          item.targetSubjectId === 'new'
            ? findOrCreateSubjectId(item.subjectCode)
            : item.targetSubjectId;
        newDeadlines.push({
          id: createId('dl'),
          semesterId: semId,
          subjectId,
          title: item.title,
          category: item.category,
          dueDate: item.dueDate,
          dueTime: item.dueTime || '23:59',
          priority: 'Medium',
          status: 'Pending',
          location: item.location || undefined,
        });
      }

      return {
        ...prev,
        subjects: [...prev.subjects, ...newlyCreatedSubjects],
        deadlines: [...prev.deadlines, ...newDeadlines],
      };
    });
  };

  const handleDeleteDeadline = (id: string) => {
    setStore((prev) => ({
      ...prev,
      deadlines: prev.deadlines.filter((d) => d.id !== id),
    }));
  };

  const handleLogAttendance = (
    subjectId: string,
    status: AttendanceStatus,
    classType: ClassType,
    note?: string,
    date?: string
  ) => {
    setStore((prev) => ({
      ...prev,
      attendance: [
        ...prev.attendance,
        {
          id: createId('att'),
          semesterId: activeSemester.id,
          subjectId,
          date: date ?? getTodayISO(),
          status,
          classType,
          note,
        },
      ],
    }));
  };

  const handleUpdateAttendanceEntry = (updated: AttendanceEntry) => {
    setStore((prev) => ({
      ...prev,
      attendance: prev.attendance.map((a) => (a.id === updated.id ? updated : a)),
    }));
  };

  const handleDeleteAttendanceEntry = (id: string) => {
    setStore((prev) => ({
      ...prev,
      attendance: prev.attendance.filter((a) => a.id !== id),
    }));
  };

  const handleUpdateTargetAttendance = (subjectId: string, target: number) => {
    setStore((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) =>
        s.id === subjectId ? { ...s, targetAttendance: target } : s
      ),
    }));
  };

  const handleUpdateSubjectAssessments = (
    subjectId: string,
    assessments: AssessmentComponent[]
  ) => {
    setStore((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) => (s.id === subjectId ? { ...s, assessments } : s)),
    }));
  };

  const handleUpdateSubjectCredits = (subjectId: string, credits: number) => {
    setStore((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) => (s.id === subjectId ? { ...s, credits } : s)),
    }));
  };

  const handleChangeGradingScale = (gradingScale: GradingScaleType) => {
    setStore((prev) => ({ ...prev, gradingScale }));
  };

  const handleAddStudySession = (session: Omit<StudySession, 'id' | 'semesterId'>) => {
    setStore((prev) => ({
      ...prev,
      studySessions: [
        ...prev.studySessions,
        { ...session, id: createId('st'), semesterId: activeSemester.id },
      ],
    }));
  };

  const handleDeleteStudySession = (id: string) => {
    setStore((prev) => ({
      ...prev,
      studySessions: prev.studySessions.filter((st) => st.id !== id),
    }));
  };

  // Flashcards handlers
  const handleAddFlashcards = (cards: Omit<Flashcard, 'id' | 'semesterId'>[]) => {
    const stamped = cards.map((c) => ({
      ...c,
      id: createId('fc'),
      semesterId: activeSemester.id,
    }));
    setStore((prev) => ({
      ...prev,
      flashcards: [...(prev.flashcards ?? []), ...stamped],
    }));
  };

  const handleImportFlashcards = (
    items: (ImportedFlashcardItem & { targetSubjectId: string | 'new' })[]
  ) => {
    setStore((prev) => {
      const semId = prev.activeSemesterId;
      const semSubjects = prev.subjects.filter((s) => s.semesterId === semId);
      const newlyCreatedSubjects: Subject[] = [];
      const newCards: Flashcard[] = [];

      const getOrCreateSubject = (code?: string, name?: string): string => {
        const cLower = (code ?? '').trim().toLowerCase();
        const nLower = (name ?? '').trim().toLowerCase();
        const pool = [...semSubjects, ...newlyCreatedSubjects];
        const match = pool.find(
          (s) =>
            (cLower && s.code.toLowerCase() === cLower) ||
            (nLower && s.name.toLowerCase() === nLower)
        );
        if (match) return match.id;
        const accentOpt = ACCENT_OPTIONS[pool.length % ACCENT_OPTIONS.length];
        const created: Subject = {
          id: createId('subj'),
          semesterId: semId,
          code: (code ?? '').trim().toUpperCase() || `CRS${pool.length + 1}`,
          name: (name ?? '').trim() || (code ?? '').trim().toUpperCase() || 'Imported Course',
          credits: 4,
          instructor: 'Faculty TBA',
          room: 'TBA',
          accent: accentOpt.id,
          targetAttendance: 75,
          syllabusUnits: [],
          textbooks: [],
          resources: [],
          notes: '',
          assessments: createDefaultAssessments(),
        };
        newlyCreatedSubjects.push(created);
        return created.id;
      };

      for (const item of items) {
        const subjectId =
          item.targetSubjectId === 'new'
            ? getOrCreateSubject(item.subjectCode, item.subjectName)
            : item.targetSubjectId;
        newCards.push({
          id: createId('fc'),
          semesterId: semId,
          subjectId,
          front: item.front,
          back: item.back,
          confidence: 'New',
        });
      }

      return {
        ...prev,
        subjects: [...prev.subjects, ...newlyCreatedSubjects],
        flashcards: [...(prev.flashcards ?? []), ...newCards],
      };
    });
  };

  const handleUpdateFlashcardConfidence = (id: string, confidence: FlashcardConfidence) => {
    setStore((prev) => ({
      ...prev,
      flashcards: (prev.flashcards ?? []).map((f) =>
        f.id === id ? { ...f, confidence, lastReviewed: getTodayISO() } : f
      ),
    }));
  };

  const handleDeleteFlashcard = (id: string) => {
    setStore((prev) => ({
      ...prev,
      flashcards: (prev.flashcards ?? []).filter((f) => f.id !== id),
    }));
  };

  // Toolkit handlers
  const handleAddTask = (task: Omit<QuickTask, 'id' | 'semesterId'>) => {
    setStore((prev) => ({
      ...prev,
      quickTasks: [
        ...(prev.quickTasks ?? []),
        { ...task, id: createId('qt'), semesterId: activeSemester.id },
      ],
    }));
  };

  const handleToggleTask = (id: string) => {
    setStore((prev) => ({
      ...prev,
      quickTasks: (prev.quickTasks ?? []).map((t) =>
        t.id === id ? { ...t, completed: !t.completed } : t
      ),
    }));
  };

  const handleDeleteTask = (id: string) => {
    setStore((prev) => ({
      ...prev,
      quickTasks: (prev.quickTasks ?? []).filter((t) => t.id !== id),
    }));
  };

  const handleAddContact = (contact: Omit<CampusContact, 'id'>) => {
    setStore((prev) => ({
      ...prev,
      contacts: [...(prev.contacts ?? []), { ...contact, id: createId('cc') }],
    }));
  };

  const handleDeleteContact = (id: string) => {
    setStore((prev) => ({
      ...prev,
      contacts: (prev.contacts ?? []).filter((c) => c.id !== id),
    }));
  };

  const handleAddExpense = (expense: Omit<SemesterExpense, 'id' | 'semesterId'>) => {
    setStore((prev) => ({
      ...prev,
      expenses: [
        ...(prev.expenses ?? []),
        { ...expense, id: createId('ex'), semesterId: activeSemester.id },
      ],
    }));
  };

  const handleDeleteExpense = (id: string) => {
    setStore((prev) => ({
      ...prev,
      expenses: (prev.expenses ?? []).filter((e) => e.id !== id),
    }));
  };

  // Daily Timeblock Planner handlers
  const handleAddTimeBlock = (block: Omit<TimeBlock, 'id' | 'semesterId'>) => {
    setStore((prev) => ({
      ...prev,
      timeBlocks: [
        ...(prev.timeBlocks ?? []),
        { ...block, id: createId('tb'), semesterId: activeSemester.id },
      ],
    }));
  };

  const handleToggleTimeBlock = (id: string) => {
    setStore((prev) => ({
      ...prev,
      timeBlocks: (prev.timeBlocks ?? []).map((b) =>
        b.id === id ? { ...b, completed: !b.completed } : b
      ),
    }));
  };

  const handleDeleteTimeBlock = (id: string) => {
    setStore((prev) => ({
      ...prev,
      timeBlocks: (prev.timeBlocks ?? []).filter((b) => b.id !== id),
    }));
  };

  // Lab Records handlers
  const handleAddLabRecord = (record: Omit<LabRecord, 'id' | 'semesterId'>) => {
    setStore((prev) => ({
      ...prev,
      labRecords: [
        ...(prev.labRecords ?? []),
        { ...record, id: createId('lab'), semesterId: activeSemester.id },
      ],
    }));
  };

  const handleUpdateLabRecord = (record: LabRecord) => {
    setStore((prev) => ({
      ...prev,
      labRecords: (prev.labRecords ?? []).map((r) => (r.id === record.id ? record : r)),
    }));
  };

  const handleDeleteLabRecord = (id: string) => {
    setStore((prev) => ({
      ...prev,
      labRecords: (prev.labRecords ?? []).filter((r) => r.id !== id),
    }));
  };

  // Formula Vault handlers
  const handleAddFormula = (card: Omit<FormulaCard, 'id' | 'semesterId'>) => {
    setStore((prev) => ({
      ...prev,
      formulas: [
        ...(prev.formulas ?? []),
        { ...card, id: createId('fm'), semesterId: activeSemester.id },
      ],
    }));
  };

  const handleImportFormulas = (
    items: (ImportedFormulaItem & { targetSubjectId: string | 'new' })[]
  ) => {
    setStore((prev) => {
      const semId = prev.activeSemesterId;
      const semSubjects = prev.subjects.filter((s) => s.semesterId === semId);
      const newlyCreatedSubjects: Subject[] = [];
      const newFormulas: FormulaCard[] = [];

      const getOrCreateSubject = (code?: string, name?: string): string => {
        const cLower = (code ?? '').trim().toLowerCase();
        const nLower = (name ?? '').trim().toLowerCase();
        const pool = [...semSubjects, ...newlyCreatedSubjects];
        const match = pool.find(
          (s) =>
            (cLower && s.code.toLowerCase() === cLower) ||
            (nLower && s.name.toLowerCase() === nLower)
        );
        if (match) return match.id;
        const accentOpt = ACCENT_OPTIONS[pool.length % ACCENT_OPTIONS.length];
        const created: Subject = {
          id: createId('subj'),
          semesterId: semId,
          code: (code ?? '').trim().toUpperCase() || `CRS${pool.length + 1}`,
          name: (name ?? '').trim() || (code ?? '').trim().toUpperCase() || 'Imported Course',
          credits: 4,
          instructor: 'Faculty TBA',
          room: 'TBA',
          accent: accentOpt.id,
          targetAttendance: 75,
          syllabusUnits: [],
          textbooks: [],
          resources: [],
          notes: '',
          assessments: createDefaultAssessments(),
        };
        newlyCreatedSubjects.push(created);
        return created.id;
      };

      for (const item of items) {
        const subjectId =
          item.targetSubjectId === 'new'
            ? getOrCreateSubject(item.subjectCode, item.subjectName)
            : item.targetSubjectId;
        newFormulas.push({
          id: createId('fm'),
          semesterId: semId,
          subjectId,
          title: item.title,
          expression: item.expression,
          variables: item.variables,
          notes: item.notes,
        });
      }

      return {
        ...prev,
        subjects: [...prev.subjects, ...newlyCreatedSubjects],
        formulas: [...(prev.formulas ?? []), ...newFormulas],
      };
    });
  };

  const handleDeleteFormula = (id: string) => {
    setStore((prev) => ({
      ...prev,
      formulas: (prev.formulas ?? []).filter((f) => f.id !== id),
    }));
  };

  const currentNavLabel = NAV_ITEMS.find((n) => n.id === activeNav)?.label ?? 'Overview';

  const isCurrentlyDark =
    theme.mode === 'dark' ||
    (theme.mode === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  const canvasPatternClass =
    theme.backgroundPattern === 'dots'
      ? 'bg-pattern-dots'
      : theme.backgroundPattern === 'grid'
      ? 'bg-pattern-grid'
      : theme.backgroundPattern === 'wash'
      ? 'bg-pattern-wash'
      : 'bg-theme-canvas';

  const hasCustomBackground =
    theme.backgroundPattern === 'custom' && Boolean(theme.backgroundImage);

  const scrimOpacity = theme.backgroundScrimOpacity ?? 0.82;
  const scrimColor = isCurrentlyDark
    ? theme.oledDark
      ? `rgba(0, 0, 0, ${scrimOpacity})`
      : `rgba(2, 6, 23, ${scrimOpacity})`
    : `rgba(248, 250, 252, ${scrimOpacity})`;

  const MOBILE_TABS: { id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: 'Home', icon: LayoutDashboard },
    { id: 'courses', label: 'Courses', icon: LibraryBig },
    { id: 'timetable', label: 'Schedule', icon: CalendarDays },
    { id: 'deadlines', label: 'Deadlines', icon: ListChecks },
  ];
  const isMobileMoreActive = !MOBILE_TABS.some((t) => t.id === activeNav);

  const sidebarContent = (
    <div className="flex flex-col h-full pb-safe">
      <div className="px-5 h-14 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
        <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 font-display whitespace-nowrap">
          TermDesk
        </span>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Semester Switcher */}
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-2 shrink-0">
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>Active Semester</span>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              setSemestersModalOpen(true);
            }}
            className="text-accent hover:underline font-medium py-1 px-1"
          >
            Manage
          </button>
        </div>
        <select
          value={activeSemester?.id ?? ''}
          onChange={(e) => handleSelectSemester(e.target.value)}
          aria-label="Active semester"
          className="w-full text-xs font-medium px-2.5 py-2.5 lg:py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
        >
          {sortedSemesters.map((sem) => (
            <option key={sem.id} value={sem.id}>
              {sem.name} · {sem.termLabel}
            </option>
          ))}
        </select>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto" aria-label="Primary workspace navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveNav(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3 min-h-[44px] lg:min-h-0 py-2.5 lg:py-2 rounded-md text-sm font-medium transition-colors whitespace-nowrap active:scale-[0.99] ${
                isActive
                  ? 'bg-accent-soft text-accent'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Sidebar Bottom Academic Summary */}
      <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5 text-xs shrink-0">
        <div className="flex items-center justify-between">
          <span className="text-slate-500 dark:text-slate-400">CGPA / SGPA</span>
          <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
            {cgpa !== null ? cgpa.toFixed(2) : '—'} / {sgpa !== null ? sgpa.toFixed(2) : '—'}
          </span>
        </div>
        <div className="text-slate-500 dark:text-slate-400 truncate">
          {store.studentName} · {activeSubjects.length} courses
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              setThemeModalOpen(true);
            }}
            className="min-h-[40px] lg:min-h-0 py-2 px-2.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors inline-flex items-center justify-center gap-1.5 font-medium"
          >
            <Palette className="w-3.5 h-3.5" /> Theme
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              setSettingsModalOpen(true);
            }}
            className="min-h-[40px] lg:min-h-0 py-2 px-2.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors inline-flex items-center justify-center gap-1.5 font-medium"
          >
            <Settings className="w-3.5 h-3.5" /> Backup
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div
      className={`min-h-dvh flex text-slate-900 dark:text-slate-100 relative overflow-x-clip ${
        hasCustomBackground ? 'bg-theme-canvas' : canvasPatternClass
      }`}
    >
      {/* Custom Background Wallpaper + Scrim */}
      {hasCustomBackground ? (
        <>
          <div
            className="fixed inset-0 bg-cover bg-center pointer-events-none z-0"
            style={{ backgroundImage: `url(${theme.backgroundImage})` }}
            aria-hidden="true"
          />
          <div
            className="fixed inset-0 pointer-events-none z-0"
            style={{ backgroundColor: scrimColor }}
            aria-hidden="true"
          />
        </>
      ) : null}

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-r border-slate-200 dark:border-slate-800 z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 h-full z-10 shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0 relative z-10">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 h-14 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden min-h-[40px] min-w-[40px] -ml-1 flex items-center justify-center rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-transform"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 dark:text-slate-400 hidden sm:inline whitespace-nowrap">
                {activeSemester?.name ?? 'Semester'} ({activeSemester?.termLabel ?? ''})
              </span>
              <span className="text-slate-400 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-slate-900 dark:text-slate-100 truncate text-[15px] sm:text-sm">
                {currentNavLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openAiScanner()}
              className="min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 px-2.5 py-2 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-95"
              title="Scan & read any file or photo with inbuilt AI"
              aria-label="AI Scan"
            >
              <ScanText className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-accent" />
              <span className="hidden sm:inline">AI Scan</span>
            </button>

            <button
              type="button"
              onClick={() => setThemeModalOpen(true)}
              className="min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 px-2.5 py-2 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-95"
              title="Customize color theme, dark mode, & background"
              aria-label="Theme & Background"
            >
              <Palette className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-accent" />
              <span className="hidden sm:inline">Theme &amp; BG</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setTheme((prev) => ({
                  ...prev,
                  mode: isCurrentlyDark ? 'light' : 'dark',
                }))
              }
              className="min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 px-2.5 py-2 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-95"
              aria-label={isCurrentlyDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isCurrentlyDark ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {isCurrentlyDark ? (
                <>
                  <Sun className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-amber-400" />
                  <span className="hidden md:inline">Light</span>
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  <span className="hidden md:inline">Dark</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setAddSubjectModalOpen(true)}
              className="min-h-[40px] sm:min-h-0 px-2.5 sm:px-3.5 py-2 text-xs font-medium bg-accent text-white rounded-md transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 active:scale-[0.98]"
              aria-label="Add Course"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Add Course</span>
              <span className="sm:hidden">Course</span>
            </button>
          </div>
        </header>

        {/* Viewport Container */}
        <main
          className={`flex-1 max-w-[1440px] w-full mx-auto ${
            theme.compactMode ? 'p-3 pb-24 sm:p-4 sm:pb-24 lg:p-5 lg:pb-6' : 'p-3.5 pb-24 sm:p-6 sm:pb-24 lg:p-8 lg:pb-8'
          }`}
        >
          {activeNav === 'overview' ? (
            <OverviewView
              store={store}
              activeSubjects={activeSubjects}
              onNavigate={setActiveNav}
              onLogAttendance={(subjId, status, classType, note) =>
                handleLogAttendance(subjId, status, classType, note)
              }
              onToggleDeadlineStatus={handleToggleDeadlineStatus}
              onOpenQuickAdd={(tab) => {
                if (tab === 'class') setActiveNav('timetable');
                else setActiveNav('deadlines');
              }}
              onOpenAiScanner={(file) => openAiScanner({ file })}
            />
          ) : null}

          {activeNav === 'courses' ? (
            <ManageCoursesView
              semesterName={`${activeSemester?.name ?? ''} · ${activeSemester?.termLabel ?? ''}`}
              subjects={activeSubjects}
              schedule={activeSchedule}
              attendance={activeAttendance}
              deadlines={activeDeadlines}
              gradingScale={store.gradingScale}
              onOpenAddSubject={() => setAddSubjectModalOpen(true)}
              onUpdateSubject={handleUpdateSubject}
              onDeleteSubject={handleDeleteSubject}
              onLogAttendance={(subjId, status, classType, note) =>
                handleLogAttendance(subjId, status, classType, note)
              }
              onNavigate={setActiveNav}
            />
          ) : null}

          {activeNav === 'planner' ? (
            <DailyPlannerView
              semesterName={`${activeSemester?.name ?? ''} · ${activeSemester?.termLabel ?? ''}`}
              subjects={activeSubjects}
              schedule={activeSchedule}
              deadlines={activeDeadlines}
              timeBlocks={activeTimeBlocks}
              onAddBlock={handleAddTimeBlock}
              onToggleBlock={handleToggleTimeBlock}
              onDeleteBlock={handleDeleteTimeBlock}
            />
          ) : null}

          {activeNav === 'timetable' ? (
            <TimetableView
              semesterName={`${activeSemester?.name ?? ''} · ${activeSemester?.termLabel ?? ''}`}
              subjects={activeSubjects}
              schedule={activeSchedule}
              onAddSlot={handleAddScheduleSlot}
              onUpdateSlot={handleUpdateScheduleSlot}
              onDeleteSlot={handleDeleteScheduleSlot}
              onImportScheduleSlots={handleImportScheduleSlots}
              onOpenAiReader={(prepared) =>
                openAiScanner({ prepared, hint: 'Reading uploaded timetable file' })
              }
            />
          ) : null}

          {activeNav === 'deadlines' ? (
            <DeadlinesExamsView
              semesterName={`${activeSemester?.name ?? ''} · ${activeSemester?.termLabel ?? ''}`}
              subjects={activeSubjects}
              deadlines={activeDeadlines}
              onAddDeadline={handleAddDeadline}
              onUpdateDeadline={handleUpdateDeadline}
              onDeleteDeadline={handleDeleteDeadline}
              onImportExamDatesheet={handleImportExamDatesheet}
              onOpenAiReader={(prepared) =>
                openAiScanner({ prepared, hint: 'Reading uploaded datesheet / exam file' })
              }
            />
          ) : null}

          {activeNav === 'readiness' ? (
            <ExamReadinessView
              semesterName={`${activeSemester?.name ?? ''} · ${activeSemester?.termLabel ?? ''}`}
              subjects={activeSubjects}
              deadlines={activeDeadlines}
              onUpdateSubject={handleUpdateSubject}
              onOpenAiScanner={(file, subjectId) =>
                openAiScanner({
                  file,
                  subjectId,
                  hint: 'Reading question paper or study guide for exam readiness',
                })
              }
            />
          ) : null}

          {activeNav === 'attendance' ? (
            <AttendanceView
              semesterName={`${activeSemester?.name ?? ''} · ${activeSemester?.termLabel ?? ''}`}
              subjects={activeSubjects}
              attendance={activeAttendance}
              onLogAttendance={handleLogAttendance}
              onUpdateAttendanceEntry={handleUpdateAttendanceEntry}
              onDeleteAttendanceEntry={handleDeleteAttendanceEntry}
              onUpdateTargetAttendance={handleUpdateTargetAttendance}
            />
          ) : null}

          {activeNav === 'marks' ? (
            <MarksGpaView
              semesters={store.semesters}
              activeSemesterId={activeSemester?.id ?? ''}
              allSubjects={store.subjects}
              gradingScale={store.gradingScale}
              onChangeGradingScale={handleChangeGradingScale}
              onSelectSemester={handleSelectSemester}
              onUpdateSubjectAssessments={handleUpdateSubjectAssessments}
              onUpdateSubjectCredits={handleUpdateSubjectCredits}
            />
          ) : null}

          {activeNav === 'syllabus' ? (
            <SyllabusView
              semesters={store.semesters}
              activeSemesterId={activeSemester?.id ?? ''}
              allSubjects={store.subjects}
              onSelectSemester={handleSelectSemester}
              onUpdateSubject={handleUpdateSubject}
              onOpenAddSubject={() => setAddSubjectModalOpen(true)}
              onImportSyllabus={handleImportSyllabus}
              onOpenAiReader={(opts) => openAiScanner(opts)}
            />
          ) : null}

          {activeNav === 'labs' ? (
            <LabRecordsView
              semesterName={`${activeSemester?.name ?? ''} · ${activeSemester?.termLabel ?? ''}`}
              subjects={activeSubjects}
              records={activeLabRecords}
              onAddRecord={handleAddLabRecord}
              onUpdateRecord={handleUpdateLabRecord}
              onDeleteRecord={handleDeleteLabRecord}
              onOpenAiReader={(prepared, subjectId) =>
                openAiScanner({ prepared, subjectId, hint: 'Reading uploaded lab manual' })
              }
            />
          ) : null}

          {activeNav === 'formulas' ? (
            <FormulaVaultView
              semesterName={`${activeSemester?.name ?? ''} · ${activeSemester?.termLabel ?? ''}`}
              subjects={activeSubjects}
              allSubjects={store.subjects}
              semesters={store.semesters}
              gradingScale={store.gradingScale}
              targetDegreeCredits={store.targetDegreeCredits ?? 160}
              formulas={activeFormulas}
              onAddFormula={handleAddFormula}
              onImportFormulas={handleImportFormulas}
              onDeleteFormula={handleDeleteFormula}
              onUpdateTargetDegreeCredits={(targetDegreeCredits) =>
                setStore((prev) => ({ ...prev, targetDegreeCredits }))
              }
              onOpenAiReader={(prepared) =>
                openAiScanner({ prepared, hint: 'Reading uploaded formula sheet / photo' })
              }
            />
          ) : null}

          {activeNav === 'flashcards' ? (
            <FlashcardsView
              semesterName={`${activeSemester?.name ?? ''} · ${activeSemester?.termLabel ?? ''}`}
              subjects={activeSubjects}
              flashcards={activeFlashcards}
              onAddFlashcards={handleAddFlashcards}
              onImportFlashcards={handleImportFlashcards}
              onUpdateConfidence={handleUpdateFlashcardConfidence}
              onDeleteFlashcard={handleDeleteFlashcard}
              onOpenAiReader={(prepared) =>
                openAiScanner({ prepared, hint: 'Reading uploaded study material' })
              }
            />
          ) : null}

          {activeNav === 'focus' ? (
            <FocusStudyView
              semesterName={`${activeSemester?.name ?? ''} · ${activeSemester?.termLabel ?? ''}`}
              subjects={activeSubjects}
              sessions={activeStudySessions}
              onAddSession={handleAddStudySession}
              onDeleteSession={handleDeleteStudySession}
            />
          ) : null}

          {activeNav === 'toolkit' ? (
            <ToolkitView
              semesterName={`${activeSemester?.name ?? ''} · ${activeSemester?.termLabel ?? ''}`}
              currencySymbol={store.currencySymbol ?? '₹'}
              tasks={activeTasks}
              contacts={store.contacts ?? []}
              expenses={activeExpenses}
              onAddTask={handleAddTask}
              onToggleTask={handleToggleTask}
              onDeleteTask={handleDeleteTask}
              onAddContact={handleAddContact}
              onDeleteContact={handleDeleteContact}
              onAddExpense={handleAddExpense}
              onDeleteExpense={handleDeleteExpense}
              onChangeCurrency={(currencySymbol) =>
                setStore((prev) => ({ ...prev, currencySymbol }))
              }
            />
          ) : null}
        </main>
      </div>

      {/* Mobile Fixed Bottom Thumb Navigation Bar */}
      <nav
        aria-label="Mobile quick navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
      >
        <div className="grid grid-cols-5 h-14 max-w-lg mx-auto">
          {MOBILE_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeNav === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveNav(tab.id);
                  setMobileMenuOpen(false);
                }}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors active:scale-95 ${
                  isActive
                    ? 'text-accent'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="truncate max-w-[68px]">{tab.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors active:scale-95 ${
              isMobileMoreActive || mobileMenuOpen
                ? 'text-accent'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
            aria-label="Open all workspace sections"
          >
            <Menu className="w-5 h-5" />
            <span>More</span>
          </button>
        </div>
      </nav>

      {/* Modals */}
      <ManageSemestersModal
        isOpen={semestersModalOpen}
        onClose={() => setSemestersModalOpen(false)}
        semesters={store.semesters}
        activeSemesterId={activeSemester?.id ?? ''}
        onSelectSemester={handleSelectSemester}
        onAddSemester={handleAddSemester}
        onUpdateSemesterStatus={handleUpdateSemesterStatus}
        onDeleteSemester={handleDeleteSemester}
      />

      <AddSubjectModal
        isOpen={addSubjectModalOpen}
        semesterName={`${activeSemester?.name ?? ''} (${activeSemester?.termLabel ?? ''})`}
        onClose={() => setAddSubjectModalOpen(false)}
        onAddSubject={handleAddSubject}
      />

      <ThemeModal
        isOpen={themeModalOpen}
        onClose={() => setThemeModalOpen(false)}
        theme={theme}
        onChangeTheme={setTheme}
      />

      <BackupSettingsModal
        isOpen={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        store={store}
        onUpdateProfile={(studentName, programName, universityName) =>
          setStore((prev) => ({ ...prev, studentName, programName, universityName }))
        }
        onImportStore={(imported) => setStore(imported)}
        onResetSampleData={() => setStore(SEED_ACADEMIC_STORE)}
      />

      <InbuiltAiScannerModal
        isOpen={aiScannerOpen}
        onClose={() => setAiScannerOpen(false)}
        semesterName={`${activeSemester?.name ?? ''} · ${activeSemester?.termLabel ?? ''}`}
        subjects={activeSubjects}
        defaultSubjectId={aiScannerSubjectId}
        initialFile={aiScannerFile}
        initialPrepared={aiScannerPrepared}
        contextHint={aiScannerHint}
        onSaveDeadlines={handleSaveAiDeadlines}
        onSaveFormulas={handleImportFormulas}
        onSaveFlashcards={handleImportFlashcards}
        onAppendNotes={handleAppendNotesToSubject}
      />
    </div>
  );
}
