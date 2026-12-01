import React, { useRef, useState } from 'react';
import { Download, Plus, RotateCcw, Trash2, Upload, X } from 'lucide-react';
import {
  AcademicStore,
  Semester,
  Subject,
  SubjectAccent,
} from '../types/academic';
import { ACCENT_OPTIONS } from '../utils/formatting';

interface ManageSemestersModalProps {
  isOpen: boolean;
  onClose: () => void;
  semesters: Semester[];
  activeSemesterId: string;
  onSelectSemester: (id: string) => void;
  onAddSemester: (sem: Omit<Semester, 'id'>) => void;
  onUpdateSemesterStatus: (id: string, status: Semester['status']) => void;
  onDeleteSemester: (id: string) => void;
}

export const ManageSemestersModal: React.FC<ManageSemestersModalProps> = ({
  isOpen,
  onClose,
  semesters,
  activeSemesterId,
  onSelectSemester,
  onAddSemester,
  onUpdateSemesterStatus,
  onDeleteSemester,
}) => {
  const [name, setName] = useState('');
  const [termLabel, setTermLabel] = useState('');
  const [status, setStatus] = useState<Semester['status']>('active');

  if (!isOpen) return null;

  const sorted = [...semesters].sort((a, b) => a.order - b.order);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !termLabel.trim()) return;
    const maxOrder = semesters.reduce((m, s) => Math.max(m, s.order), 0);
    onAddSemester({
      name: name.trim(),
      termLabel: termLabel.trim(),
      order: maxOrder + 1,
      status,
    });
    setName('');
    setTermLabel('');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sem-modal-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-lg w-full max-w-lg p-5 sm:p-6 max-h-[90dvh] overflow-y-auto pb-safe mobile-sheet-enter">
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-3 sm:hidden" />
        <div className="flex items-center justify-between">
          <h3 id="sem-modal-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Manage Semesters
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 -mr-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-md">
          {sorted.map((sem) => (
            <div
              key={sem.id}
              className="p-3 flex items-center justify-between gap-3 text-xs"
            >
              <button
                type="button"
                onClick={() => {
                  onSelectSemester(sem.id);
                  onClose();
                }}
                className="text-left flex-1 min-w-0"
              >
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  {sem.name}{' '}
                  {sem.id === activeSemesterId ? (
                    <span className="text-accent font-normal">(Viewing)</span>
                  ) : null}
                </div>
                <div className="text-slate-500 dark:text-slate-400">{sem.termLabel}</div>
              </button>

              <select
                value={sem.status}
                onChange={(e) =>
                  onUpdateSemesterStatus(sem.id, e.target.value as Semester['status'])
                }
                aria-label={`Status for ${sem.name}`}
                className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
              >
                <option value="completed">Completed</option>
                <option value="active">Active</option>
                <option value="upcoming">Upcoming</option>
              </select>

              {semesters.length > 1 ? (
                <button
                  type="button"
                  onClick={() => onDeleteSemester(sem.id)}
                  className="p-1 text-slate-400 hover:text-rose-600"
                  aria-label={`Delete ${sem.name}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              ) : null}
            </div>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Add New Semester
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Semester 6"
              className="text-xs px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              required
            />
            <input
              type="text"
              value={termLabel}
              onChange={(e) => setTermLabel(e.target.value)}
              placeholder="e.g., Spring 2027"
              className="text-xs px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              required
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as Semester['status'])}
              className="text-xs px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              <option value="upcoming">Upcoming</option>
              <option value="active">Active</option>
              <option value="completed">Completed</option>
            </select>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium bg-accent text-white rounded inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Create Semester
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface AddSubjectModalProps {
  isOpen: boolean;
  semesterName: string;
  onClose: () => void;
  onAddSubject: (
    subject: Omit<
      Subject,
      'id' | 'semesterId' | 'syllabusUnits' | 'textbooks' | 'resources' | 'notes' | 'assessments'
    >
  ) => void;
}

export const AddSubjectModal: React.FC<AddSubjectModalProps> = ({
  isOpen,
  semesterName,
  onClose,
  onAddSubject,
}) => {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [credits, setCredits] = useState(4);
  const [instructor, setInstructor] = useState('');
  const [instructorEmail, setInstructorEmail] = useState('');
  const [room, setRoom] = useState('');
  const [targetAttendance, setTargetAttendance] = useState(75);
  const [accent, setAccent] = useState<SubjectAccent>('cobalt');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) return;
    onAddSubject({
      code: code.trim().toUpperCase(),
      name: name.trim(),
      credits,
      instructor: instructor.trim() || 'Faculty TBA',
      instructorEmail: instructorEmail.trim() || undefined,
      room: room.trim() || 'TBA',
      accent,
      targetAttendance,
    });
    setCode('');
    setName('');
    setInstructor('');
    setInstructorEmail('');
    setRoom('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-subj-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-lg w-full max-w-md p-5 sm:p-6 max-h-[90dvh] overflow-y-auto pb-safe mobile-sheet-enter">
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-3 sm:hidden" />
        <div className="flex items-center justify-between">
          <h3 id="add-subj-title" className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate pr-2">
            Add Course · {semesterName}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 -mr-1 text-slate-400 hover:text-slate-700 shrink-0"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Course Code
              </label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="CS401"
                className="w-full text-sm font-mono px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                required
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Subject Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Distributed Systems"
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
                value={credits}
                onChange={(e) => setCredits(Number(e.target.value) || 3)}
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
                value={targetAttendance}
                onChange={(e) => setTargetAttendance(Number(e.target.value) || 75)}
                className="w-full text-sm font-mono px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Default Room
              </label>
              <input
                type="text"
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                placeholder="LH-202"
                className="w-full text-sm px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Professor / Instructor
            </label>
            <input
              type="text"
              value={instructor}
              onChange={(e) => setInstructor(e.target.value)}
              placeholder="Dr. A. Sharma"
              className="w-full text-sm px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Color Tag ({ACCENT_OPTIONS.find((a) => a.id === accent)?.label})
              </label>
            </div>
            <div className="grid grid-cols-6 sm:grid-cols-11 gap-2 sm:gap-1.5">
              {ACCENT_OPTIONS.map((opt) => {
                const selected = accent === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAccent(opt.id)}
                    title={opt.label}
                    aria-label={`Color tag ${opt.label}`}
                    className={`h-8 sm:h-6 rounded border flex items-center justify-center transition-transform ${
                      selected
                        ? 'ring-2 ring-offset-1 ring-slate-900 dark:ring-white scale-105 border-transparent'
                        : 'border-black/10 dark:border-white/10 hover:scale-105'
                    }`}
                    style={{ backgroundColor: opt.hex }}
                  />
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium bg-accent text-white rounded-md"
            >
              Add Subject
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface BackupSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  store: AcademicStore;
  onUpdateProfile: (studentName: string, programName: string, universityName: string) => void;
  onImportStore: (imported: AcademicStore) => void;
  onResetSampleData: () => void;
}

export const BackupSettingsModal: React.FC<BackupSettingsModalProps> = ({
  isOpen,
  onClose,
  store,
  onUpdateProfile,
  onImportStore,
  onResetSampleData,
}) => {
  const [studentName, setStudentName] = useState(store.studentName);
  const [programName, setProgramName] = useState(store.programName);
  const [universityName, setUniversityName] = useState(store.universityName);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile(
      studentName.trim() || 'Student',
      programName.trim() || 'Undergraduate Program',
      universityName.trim() || 'University'
    );
    onClose();
  };

  const handleExportJSON = () => {
    const blob = new Blob([JSON.stringify(store, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `termdesk-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || !Array.isArray(parsed.semesters) || !Array.isArray(parsed.subjects)) {
          setImportError('Invalid TermDesk backup file format.');
          return;
        }
        onImportStore(parsed as AcademicStore);
        setImportError(null);
        onClose();
      } catch {
        setImportError('Could not parse JSON file.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-lg w-full max-w-md p-5 sm:p-6 max-h-[90dvh] overflow-y-auto pb-safe mobile-sheet-enter">
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-3 sm:hidden" />
        <div className="flex items-center justify-between">
          <h3 id="settings-modal-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Student Profile &amp; Data Backup
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 -mr-1 text-slate-400 hover:text-slate-700"
            aria-label="Close settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSaveProfile} className="mt-4 space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Student Name
            </label>
            <input
              type="text"
              value={studentName}
              onChange={(e) => setStudentName(e.target.value)}
              className="w-full text-sm px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Degree / Major
            </label>
            <input
              type="text"
              value={programName}
              onChange={(e) => setProgramName(e.target.value)}
              className="w-full text-sm px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              University
            </label>
            <input
              type="text"
              value={universityName}
              onChange={(e) => setUniversityName(e.target.value)}
              className="w-full text-sm px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="flex justify-end pt-1">
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium bg-accent text-white rounded-md"
            >
              Save Profile
            </button>
          </div>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Export, Restore &amp; Reset
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleExportJSON}
              className="py-2 px-3 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> Export JSON
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="py-2 px-3 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" /> Import JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleImportFile}
              className="hidden"
            />
          </div>

          {importError ? (
            <p className="text-xs text-rose-600 dark:text-rose-400">{importError}</p>
          ) : null}

          <button
            type="button"
            onClick={() => {
              onResetSampleData();
              onClose();
            }}
            className="w-full py-2 px-3 text-xs font-medium text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/60 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/30 inline-flex items-center justify-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset to Sample Academic Data
          </button>
        </div>
      </div>
    </div>
  );
};
