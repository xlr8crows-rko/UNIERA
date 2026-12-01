export type NavSection =
  | 'overview'
  | 'courses'
  | 'planner'
  | 'timetable'
  | 'deadlines'
  | 'attendance'
  | 'marks'
  | 'syllabus'
  | 'labs'
  | 'readiness'
  | 'formulas'
  | 'flashcards'
  | 'focus'
  | 'toolkit';

export type GradingScaleType = '10-point' | '4-point';

export type ThemePreset =
  | 'cobalt'
  | 'forest'
  | 'indigo'
  | 'crimson'
  | 'amber'
  | 'teal'
  | 'slate'
  | 'rose'
  | 'ocean'
  | 'olive'
  | 'plum'
  | 'copper'
  | 'navy'
  | 'lavender'
  | 'terracotta'
  | 'mint'
  | 'gold'
  | 'burgundy';

export type HeadingFontId =
  | 'sans'
  | 'serif'
  | 'jakarta'
  | 'lora'
  | 'playfair'
  | 'space'
  | 'merriweather'
  | 'mono';

export type BodyFontId =
  | 'dmsans'
  | 'inter'
  | 'ibmplex'
  | 'source'
  | 'nunito';

export type BackgroundPattern = 'solid' | 'dots' | 'grid' | 'wash' | 'custom';

export interface ThemePreferences {
  mode: 'light' | 'dark' | 'system';
  oledDark?: boolean;
  preset: ThemePreset;
  customAccentHex?: string;
  headingFont: HeadingFontId;
  bodyFont?: BodyFontId;
  compactMode: boolean;
  backgroundPattern: BackgroundPattern;
  backgroundImage?: string;
  backgroundPresetUrl?: string;
  backgroundScrimOpacity?: number; // 0.45 to 0.95
}

export interface Semester {
  id: string;
  name: string;
  termLabel: string;
  order: number;
  status: 'completed' | 'active' | 'upcoming';
}

export type TopicMastery = 'unstarted' | 'reviewing' | 'confident';

export interface SyllabusTopic {
  id: string;
  title: string;
  completed: boolean;
  mastery?: TopicMastery;
}

export interface SyllabusUnit {
  id: string;
  unitNumber: number;
  title: string;
  hours?: number;
  topics: SyllabusTopic[];
}

export interface SubjectResource {
  id: string;
  label: string;
  url: string;
  kind: 'Slides' | 'Textbook' | 'LMS' | 'Notes' | 'Video';
}

export type AssessmentCategory = 'Internal' | 'Mid-Sem' | 'External' | 'Major';

export interface AssessmentComponent {
  id: string;
  name: string;
  category: AssessmentCategory;
  obtainedMarks: number | null;
  maxMarks: number;
  weightage: number;
}

export type SubjectAccent =
  | 'cobalt'
  | 'indigo'
  | 'navy'
  | 'sky'
  | 'cyan'
  | 'teal'
  | 'mint'
  | 'emerald'
  | 'lime'
  | 'olive'
  | 'amber'
  | 'gold'
  | 'orange'
  | 'terracotta'
  | 'crimson'
  | 'rose'
  | 'burgundy'
  | 'pink'
  | 'fuchsia'
  | 'violet'
  | 'plum'
  | 'slate';

export interface Subject {
  id: string;
  semesterId: string;
  code: string;
  name: string;
  credits: number;
  instructor: string;
  instructorEmail?: string;
  room: string;
  accent: SubjectAccent;
  targetAttendance: number;
  syllabusUnits: SyllabusUnit[];
  textbooks: string[];
  resources: SubjectResource[];
  notes: string;
  assessments: AssessmentComponent[];
  manualGradePoint?: number | null;
}

export type ClassType = 'Lecture' | 'Lab' | 'Tutorial' | 'Seminar';

export interface ScheduleSlot {
  id: string;
  semesterId: string;
  subjectId: string;
  dayOfWeek: number; // 0 = Sunday, 1 = Monday ... 6 = Saturday
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  classType: ClassType;
  room: string;
}

export type DeadlineCategory =
  | 'Assignment'
  | 'Lab'
  | 'Project'
  | 'Quiz'
  | 'Mid-Sem'
  | 'Major'
  | 'Practical';

export type DeadlineStatus = 'Pending' | 'In Progress' | 'Completed';
export type PriorityLevel = 'Low' | 'Medium' | 'High';

export interface DeadlineItem {
  id: string;
  semesterId: string;
  subjectId: string;
  title: string;
  category: DeadlineCategory;
  dueDate: string; // YYYY-MM-DD
  dueTime: string; // HH:mm
  status: DeadlineStatus;
  priority: PriorityLevel;
  weightage?: number;
  location?: string;
  notes?: string;
}

export type AttendanceStatus = 'Present' | 'Absent' | 'Cancelled';

export interface AttendanceEntry {
  id: string;
  semesterId: string;
  subjectId: string;
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  classType: ClassType;
  note?: string;
}

export interface StudySession {
  id: string;
  semesterId: string;
  subjectId: string;
  date: string; // YYYY-MM-DD
  durationMinutes: number;
  durationSeconds?: number;
  method?: string;
  topic: string;
}

export type FlashcardConfidence = 'New' | 'Again' | 'Good' | 'Easy';

export interface Flashcard {
  id: string;
  semesterId: string;
  subjectId: string;
  front: string;
  back: string;
  confidence: FlashcardConfidence;
  lastReviewed?: string;
}

export interface QuickTask {
  id: string;
  semesterId: string;
  title: string;
  completed: boolean;
  category: 'Academic' | 'Admin' | 'Personal';
  dueDate?: string;
}

export interface CampusContact {
  id: string;
  name: string;
  role: string;
  email?: string;
  phone?: string;
  office?: string;
  hours?: string;
}

export interface SemesterExpense {
  id: string;
  semesterId: string;
  title: string;
  category: 'Books' | 'Lab & Fees' | 'Supplies' | 'Housing & Mess' | 'Other';
  amount: number;
  date: string;
}

export type LabStage =
  | 'Pending'
  | 'Performed'
  | 'Writeup Done'
  | 'Submitted'
  | 'Viva Cleared';

export interface LabRecord {
  id: string;
  semesterId: string;
  subjectId: string;
  experimentNumber: number;
  title: string;
  date: string;
  stage: LabStage;
  marks?: number | null;
  maxMarks?: number;
  note?: string;
}

export interface TimeBlock {
  id: string;
  semesterId: string;
  date: string;
  startTime: string;
  endTime: string;
  subjectId?: string;
  title: string;
  category: 'Study' | 'Assignment' | 'Lab Prep' | 'Revision' | 'Break';
  completed: boolean;
}

export interface FormulaCard {
  id: string;
  semesterId: string;
  subjectId: string;
  title: string;
  expression: string;
  variables?: string;
  notes?: string;
}

export interface AcademicStore {
  studentName: string;
  programName: string;
  universityName: string;
  targetDegreeCredits?: number;
  gradingScale: GradingScaleType;
  currencySymbol?: string;
  activeSemesterId: string;
  semesters: Semester[];
  subjects: Subject[];
  schedule: ScheduleSlot[];
  deadlines: DeadlineItem[];
  attendance: AttendanceEntry[];
  studySessions: StudySession[];
  flashcards?: Flashcard[];
  quickTasks?: QuickTask[];
  contacts?: CampusContact[];
  expenses?: SemesterExpense[];
  labRecords?: LabRecord[];
  timeBlocks?: TimeBlock[];
  formulas?: FormulaCard[];
}
