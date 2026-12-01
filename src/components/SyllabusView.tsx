import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  ExternalLink,
  FileText,
  FileUp,
  Loader2,
  Mail,
  Plus,
  ScanText,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  Semester,
  Subject,
  SubjectResource,
  SyllabusUnit,
} from '../types/academic';
import { computeSyllabusProgress } from '../utils/gpa';
import { ACCENT_OPTIONS, ACCENT_STYLES, createId } from '../utils/formatting';
import { PreparedFilePayload, prepareFileForAI } from '../utils/fileUpload';

export interface ImportedSyllabusPayload {
  subjectCode?: string;
  subjectName?: string;
  credits?: number;
  instructor?: string;
  textbooks?: string[];
  notes?: string;
  units: {
    unitNumber?: number;
    title: string;
    hours?: number;
    topics: string[];
  }[];
}

interface SyllabusViewProps {
  semesters: Semester[];
  activeSemesterId: string;
  allSubjects: Subject[];
  onSelectSemester: (semesterId: string) => void;
  onUpdateSubject: (subject: Subject) => void;
  onOpenAddSubject: () => void;
  onImportSyllabus: (
    payload: ImportedSyllabusPayload,
    targetSubjectId: string | 'new',
    mode: 'merge' | 'replace'
  ) => void;
  onOpenAiReader?: (opts: {
    file?: File;
    prepared?: PreparedFilePayload;
    subjectId?: string;
    hint?: string;
  }) => void;
}

export const SyllabusView: React.FC<SyllabusViewProps> = ({
  semesters,
  activeSemesterId,
  allSubjects,
  onSelectSemester,
  onUpdateSubject,
  onOpenAddSubject,
  onImportSyllabus,
  onOpenAiReader,
}) => {
  const semesterSubjects = useMemo(
    () => allSubjects.filter((s) => s.semesterId === activeSemesterId),
    [allSubjects, activeSemesterId]
  );

  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(
    semesterSubjects[0]?.id ?? ''
  );

  const effectiveSubjectId = semesterSubjects.some((s) => s.id === selectedSubjectId)
    ? selectedSubjectId
    : semesterSubjects[0]?.id ?? '';

  const selectedSubject = semesterSubjects.find((s) => s.id === effectiveSubjectId);

  // Add unit state
  const [newUnitTitle, setNewUnitTitle] = useState('');
  const [newUnitBulkTopics, setNewUnitBulkTopics] = useState('');
  const [showAddUnit, setShowAddUnit] = useState(false);

  // Add topic inline per unit
  const [topicDrafts, setTopicDrafts] = useState<Record<string, string>>({});

  // Add textbook / resource
  const [newTextbook, setNewTextbook] = useState('');
  const [newResLabel, setNewResLabel] = useState('');
  const [newResUrl, setNewResUrl] = useState('');
  const [newResKind, setNewResKind] = useState<SubjectResource['kind']>('Slides');

  // Syllabus File Import Modal state
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importFileName, setImportFileName] = useState<string | null>(null);
  const [lastPrepared, setLastPrepared] = useState<PreparedFilePayload | null>(null);
  const [isParsingFile, setIsParsingFile] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [parsedSyllabus, setParsedSyllabus] = useState<ImportedSyllabusPayload | null>(null);
  const [targetSubjectChoice, setTargetSubjectChoice] = useState<string>('new');
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const syllabusFileInputRef = useRef<HTMLInputElement>(null);
  const notesScanInputRef = useRef<HTMLInputElement>(null);

  const sortedSemesters = useMemo(
    () => [...semesters].sort((a, b) => a.order - b.order),
    [semesters]
  );

  const toggleTopic = (unitId: string, topicId: string) => {
    if (!selectedSubject) return;
    const nextUnits = selectedSubject.syllabusUnits.map((u) =>
      u.id === unitId
        ? {
            ...u,
            topics: u.topics.map((t) =>
              t.id === topicId ? { ...t, completed: !t.completed } : t
            ),
          }
        : u
    );
    onUpdateSubject({ ...selectedSubject, syllabusUnits: nextUnits });
  };

  const handleAddUnit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSubject || !newUnitTitle.trim()) return;
    const lines = newUnitBulkTopics
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    const nextUnit: SyllabusUnit = {
      id: createId('unit'),
      unitNumber: selectedSubject.syllabusUnits.length + 1,
      title: newUnitTitle.trim(),
      topics: lines.map((line) => ({
        id: createId('topic'),
        title: line,
        completed: false,
      })),
    };

    onUpdateSubject({
      ...selectedSubject,
      syllabusUnits: [...selectedSubject.syllabusUnits, nextUnit],
    });
    setNewUnitTitle('');
    setNewUnitBulkTopics('');
    setShowAddUnit(false);
  };

  const handleDeleteUnit = (unitId: string) => {
    if (!selectedSubject) return;
    const filtered = selectedSubject.syllabusUnits
      .filter((u) => u.id !== unitId)
      .map((u, idx) => ({ ...u, unitNumber: idx + 1 }));
    onUpdateSubject({ ...selectedSubject, syllabusUnits: filtered });
  };

  const handleAddTopicToUnit = (unitId: string) => {
    if (!selectedSubject) return;
    const text = (topicDrafts[unitId] ?? '').trim();
    if (!text) return;
    const nextUnits = selectedSubject.syllabusUnits.map((u) =>
      u.id === unitId
        ? {
            ...u,
            topics: [...u.topics, { id: createId('topic'), title: text, completed: false }],
          }
        : u
    );
    onUpdateSubject({ ...selectedSubject, syllabusUnits: nextUnits });
    setTopicDrafts((prev) => ({ ...prev, [unitId]: '' }));
  };

  const handleDeleteTopic = (unitId: string, topicId: string) => {
    if (!selectedSubject) return;
    const nextUnits = selectedSubject.syllabusUnits.map((u) =>
      u.id === unitId
        ? { ...u, topics: u.topics.filter((t) => t.id !== topicId) }
        : u
    );
    onUpdateSubject({ ...selectedSubject, syllabusUnits: nextUnits });
  };

  const handleAddTextbook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSubject || !newTextbook.trim()) return;
    onUpdateSubject({
      ...selectedSubject,
      textbooks: [...selectedSubject.textbooks, newTextbook.trim()],
    });
    setNewTextbook('');
  };

  const handleAddResource = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSubject || !newResLabel.trim() || !newResUrl.trim()) return;
    const url = newResUrl.startsWith('http') ? newResUrl.trim() : `https://${newResUrl.trim()}`;
    onUpdateSubject({
      ...selectedSubject,
      resources: [
        ...selectedSubject.resources,
        { id: createId('res'), label: newResLabel.trim(), url, kind: newResKind },
      ],
    });
    setNewResLabel('');
    setNewResUrl('');
  };

  const openImportModal = () => {
    setImportFileName(null);
    setImportError(null);
    setParsedSyllabus(null);
    setTargetSubjectChoice(effectiveSubjectId || 'new');
    setImportMode('merge');
    setIsImportModalOpen(true);
  };

  const handleSyllabusFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImportFileName(file.name);
    setImportError(null);
    setParsedSyllabus(null);
    setLastPrepared(null);
    setIsParsingFile(true);

    try {
      const prepared = await prepareFileForAI(file);
      setLastPrepared(prepared);
      const res = await fetch('/api/parse-syllabus', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(prepared.bodyPayload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not extract syllabus from this file.');
      }

      const syl = data?.syllabus as ImportedSyllabusPayload | undefined;
      if (!syl || !Array.isArray(syl.units) || syl.units.length === 0) {
        throw new Error('No syllabus units or topics were recognized in this file.');
      }

      setParsedSyllabus(syl);
      // Auto-select matching subject in current semester if found
      const codeMatch = syl.subjectCode?.trim().toLowerCase();
      const nameMatch = syl.subjectName?.trim().toLowerCase();
      const matched = semesterSubjects.find(
        (s) =>
          (codeMatch && s.code.toLowerCase() === codeMatch) ||
          (nameMatch && s.name.toLowerCase() === nameMatch)
      );
      if (matched) {
        setTargetSubjectChoice(matched.id);
      } else if (effectiveSubjectId) {
        setTargetSubjectChoice(effectiveSubjectId);
      } else {
        setTargetSubjectChoice('new');
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to import syllabus file.');
    } finally {
      setIsParsingFile(false);
      if (syllabusFileInputRef.current) syllabusFileInputRef.current.value = '';
    }
  };

  const handleConfirmSyllabusImport = () => {
    if (!parsedSyllabus) return;
    onImportSyllabus(parsedSyllabus, targetSubjectChoice, importMode);
    setIsImportModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Semester Switcher Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Syllabus &amp; Course Repository
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Store unit-wise syllabi across semesters, upload syllabus files, check off studied topics, and notes
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md overflow-x-auto">
            {sortedSemesters.map((sem) => (
              <button
                key={sem.id}
                type="button"
                onClick={() => onSelectSemester(sem.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  sem.id === activeSemesterId
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                {sem.name}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={openImportModal}
            className="px-3.5 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <FileUp className="w-3.5 h-3.5 text-accent" /> Import Syllabus File
          </button>

          <button
            type="button"
            onClick={onOpenAddSubject}
            className="px-3.5 py-2 text-xs font-medium bg-accent text-white rounded-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" /> Add Subject
          </button>
        </div>
      </div>

      {semesterSubjects.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-12 text-center">
          <BookOpen className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            No courses stored for this semester
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Add subjects manually or upload a PDF/image/text syllabus to auto-populate units and textbooks.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={openImportModal}
              className="px-4 py-2 text-xs font-medium bg-accent text-white rounded-md inline-flex items-center gap-1.5"
            >
              <FileUp className="w-3.5 h-3.5" /> Import Syllabus File
            </button>
            <button
              type="button"
              onClick={onOpenAddSubject}
              className="px-4 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-md"
            >
              Add First Course
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Course List (4 cols) */}
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800/80 h-fit">
            {semesterSubjects.map((subj) => {
              const prog = computeSyllabusProgress(subj);
              const accent = ACCENT_STYLES[subj.accent] ?? ACCENT_STYLES.cobalt;
              const isSelected = subj.id === effectiveSubjectId;
              return (
                <button
                  key={subj.id}
                  type="button"
                  onClick={() => setSelectedSubjectId(subj.id)}
                  className={`w-full text-left p-4 transition-colors ${
                    isSelected
                      ? 'bg-slate-50 dark:bg-slate-800/50'
                      : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/20'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`w-2 h-2 rounded-xs shrink-0 ${accent.dot}`} />
                      <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        {subj.code}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                      {prog.total > 0 ? `${prog.percent}%` : `${subj.syllabusUnits.length} units`}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1 truncate">
                    {subj.name}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {subj.instructor} · {subj.credits} credits
                  </div>
                  {prog.total > 0 ? (
                    <div className="mt-2.5 h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-sm overflow-hidden">
                      <div
                        className={`h-full ${accent.bar}`}
                        style={{ width: `${prog.percent}%` }}
                      />
                    </div>
                  ) : null}
                </button>
              );
            })}
          </div>

          {/* Syllabus Detail Pane (8 cols) */}
          {selectedSubject ? (
            <div className="lg:col-span-8 space-y-6">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      {selectedSubject.code} · {selectedSubject.credits} Credits · Room{' '}
                      {selectedSubject.room}
                    </div>
                    <h3 className="text-xl font-semibold text-slate-900 dark:text-slate-100 mt-1">
                      {selectedSubject.name}
                    </h3>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                      <span>{selectedSubject.instructor}</span>
                      {selectedSubject.instructorEmail ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-mono">
                            <Mail className="w-3 h-3" /> {selectedSubject.instructorEmail}
                          </span>
                        </>
                      ) : null}
                    </div>

                    {/* Inline 14-color tag editor */}
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-slate-400 mr-1">Color Tag:</span>
                      {ACCENT_OPTIONS.map((opt) => {
                        const active = selectedSubject.accent === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            title={opt.label}
                            aria-label={`Change course color tag to ${opt.label}`}
                            onClick={() =>
                              onUpdateSubject({ ...selectedSubject, accent: opt.id })
                            }
                            className={`w-4 h-4 rounded-xs transition-transform ${
                              active
                                ? 'ring-2 ring-offset-1 ring-slate-900 dark:ring-white scale-110'
                                : 'opacity-75 hover:opacity-100 hover:scale-110'
                            }`}
                            style={{ backgroundColor: opt.hex }}
                          />
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowAddUnit((v) => !v)}
                    className="px-3.5 py-2 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Syllabus Unit
                  </button>
                </div>

                {/* Add Unit Form */}
                {showAddUnit ? (
                  <form
                    onSubmit={handleAddUnit}
                    className="my-5 p-4 border border-slate-200 dark:border-slate-700 rounded-md bg-slate-50/70 dark:bg-slate-800/40 space-y-3"
                  >
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Unit / Module Title
                      </label>
                      <input
                        type="text"
                        value={newUnitTitle}
                        onChange={(e) => setNewUnitTitle(e.target.value)}
                        placeholder="e.g., Unit 4: Distributed Consensus & Replication"
                        className="w-full text-sm px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Topics (one topic per line — paste directly from university syllabus)
                      </label>
                      <textarea
                        rows={4}
                        value={newUnitBulkTopics}
                        onChange={(e) => setNewUnitBulkTopics(e.target.value)}
                        placeholder={`Paxos & Raft consensus\nTwo-Phase Commit\nVector Clocks & Eventual Consistency`}
                        className="w-full text-xs px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowAddUnit(false)}
                        className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-1.5 text-xs font-medium bg-accent text-white rounded"
                      >
                        Save Unit
                      </button>
                    </div>
                  </form>
                ) : null}

                {/* Units & Topics Checklist */}
                <div className="mt-5 space-y-5">
                  {selectedSubject.syllabusUnits.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-md">
                      No syllabus units added yet for {selectedSubject.code}. Click &ldquo;Add
                      Syllabus Unit&rdquo; or &ldquo;Import Syllabus File&rdquo; above.
                    </div>
                  ) : (
                    selectedSubject.syllabusUnits.map((unit) => {
                      const doneCount = unit.topics.filter((t) => t.completed).length;
                      return (
                        <div
                          key={unit.id}
                          className="border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden"
                        >
                          <div className="px-4 py-3 bg-slate-50/70 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                            <div>
                              <span className="font-mono text-xs text-slate-500 dark:text-slate-400 mr-2">
                                Unit {String(unit.unitNumber).padStart(2, '0')}
                              </span>
                              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                {unit.title}
                              </span>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                {doneCount}/{unit.topics.length} studied
                              </span>
                              <button
                                type="button"
                                onClick={() => handleDeleteUnit(unit.id)}
                                className="text-slate-400 hover:text-rose-600 p-1"
                                aria-label={`Delete ${unit.title}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                            {unit.topics.map((topic) => (
                              <div
                                key={topic.id}
                                className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/50 dark:hover:bg-slate-800/20"
                              >
                                <label className="flex items-center gap-3 cursor-pointer flex-1 min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => toggleTopic(unit.id, topic.id)}
                                    className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                                      topic.completed
                                        ? 'bg-emerald-600 border-emerald-600 text-white'
                                        : 'border-slate-300 dark:border-slate-600'
                                    }`}
                                    aria-label={`Toggle ${topic.title}`}
                                  >
                                    {topic.completed ? <Check className="w-3 h-3" /> : null}
                                  </button>
                                  <span
                                    className={`text-sm ${
                                      topic.completed
                                        ? 'line-through text-slate-400'
                                        : 'text-slate-800 dark:text-slate-200'
                                    }`}
                                  >
                                    {topic.title}
                                  </span>
                                </label>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteTopic(unit.id, topic.id)}
                                  className="text-slate-400 hover:text-rose-600 p-1 shrink-0"
                                  aria-label="Delete topic"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            ))}

                            <div className="px-4 py-2 flex items-center gap-2 bg-white dark:bg-slate-900">
                              <input
                                type="text"
                                value={topicDrafts[unit.id] ?? ''}
                                onChange={(e) =>
                                  setTopicDrafts((prev) => ({ ...prev, [unit.id]: e.target.value }))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleAddTopicToUnit(unit.id);
                                  }
                                }}
                                placeholder="Add a topic and press Enter..."
                                className="flex-1 text-xs py-1 bg-transparent text-slate-800 dark:text-slate-200 focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => handleAddTopicToUnit(unit.id)}
                                className="text-xs font-medium text-accent hover:underline"
                              >
                                Add
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Textbooks, Resource Links & Course Notes */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Textbooks &amp; Reference Materials
                  </h4>

                  <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
                    {selectedSubject.textbooks.length === 0 ? (
                      <li className="text-slate-400">No textbooks added yet.</li>
                    ) : (
                      selectedSubject.textbooks.map((book, idx) => (
                        <li
                          key={`${book}-${idx}`}
                          className="flex items-center justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800/80"
                        >
                          <span>{book}</span>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateSubject({
                                ...selectedSubject,
                                textbooks: selectedSubject.textbooks.filter((_, i) => i !== idx),
                              })
                            }
                            className="text-slate-400 hover:text-rose-600"
                            aria-label="Remove textbook"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </li>
                      ))
                    )}
                  </ul>

                  <form onSubmit={handleAddTextbook} className="flex gap-2">
                    <input
                      type="text"
                      value={newTextbook}
                      onChange={(e) => setNewTextbook(e.target.value)}
                      placeholder="Add textbook or author..."
                      className="flex-1 text-xs px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded"
                    >
                      Add
                    </button>
                  </form>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                    <h5 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Portal &amp; Slides Links
                    </h5>
                    {selectedSubject.resources.map((res) => (
                      <div
                        key={res.id}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <a
                          href={res.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-accent hover:underline inline-flex items-center gap-1 truncate"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          {res.label} ({res.kind})
                        </a>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSubject({
                              ...selectedSubject,
                              resources: selectedSubject.resources.filter((r) => r.id !== res.id),
                            })
                          }
                          className="text-slate-400 hover:text-rose-600"
                          aria-label="Delete link"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                    <form onSubmit={handleAddResource} className="grid grid-cols-1 gap-2 pt-1">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={newResLabel}
                          onChange={(e) => setNewResLabel(e.target.value)}
                          placeholder="Label (e.g., Drive Slides)"
                          className="flex-1 text-xs px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                        />
                        <select
                          value={newResKind}
                          onChange={(e) =>
                            setNewResKind(e.target.value as SubjectResource['kind'])
                          }
                          className="text-xs px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                        >
                          <option value="Slides">Slides</option>
                          <option value="LMS">LMS</option>
                          <option value="Notes">Notes</option>
                          <option value="Textbook">Textbook</option>
                          <option value="Video">Video</option>
                        </select>
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={newResUrl}
                          onChange={(e) => setNewResUrl(e.target.value)}
                          placeholder="https://..."
                          className="flex-1 text-xs px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                        />
                        <button
                          type="submit"
                          className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded"
                        >
                          Save Link
                        </button>
                      </div>
                    </form>
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-col">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-slate-400" />
                      Course Notes &amp; Exam Tips
                    </h4>
                    <div className="flex items-center gap-2.5">
                      {onOpenAiReader ? (
                        <>
                          <input
                            ref={notesScanInputRef}
                            type="file"
                            accept="image/*,.pdf,.txt,.md,.csv"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (file && selectedSubject) {
                                onOpenAiReader({
                                  file,
                                  subjectId: selectedSubject.id,
                                  hint: `Scan handwritten notes, whiteboard photo, or PDF into ${selectedSubject.code} notes`,
                                });
                              }
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => notesScanInputRef.current?.click()}
                            className="text-xs font-medium text-accent hover:underline inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            <ScanText className="w-3.5 h-3.5" /> Scan Notes Photo / File
                          </button>
                        </>
                      ) : null}
                      <span className="text-[11px] text-slate-400">Auto-saved</span>
                    </div>
                  </div>
                  <textarea
                    value={selectedSubject.notes}
                    onChange={(e) =>
                      onUpdateSubject({ ...selectedSubject, notes: e.target.value })
                    }
                    rows={10}
                    placeholder="Record professor hints, grading policy notes, office hours, or scan handwritten notes..."
                    className="flex-1 w-full text-xs leading-relaxed p-3 rounded border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-accent"
                  />
                </div>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* Import Syllabus File Modal */}
      {isImportModalOpen ? (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-syllabus-title"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-lg w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden pb-safe mobile-sheet-enter">
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mt-2.5 sm:hidden shrink-0" />
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h3 id="import-syllabus-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Import Syllabus from File
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Upload a PDF, image, TXT, Markdown, or CSV syllabus document to extract units, topics, and textbooks.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {lastPrepared && onOpenAiReader ? (
                  <button
                    type="button"
                    onClick={() => {
                      setIsImportModalOpen(false);
                      onOpenAiReader({
                        prepared: lastPrepared,
                        subjectId: targetSubjectChoice !== 'new' ? targetSubjectChoice : undefined,
                      });
                    }}
                    className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-accent hover:bg-accent-soft inline-flex items-center gap-1"
                  >
                    <ScanText className="w-3.5 h-3.5" /> Read &amp; Ask AI
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setIsImportModalOpen(false)}
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  aria-label="Close modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              <div className="flex flex-wrap items-center gap-3">
                <input
                  ref={syllabusFileInputRef}
                  type="file"
                  accept=".pdf,image/*,.txt,.md,.csv"
                  onChange={handleSyllabusFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={isParsingFile}
                  onClick={() => syllabusFileInputRef.current?.click()}
                  className="px-4 py-2.5 text-xs font-medium bg-accent text-white rounded-md inline-flex items-center gap-2 disabled:opacity-50"
                >
                  {isParsingFile ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Parsing Syllabus...
                    </>
                  ) : (
                    <>
                      <Upload className="w-3.5 h-3.5" /> Choose Syllabus File
                    </>
                  )}
                </button>
                {importFileName ? (
                  <span className="text-xs font-mono text-slate-600 dark:text-slate-300 truncate max-w-xs">
                    {importFileName}
                  </span>
                ) : (
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    PDF, PNG/JPG, TXT, MD, or CSV supported
                  </span>
                )}
              </div>

              {importError ? (
                <div className="p-3 rounded-md border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{importError}</span>
                </div>
              ) : null}

              {parsedSyllabus ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                          {parsedSyllabus.subjectCode || 'COURSE'} · {parsedSyllabus.credits || 4} Credits
                        </div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {parsedSyllabus.subjectName || 'Extracted Syllabus'}
                        </div>
                      </div>
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        {parsedSyllabus.units.length} units ·{' '}
                        {parsedSyllabus.units.reduce((sum, u) => sum + (u.topics?.length ?? 0), 0)} topics
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-700">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Destination Course
                        </label>
                        <select
                          value={targetSubjectChoice}
                          onChange={(e) => setTargetSubjectChoice(e.target.value)}
                          className="w-full text-xs px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                        >
                          <option value="new">+ Create New Course in This Semester</option>
                          {semesterSubjects.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.code} — {s.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      {targetSubjectChoice !== 'new' ? (
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                            Import Mode
                          </label>
                          <select
                            value={importMode}
                            onChange={(e) => setImportMode(e.target.value as 'merge' | 'replace')}
                            className="w-full text-xs px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                          >
                            <option value="merge">Append Units &amp; Textbooks</option>
                            <option value="replace">Replace Existing Units</option>
                          </select>
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <div className="border border-slate-200 dark:border-slate-800 rounded-md divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto">
                    {parsedSyllabus.units.map((u, idx) => (
                      <div key={idx} className="p-3 text-xs">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          Unit {u.unitNumber ?? idx + 1}: {u.title}
                        </div>
                        <ul className="mt-1 space-y-0.5 text-slate-600 dark:text-slate-300 list-disc list-inside">
                          {(u.topics ?? []).map((t, tIdx) => (
                            <li key={tIdx}>{t}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsImportModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!parsedSyllabus}
                onClick={handleConfirmSyllabusImport}
                className="px-4 py-2 text-xs font-medium bg-accent text-white rounded-md disabled:opacity-40"
              >
                Apply Syllabus
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
