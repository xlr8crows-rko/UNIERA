import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpenCheck,
  CalendarClock,
  Check,
  Copy,
  FileImage,
  FileText,
  Layers,
  Loader2,
  NotebookPen,
  RefreshCw,
  ScanText,
  Send,
  Sigma,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { DeadlineCategory, Subject } from '../types/academic';
import { PreparedFilePayload, prepareFileForAI } from '../utils/fileUpload';
import { ImportedFormulaItem } from './FormulaVaultView';
import { ImportedFlashcardItem } from './FlashcardsView';

export interface AiDeadlineSaveItem {
  title: string;
  category: DeadlineCategory;
  dueDate: string;
  dueTime: string;
  location?: string;
  subjectCode?: string;
  targetSubjectId: string | 'new';
}

interface AiExtractedDeadline {
  title: string;
  category: DeadlineCategory;
  dueDate: string;
  dueTime?: string;
  location?: string;
  subjectCode?: string;
}

interface AiExtractedFormula {
  title: string;
  expression: string;
  variables?: string;
  notes?: string;
}

interface AiExtractedFlashcard {
  front: string;
  back: string;
}

interface AiReadAnalysis {
  title: string;
  documentType: string;
  summary: string;
  keyPoints: string[];
  extractedDeadlines?: AiExtractedDeadline[];
  extractedFormulas?: AiExtractedFormula[];
  extractedFlashcards?: AiExtractedFlashcard[];
}

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
}

interface InbuiltAiScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  semesterName: string;
  subjects: Subject[];
  defaultSubjectId?: string;
  initialFile?: File | null;
  initialPrepared?: PreparedFilePayload | null;
  contextHint?: string;
  onSaveDeadlines: (items: AiDeadlineSaveItem[]) => void;
  onSaveFormulas: (items: (ImportedFormulaItem & { targetSubjectId: string | 'new' })[]) => void;
  onSaveFlashcards: (items: (ImportedFlashcardItem & { targetSubjectId: string | 'new' })[]) => void;
  onAppendNotes?: (subjectId: string, notesMarkdown: string) => void;
}

const VALID_CATEGORIES: DeadlineCategory[] = [
  'Assignment',
  'Lab',
  'Project',
  'Quiz',
  'Mid-Sem',
  'Major',
  'Practical',
];

function normalizeCategory(raw: string | undefined): DeadlineCategory {
  if (!raw) return 'Assignment';
  const match = VALID_CATEGORIES.find((c) => c.toLowerCase() === raw.trim().toLowerCase());
  if (match) return match;
  if (raw.toLowerCase().includes('exam') || raw.toLowerCase().includes('final')) return 'Major';
  if (raw.toLowerCase().includes('mid')) return 'Mid-Sem';
  if (raw.toLowerCase().includes('lab')) return 'Lab';
  return 'Assignment';
}

const QUICK_PROMPTS = [
  'Explain this clearly step by step',
  'Solve any problems shown',
  'List key exam questions & definitions',
  'Summarize for quick revision',
];

export const InbuiltAiScannerModal: React.FC<InbuiltAiScannerModalProps> = ({
  isOpen,
  onClose,
  semesterName,
  subjects,
  defaultSubjectId,
  initialFile,
  initialPrepared,
  contextHint,
  onSaveDeadlines,
  onSaveFormulas,
  onSaveFlashcards,
  onAppendNotes,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [prepared, setPrepared] = useState<PreparedFilePayload | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<AiReadAnalysis | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const [assetTab, setAssetTab] = useState<'deadlines' | 'formulas' | 'flashcards'>('formulas');
  const [targetSubjectId, setTargetSubjectId] = useState<string>(
    defaultSubjectId || subjects[0]?.id || 'new'
  );
  const [selectedDeadlines, setSelectedDeadlines] = useState<Record<number, boolean>>({});
  const [selectedFormulas, setSelectedFormulas] = useState<Record<number, boolean>>({});
  const [selectedFlashcards, setSelectedFlashcards] = useState<Record<number, boolean>>({});
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [asking, setAsking] = useState(false);
  const [qaError, setQaError] = useState<string | null>(null);

  const effectiveTargetSubjectId = useMemo(() => {
    if (targetSubjectId === 'new') return 'new';
    if (subjects.some((s) => s.id === targetSubjectId)) return targetSubjectId;
    if (defaultSubjectId && subjects.some((s) => s.id === defaultSubjectId)) return defaultSubjectId;
    return subjects[0]?.id ?? 'new';
  }, [subjects, targetSubjectId, defaultSubjectId]);

  const runAnalysis = async (payload: PreparedFilePayload) => {
    setAnalyzing(true);
    setAnalyzeError(null);
    setSavedNotice(null);

    try {
      const res = await fetch('/api/ai-read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload.bodyPayload,
          mode: 'analyze',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not read this file or image.');
      }

      const result = (data.analysis ?? {}) as AiReadAnalysis;
      const dlList = Array.isArray(result.extractedDeadlines) ? result.extractedDeadlines : [];
      const fmList = Array.isArray(result.extractedFormulas) ? result.extractedFormulas : [];
      const fcList = Array.isArray(result.extractedFlashcards) ? result.extractedFlashcards : [];

      setAnalysis({
        title: result.title || payload.bodyPayload.fileName,
        documentType: result.documentType || 'Study Material',
        summary: result.summary || 'Analysis completed.',
        keyPoints: Array.isArray(result.keyPoints) ? result.keyPoints : [],
        extractedDeadlines: dlList,
        extractedFormulas: fmList,
        extractedFlashcards: fcList,
      });

      const dlSel: Record<number, boolean> = {};
      dlList.forEach((_, idx) => {
        dlSel[idx] = true;
      });
      setSelectedDeadlines(dlSel);

      const fmSel: Record<number, boolean> = {};
      fmList.forEach((_, idx) => {
        fmSel[idx] = true;
      });
      setSelectedFormulas(fmSel);

      const fcSel: Record<number, boolean> = {};
      fcList.forEach((_, idx) => {
        fcSel[idx] = true;
      });
      setSelectedFlashcards(fcSel);

      if (dlList.length > 0) setAssetTab('deadlines');
      else if (fmList.length > 0) setAssetTab('formulas');
      else if (fcList.length > 0) setAssetTab('flashcards');
    } catch (err) {
      setAnalyzeError(err instanceof Error ? err.message : 'Failed to read document.');
    } finally {
      setAnalyzing(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    if (defaultSubjectId) {
      setTargetSubjectId(defaultSubjectId);
    }
    if (initialPrepared) {
      setPrepared(initialPrepared);
      setAnalysis(null);
      setMessages([]);
      setSavedNotice(null);
      void runAnalysis(initialPrepared);
      return;
    }
    if (initialFile) {
      void (async () => {
        setAnalyzeError(null);
        setQaError(null);
        setSavedNotice(null);
        try {
          const payload = await prepareFileForAI(initialFile);
          setPrepared(payload);
          setAnalysis(null);
          setMessages([]);
          await runAnalysis(payload);
        } catch (err) {
          setAnalyzeError(err instanceof Error ? err.message : 'Could not read selected file.');
        }
      })();
    }
  }, [isOpen, initialFile, initialPrepared, defaultSubjectId]);

  if (!isOpen) return null;

  const handleFilePicked = async (file: File) => {
    setAnalyzeError(null);
    setQaError(null);
    setSavedNotice(null);
    try {
      const payload = await prepareFileForAI(file);
      setPrepared(payload);
      setAnalysis(null);
      setMessages([]);
      await runAnalysis(payload);
    } catch (err) {
      setAnalyzeError(err instanceof Error ? err.message : 'Could not read selected file.');
    }
  };

  const handleCopySummary = async () => {
    if (!analysis) return;
    const text = [
      `${analysis.title} (${analysis.documentType})`,
      '',
      analysis.summary,
      '',
      ...analysis.keyPoints.map((pt, i) => `${i + 1}. ${pt}`),
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleSaveToNotes = () => {
    if (!analysis || !onAppendNotes || effectiveTargetSubjectId === 'new') return;
    const formatted = [
      `[${analysis.title} · ${analysis.documentType}]`,
      analysis.summary,
      ...(analysis.keyPoints.length > 0
        ? ['', ...analysis.keyPoints.map((pt, i) => `${i + 1}. ${pt}`)]
        : []),
    ].join('\n');
    onAppendNotes(effectiveTargetSubjectId, formatted);
    const subjCode = subjects.find((s) => s.id === effectiveTargetSubjectId)?.code ?? 'Course';
    setSavedNotice(`Added summary & key points to ${subjCode} Course Notes.`);
  };

  const handleAskQuestion = async (promptText?: string) => {
    const q = (promptText ?? question).trim();
    if (!q || asking) return;

    const userMsg: ChatMessage = { id: `msg_${Date.now()}_u`, role: 'user', text: q };
    setMessages((prev) => [...prev, userMsg]);
    if (!promptText) setQuestion('');
    setAsking(true);
    setQaError(null);

    try {
      const res = await fetch('/api/ai-read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(prepared?.bodyPayload ?? {}),
          mode: 'qa',
          question: q,
          history: messages.map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not get an answer from the AI reader.');
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `msg_${Date.now()}_a`,
          role: 'model',
          text: String(data.answer ?? '').trim() || 'No response generated.',
        },
      ]);
    } catch (err) {
      setQaError(err instanceof Error ? err.message : 'Failed to ask AI reader.');
    } finally {
      setAsking(false);
    }
  };

  const handleSaveSelectedDeadlines = () => {
    const list = analysis?.extractedDeadlines ?? [];
    const chosen = list.filter((_, idx) => selectedDeadlines[idx]);
    if (chosen.length === 0) return;

    onSaveDeadlines(
      chosen.map((item) => ({
        title: item.title,
        category: normalizeCategory(item.category),
        dueDate: item.dueDate || new Date().toISOString().slice(0, 10),
        dueTime: item.dueTime || '23:59',
        location: item.location,
        subjectCode: item.subjectCode,
        targetSubjectId: effectiveTargetSubjectId,
      }))
    );
    setSavedNotice(`Saved ${chosen.length} deadline${chosen.length === 1 ? '' : 's'} to Deadlines & Exams.`);
  };

  const handleSaveSelectedFormulas = () => {
    const list = analysis?.extractedFormulas ?? [];
    const chosen = list.filter((_, idx) => selectedFormulas[idx]);
    if (chosen.length === 0) return;

    onSaveFormulas(
      chosen.map((item) => ({
        title: item.title,
        expression: item.expression,
        variables: item.variables ?? '',
        notes: item.notes,
        subjectCode: analysis?.title.slice(0, 10),
        subjectName: analysis?.title,
        targetSubjectId: effectiveTargetSubjectId,
      }))
    );
    setSavedNotice(`Saved ${chosen.length} formula${chosen.length === 1 ? '' : 's'} to Formula Vault.`);
  };

  const handleSaveSelectedFlashcards = () => {
    const list = analysis?.extractedFlashcards ?? [];
    const chosen = list.filter((_, idx) => selectedFlashcards[idx]);
    if (chosen.length === 0) return;

    onSaveFlashcards(
      chosen.map((item) => ({
        front: item.front,
        back: item.back,
        subjectCode: analysis?.title.slice(0, 10),
        subjectName: analysis?.title,
        targetSubjectId: effectiveTargetSubjectId,
      }))
    );
    setSavedNotice(`Saved ${chosen.length} flashcard${chosen.length === 1 ? '' : 's'} to Flashcards.`);
  };

  const deadlinesCount = analysis?.extractedDeadlines?.length ?? 0;
  const formulasCount = analysis?.extractedFormulas?.length ?? 0;
  const flashcardsCount = analysis?.extractedFlashcards?.length ?? 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="inbuilt-ai-reader-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-lg w-full max-w-6xl max-h-[92dvh] flex flex-col overflow-hidden pb-safe mobile-sheet-enter">
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mt-2.5 sm:hidden shrink-0" />
        {/* Modal Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <ScanText className="w-5 h-5 text-accent shrink-0" />
            <div className="min-w-0">
              <h3
                id="inbuilt-ai-reader-title"
                className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate"
              >
                Inbuilt AI File &amp; Image Reader · {semesterName}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {contextHint || 'Upload any photo, PDF, slide, question paper, or note file to read & ask questions'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {prepared ? (
              <button
                type="button"
                onClick={() => runAnalysis(prepared)}
                disabled={analyzing}
                className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${analyzing ? 'animate-spin' : ''}`} />
                Re-scan
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              className="p-2 -mr-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              aria-label="Close AI reader"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Dropzone + Reading Results (7 cols) */}
          <div className="lg:col-span-7 space-y-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const file = e.dataTransfer.files?.[0];
                if (file) void handleFilePicked(file);
              }}
              className={`rounded-lg border-2 border-dashed p-4 transition-colors ${
                isDragging
                  ? 'border-accent bg-accent-soft'
                  : 'border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,.pdf,.txt,.md,.markdown,.csv,.tsv,.json,.tex"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleFilePicked(file);
                }}
              />

              {!prepared ? (
                <div className="text-center py-4 space-y-2.5">
                  <Upload className="w-6 h-6 text-accent mx-auto" />
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Drop a photo, PDF, slide, or note file here
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    PNG, JPG, WebP, HEIC, PDF (up to 16 MB), TXT, MD, CSV, or LaTeX
                  </p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-4 py-2 text-xs font-medium bg-accent text-white rounded-md inline-flex items-center gap-1.5"
                  >
                    <FileImage className="w-3.5 h-3.5" /> Choose File or Photo
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {prepared.previewUrl ? (
                      <img
                        src={prepared.previewUrl}
                        alt={prepared.bodyPayload.fileName}
                        className="w-14 h-14 rounded-md object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-md bg-accent-soft text-accent flex items-center justify-center shrink-0">
                        <FileText className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {prepared.bodyPayload.fileName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                        {prepared.kind} · {prepared.bodyPayload.mimeType ?? 'text/plain'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 shrink-0"
                  >
                    Change File
                  </button>
                </div>
              )}
            </div>

            {analyzeError ? (
              <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 p-3.5 flex items-start gap-3">
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <div className="text-xs text-rose-800 dark:text-rose-200 flex-1">{analyzeError}</div>
              </div>
            ) : null}

            {analyzing ? (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-8 text-center space-y-2.5">
                <Loader2 className="w-6 h-6 text-accent animate-spin mx-auto" />
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Scanning &amp; reading file contents...
                </p>
              </div>
            ) : null}

            {analysis && !analyzing ? (
              <div className="space-y-4">
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-accent font-medium">{analysis.documentType}</div>
                      <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                        {analysis.title}
                      </h4>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {onAppendNotes && effectiveTargetSubjectId !== 'new' ? (
                        <button
                          type="button"
                          onClick={handleSaveToNotes}
                          className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                        >
                          <NotebookPen className="w-3.5 h-3.5 text-accent" /> Save to Notes
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={handleCopySummary}
                        className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                      >
                        {copiedSummary ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-500" /> Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" /> Copy
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-line">
                    {analysis.summary}
                  </p>

                  {analysis.keyPoints.length > 0 ? (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                      <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                        <BookOpenCheck className="w-3.5 h-3.5 text-accent" />
                        Key Takeaways
                      </div>
                      <ul className="space-y-1">
                        {analysis.keyPoints.map((pt, idx) => (
                          <li key={idx} className="text-sm text-slate-700 dark:text-slate-300 flex gap-2">
                            <span className="font-mono text-xs text-accent mt-0.5 shrink-0">
                              {String(idx + 1).padStart(2, '0')}.
                            </span>
                            <span>{pt}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>

                {(deadlinesCount > 0 || formulasCount > 0 || flashcardsCount > 0) ? (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Extracted Items · Save to Course
                      </span>
                      <select
                        value={effectiveTargetSubjectId}
                        onChange={(e) => setTargetSubjectId(e.target.value)}
                        aria-label="Target course"
                        className="text-xs px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      >
                        {subjects.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.code} · {s.name}
                          </option>
                        ))}
                        <option value="new">+ New Course</option>
                      </select>
                    </div>

                    {savedNotice ? (
                      <div className="px-3 py-2 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                        <Check className="w-3.5 h-3.5 shrink-0" />
                        <span>{savedNotice}</span>
                      </div>
                    ) : null}

                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setAssetTab('deadlines')}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md inline-flex items-center gap-1 ${
                          assetTab === 'deadlines'
                            ? 'bg-accent text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <CalendarClock className="w-3 h-3" /> Deadlines ({deadlinesCount})
                      </button>
                      <button
                        type="button"
                        onClick={() => setAssetTab('formulas')}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md inline-flex items-center gap-1 ${
                          assetTab === 'formulas'
                            ? 'bg-accent text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <Sigma className="w-3 h-3" /> Formulas ({formulasCount})
                      </button>
                      <button
                        type="button"
                        onClick={() => setAssetTab('flashcards')}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md inline-flex items-center gap-1 ${
                          assetTab === 'flashcards'
                            ? 'bg-accent text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <Layers className="w-3 h-3" /> Flashcards ({flashcardsCount})
                      </button>
                    </div>

                    {assetTab === 'deadlines' && deadlinesCount > 0 ? (
                      <div className="space-y-2">
                        <div className="max-h-48 overflow-y-auto space-y-1.5">
                          {analysis.extractedDeadlines!.map((dl, idx) => (
                            <label
                              key={idx}
                              className="flex items-start gap-2.5 p-2 rounded border border-slate-200 dark:border-slate-800 text-xs cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={Boolean(selectedDeadlines[idx])}
                                onChange={(e) =>
                                  setSelectedDeadlines((p) => ({ ...p, [idx]: e.target.checked }))
                                }
                                className="mt-0.5"
                              />
                              <div className="flex-1 min-w-0">
                                <div className="font-medium text-slate-900 dark:text-slate-100">
                                  {dl.title}
                                </div>
                                <div className="text-slate-500 font-mono">
                                  {normalizeCategory(dl.category)} · {dl.dueDate}
                                </div>
                              </div>
                            </label>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={handleSaveSelectedDeadlines}
                          className="px-3 py-1.5 text-xs font-medium bg-accent text-white rounded-md"
                        >
                          Save Selected Deadlines
                        </button>
                      </div>
                    ) : null}

                    {assetTab === 'formulas' && formulasCount > 0 ? (
                      <div className="space-y-2">
                        <div className="max-h-48 overflow-y-auto space-y-1.5">
                          {analysis.extractedFormulas!.map((fm, idx) => (
                            <label
                              key={idx}
                              className="flex items-start gap-2.5 p-2 rounded border border-slate-200 dark:border-slate-800 text-xs cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={Boolean(selectedFormulas[idx])}
                                onChange={(e) =>
                                  setSelectedFormulas((p) => ({ ...p, [idx]: e.target.checked }))
                                }
                                className="mt-0.5"
                              />
                              <div className="flex-1 min-w-0">
                                <div className="font-medium text-slate-900 dark:text-slate-100">
                                  {fm.title}
                                </div>
                                <div className="font-mono text-accent break-all">{fm.expression}</div>
                              </div>
                            </label>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={handleSaveSelectedFormulas}
                          className="px-3 py-1.5 text-xs font-medium bg-accent text-white rounded-md"
                        >
                          Save Selected Formulas
                        </button>
                      </div>
                    ) : null}

                    {assetTab === 'flashcards' && flashcardsCount > 0 ? (
                      <div className="space-y-2">
                        <div className="max-h-48 overflow-y-auto space-y-1.5">
                          {analysis.extractedFlashcards!.map((fc, idx) => (
                            <label
                              key={idx}
                              className="flex items-start gap-2.5 p-2 rounded border border-slate-200 dark:border-slate-800 text-xs cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={Boolean(selectedFlashcards[idx])}
                                onChange={(e) =>
                                  setSelectedFlashcards((p) => ({ ...p, [idx]: e.target.checked }))
                                }
                                className="mt-0.5"
                              />
                              <div className="flex-1 min-w-0">
                                <div className="font-medium text-slate-900 dark:text-slate-100">
                                  Q: {fc.front}
                                </div>
                                <div className="text-slate-600 dark:text-slate-300">
                                  A: {fc.back}
                                </div>
                              </div>
                            </label>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={handleSaveSelectedFlashcards}
                          className="px-3 py-1.5 text-xs font-medium bg-accent text-white rounded-md"
                        >
                          Save Selected Flashcards
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* Right: Interactive Q&A (5 cols) */}
          <div className="lg:col-span-5 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-col min-h-[420px] max-h-[65vh]">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-accent shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Ask About This File / Image
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {prepared ? prepared.bodyPayload.fileName : 'Upload a file or ask a course question'}
                </div>
              </div>
            </div>

            <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((qp) => (
                <button
                  key={qp}
                  type="button"
                  disabled={asking}
                  onClick={() => void handleAskQuestion(qp)}
                  className="px-2 py-1 text-[11px] font-medium rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-accent-soft hover:text-accent disabled:opacity-50"
                >
                  {qp}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
              {messages.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-8">
                  Ask for step-by-step explanations, problem solutions, or transcription of handwritten notes.
                </p>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-lg px-3 py-2 text-xs whitespace-pre-wrap leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-accent text-white ml-6'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 mr-4'
                    }`}
                  >
                    {m.text}
                  </div>
                ))
              )}
              {asking ? (
                <div className="text-xs text-slate-500 inline-flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" /> Reading &amp; answering...
                </div>
              ) : null}
              {qaError ? (
                <div className="text-xs text-rose-600 dark:text-rose-400">{qaError}</div>
              ) : null}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleAskQuestion();
              }}
              className="p-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
            >
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask a question..."
                className="flex-1 text-xs px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={!question.trim() || asking}
                className="px-3 py-2 rounded-md bg-accent text-white text-xs font-medium inline-flex items-center gap-1 disabled:opacity-40"
              >
                <Send className="w-3.5 h-3.5" /> Ask
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
