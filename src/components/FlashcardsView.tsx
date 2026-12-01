import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  FileUp,
  Layers,
  Loader2,
  Plus,
  RotateCw,
  ScanText,
  Trash2,
  X,
} from 'lucide-react';
import { Flashcard, FlashcardConfidence, Subject } from '../types/academic';
import { ACCENT_STYLES, getTodayISO } from '../utils/formatting';
import { PreparedFilePayload, prepareFileForAI } from '../utils/fileUpload';

export interface ImportedFlashcardItem {
  front: string;
  back: string;
  subjectCode?: string;
  subjectName?: string;
}

interface ReviewFlashcardRow extends ImportedFlashcardItem {
  targetSubjectId: string | 'new';
  selected: boolean;
}

interface FlashcardsViewProps {
  semesterName: string;
  subjects: Subject[];
  flashcards: Flashcard[];
  onAddFlashcards: (cards: Omit<Flashcard, 'id' | 'semesterId'>[]) => void;
  onImportFlashcards: (
    items: (ImportedFlashcardItem & { targetSubjectId: string | 'new' })[]
  ) => void;
  onUpdateConfidence: (id: string, confidence: FlashcardConfidence) => void;
  onDeleteFlashcard: (id: string) => void;
  onOpenAiReader?: (prepared: PreparedFilePayload) => void;
}

export const FlashcardsView: React.FC<FlashcardsViewProps> = ({
  semesterName,
  subjects,
  flashcards,
  onAddFlashcards,
  onImportFlashcards,
  onUpdateConfidence,
  onDeleteFlashcard,
  onOpenAiReader,
}) => {
  const [filterSubjectId, setFilterSubjectId] = useState<string>('all');
  const [studyIndex, setStudyIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  // Add card form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newSubjectId, setNewSubjectId] = useState(subjects[0]?.id ?? '');
  const [newFront, setNewFront] = useState('');
  const [newBack, setNewBack] = useState('');
  const [bulkText, setBulkText] = useState('');
  const [addMode, setAddMode] = useState<'single' | 'bulk'>('single');

  const effectiveNewSubjectId = subjects.some((s) => s.id === newSubjectId)
    ? newSubjectId
    : subjects[0]?.id ?? '';

  // Import file/photo modal state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importFileName, setImportFileName] = useState('');
  const [lastPrepared, setLastPrepared] = useState<PreparedFilePayload | null>(null);
  const [isParsingFile, setIsParsingFile] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [reviewCards, setReviewCards] = useState<ReviewFlashcardRow[]>([]);

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const deck = useMemo(() => {
    return flashcards.filter((c) =>
      filterSubjectId === 'all' ? true : c.subjectId === filterSubjectId
    );
  }, [flashcards, filterSubjectId]);

  const safeIndex = deck.length > 0 ? studyIndex % deck.length : 0;
  const activeCard = deck[safeIndex];

  const handleConfidence = (conf: FlashcardConfidence) => {
    if (!activeCard) return;
    onUpdateConfidence(activeCard.id, conf);
    setFlipped(false);
    if (deck.length > 1) {
      setStudyIndex((i) => (i + 1) % deck.length);
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const targetSubj = effectiveNewSubjectId;
    if (!targetSubj) return;

    if (addMode === 'single') {
      if (!newFront.trim() || !newBack.trim()) return;
      onAddFlashcards([
        {
          subjectId: targetSubj,
          front: newFront.trim(),
          back: newBack.trim(),
          confidence: 'New',
        },
      ]);
      setNewFront('');
      setNewBack('');
    } else {
      const lines = bulkText
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l.includes('::'));
      if (lines.length === 0) return;
      const cards = lines.map((line) => {
        const [q, ...rest] = line.split('::');
        return {
          subjectId: targetSubj,
          front: q.trim(),
          back: rest.join('::').trim(),
          confidence: 'New' as const,
        };
      });
      onAddFlashcards(cards);
      setBulkText('');
    }
    setShowAddForm(false);
  };

  const resolveSubjectTarget = (code?: string, name?: string): string | 'new' => {
    const c = (code ?? '').trim().toLowerCase();
    const n = (name ?? '').trim().toLowerCase();
    const match = subjects.find(
      (s) => (c && s.code.toLowerCase() === c) || (n && s.name.toLowerCase() === n)
    );
    if (match) return match.id;
    if (filterSubjectId !== 'all' && subjects.some((s) => s.id === filterSubjectId)) {
      return filterSubjectId;
    }
    return effectiveNewSubjectId || 'new';
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    setImportFileName(file.name);
    setImportError(null);
    setReviewCards([]);
    setLastPrepared(null);
    setIsParsingFile(true);
    setImportModalOpen(true);

    try {
      const prepared = await prepareFileForAI(file);
      setLastPrepared(prepared);
      const res = await fetch('/api/parse-flashcards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(prepared.bodyPayload),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Could not generate flashcards from file.');
      }

      const extracted: ReviewFlashcardRow[] = Array.isArray(json.flashcards)
        ? json.flashcards.map((c: Partial<ImportedFlashcardItem>) => ({
            front: String(c.front ?? '').trim(),
            back: String(c.back ?? '').trim(),
            subjectCode: c.subjectCode ? String(c.subjectCode).trim() : undefined,
            subjectName: c.subjectName ? String(c.subjectName).trim() : undefined,
            targetSubjectId: resolveSubjectTarget(c.subjectCode, c.subjectName),
            selected: true,
          }))
        : [];

      if (extracted.length === 0) {
        setImportError('No flashcards could be generated from this file. Try clearer notes, slides, or PDFs.');
      } else {
        setReviewCards(extracted);
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to parse file into flashcards.');
    } finally {
      setIsParsingFile(false);
    }
  };

  const handleConfirmImport = () => {
    const selected = reviewCards
      .filter((r) => r.selected && r.front.trim() && r.back.trim())
      .map(({ selected: _sel, ...rest }) => ({
        ...rest,
        front: rest.front.trim(),
        back: rest.back.trim(),
      }));
    if (selected.length === 0) return;
    onImportFlashcards(selected);
    setImportModalOpen(false);
    setReviewCards([]);
  };

  const masteredCount = deck.filter((c) => c.confidence === 'Easy' || c.confidence === 'Good').length;
  const reviewCount = deck.filter((c) => c.confidence === 'Again' || c.confidence === 'New').length;

  return (
    <div className="space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,image/*,.txt,.md,.csv"
        onChange={handleFileUpload}
        className="hidden"
      />

      {/* Header Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Active Recall &amp; Flashcard Decks · {semesterName}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
            {deck.length} cards · {masteredCount} mastered · {reviewCount} due for review
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={filterSubjectId}
            onChange={(e) => {
              setFilterSubjectId(e.target.value);
              setStudyIndex(0);
              setFlipped(false);
            }}
            aria-label="Filter flashcards by subject"
            className="text-xs px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
          >
            <option value="all">All Subjects ({flashcards.length})</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} — {s.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-3 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            title="Create flashcards from lecture notes, PDF, or photo"
          >
            <FileUp className="w-3.5 h-3.5 text-accent" /> Import File / Photo
          </button>

          <button
            type="button"
            disabled={subjects.length === 0}
            onClick={() => setShowAddForm((v) => !v)}
            className="px-4 py-2 text-xs font-medium bg-accent text-white rounded-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" /> Add Flashcards
          </button>
        </div>
      </div>

      {/* Add Card Form */}
      {showAddForm ? (
        <form
          onSubmit={handleCreate}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAddMode('single')}
                className={`px-3 py-1.5 text-xs font-medium rounded border ${
                  addMode === 'single'
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                Single Card
              </button>
              <button
                type="button"
                onClick={() => setAddMode('bulk')}
                className={`px-3 py-1.5 text-xs font-medium rounded border ${
                  addMode === 'bulk'
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                Bulk Import (::)
              </button>
            </div>

            <select
              value={effectiveNewSubjectId}
              onChange={(e) => setNewSubjectId(e.target.value)}
              className="text-xs px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.name}
                </option>
              ))}
            </select>
          </div>

          {addMode === 'single' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Question / Concept Prompt
                </label>
                <textarea
                  rows={3}
                  value={newFront}
                  onChange={(e) => setNewFront(e.target.value)}
                  placeholder="e.g., State Master Theorem Case 2..."
                  className="w-full text-xs p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Answer / Definition
                </label>
                <textarea
                  rows={3}
                  value={newBack}
                  onChange={(e) => setNewBack(e.target.value)}
                  placeholder="e.g., When f(n) = Θ(n^(log_b a) log^k n), T(n) = Θ(n^(log_b a) log^(k+1) n)"
                  className="w-full text-xs p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  required
                />
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Paste cards (one per line, formatted as Question :: Answer)
              </label>
              <textarea
                rows={4}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={`What is ARP? :: Resolves IPv4 address to MAC link-layer address\nWhat is BGP? :: Exterior gateway path-vector routing protocol across ASes`}
                className="w-full text-xs p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                required
              />
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 text-xs font-medium bg-accent text-white rounded"
            >
              Save to Deck
            </button>
          </div>
        </form>
      ) : null}

      {deck.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-12 text-center">
          <Layers className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            No flashcards in this deck yet
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Add formulas, theorem statements, or exam definitions to practice active recall.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Interactive Study Card (7 cols) */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 flex flex-col justify-between min-h-[340px]">
            {activeCard ? (
              <>
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono">
                    {subjectMap.get(activeCard.subjectId)?.code ?? 'Course'} · Card {safeIndex + 1}/
                    {deck.length}
                  </span>
                  <span className="font-medium">
                    Confidence: {activeCard.confidence}
                    {activeCard.lastReviewed ? ` · Reviewed ${activeCard.lastReviewed}` : ''}
                  </span>
                </div>

                <div
                  onClick={() => setFlipped((f) => !f)}
                  className="my-6 flex-1 flex flex-col items-center justify-center text-center p-6 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 cursor-pointer select-none hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
                >
                  <div className="text-[11px] font-mono text-slate-400 mb-3">
                    {flipped ? 'ANSWER' : 'PROMPT · CLICK TO REVEAL'}
                  </div>
                  <p className="text-base sm:text-lg font-medium text-slate-900 dark:text-slate-100 leading-relaxed max-w-xl">
                    {flipped ? activeCard.back : activeCard.front}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setFlipped(false);
                        setStudyIndex((i) => (i - 1 + deck.length) % deck.length);
                      }}
                      className="p-2 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      aria-label="Previous card"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setFlipped((f) => !f)}
                      className="px-3 py-2 rounded border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <RotateCw className="w-3.5 h-3.5" /> Flip
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFlipped(false);
                        setStudyIndex((i) => (i + 1) % deck.length);
                      }}
                      className="p-2 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      aria-label="Next card"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleConfidence('Again')}
                      className="px-3 py-2 text-xs font-medium rounded border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                    >
                      Needs Review
                    </button>
                    <button
                      type="button"
                      onClick={() => handleConfidence('Good')}
                      className="px-3 py-2 text-xs font-medium rounded border border-amber-200 dark:border-amber-900 text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                    >
                      Good
                    </button>
                    <button
                      type="button"
                      onClick={() => handleConfidence('Easy')}
                      className="px-3 py-2 text-xs font-medium rounded bg-emerald-700 hover:bg-emerald-800 text-white"
                    >
                      Mastered ({getTodayISO().slice(5)})
                    </button>
                  </div>
                </div>
              </>
            ) : null}
          </div>

          {/* Card List (5 cols) */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden flex flex-col">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Deck Index ({deck.length})
              </h3>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80 max-h-[380px] overflow-y-auto">
              {deck.map((card, idx) => {
                const subj = subjectMap.get(card.subjectId);
                const accent = subj
                  ? ACCENT_STYLES[subj.accent] ?? ACCENT_STYLES.cobalt
                  : ACCENT_STYLES.cobalt;
                const isSelected = idx === safeIndex;
                return (
                  <div
                    key={card.id}
                    onClick={() => {
                      setStudyIndex(idx);
                      setFlipped(false);
                    }}
                    className={`px-4 py-3 flex items-start justify-between gap-3 cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-slate-50 dark:bg-slate-800/50'
                        : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/20'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        <span className={`w-1.5 h-1.5 rounded-xs ${accent.dot}`} />
                        <span>{subj?.code ?? 'Course'}</span>
                        <span>·</span>
                        <span>{card.confidence}</span>
                      </div>
                      <p className="text-xs font-medium text-slate-900 dark:text-slate-100 line-clamp-2 mt-1">
                        {card.front}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteFlashcard(card.id);
                      }}
                      className="p-1 text-slate-400 hover:text-rose-600 shrink-0"
                      aria-label="Delete flashcard"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Flashcard Import from File / Photo Modal */}
      {importModalOpen ? (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="flashcard-import-title"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-lg w-full max-w-3xl p-5 sm:p-6 max-h-[90dvh] flex flex-col pb-safe mobile-sheet-enter">
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-3 sm:hidden shrink-0" />
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3
                  id="flashcard-import-title"
                  className="text-base font-semibold text-slate-900 dark:text-slate-100"
                >
                  Generate Flashcards from File · {importFileName}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Review and refine active-recall prompt/answer pairs extracted from your slides, PDFs, or handwritten notes.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {lastPrepared && onOpenAiReader ? (
                  <button
                    type="button"
                    onClick={() => {
                      setImportModalOpen(false);
                      onOpenAiReader(lastPrepared);
                    }}
                    className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-accent hover:bg-accent-soft inline-flex items-center gap-1"
                  >
                    <ScanText className="w-3.5 h-3.5" /> Read &amp; Ask AI
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setImportModalOpen(false)}
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  aria-label="Close modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="py-4 overflow-y-auto flex-1">
              {isParsingFile ? (
                <div className="py-12 text-center space-y-3">
                  <Loader2 className="w-7 h-7 animate-spin text-accent mx-auto" />
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Extracting study cards...
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Turning lecture material into concise question &amp; answer flashcards.
                  </p>
                </div>
              ) : importError ? (
                <div className="p-4 rounded-md bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">Could not create flashcards</div>
                    <p className="mt-1">{importError}</p>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {reviewCards.map((row, idx) => (
                    <div
                      key={idx}
                      className={`p-3 rounded-md border text-xs space-y-2 ${
                        row.selected
                          ? 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/30'
                          : 'border-slate-100 dark:border-slate-800 opacity-50'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={row.selected}
                            onChange={(e) =>
                              setReviewCards((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, selected: e.target.checked } : r
                                )
                              )
                            }
                          />
                          <span className="font-mono text-slate-500">Card #{idx + 1}</span>
                        </label>
                        <select
                          value={row.targetSubjectId}
                          onChange={(e) =>
                            setReviewCards((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, targetSubjectId: e.target.value } : r
                              )
                            )
                          }
                          aria-label="Destination course"
                          className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                        >
                          {subjects.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.code} — {s.name}
                            </option>
                          ))}
                          <option value="new">
                            + Auto-create ({row.subjectCode || row.subjectName || 'Imported'})
                          </option>
                        </select>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] text-slate-500 dark:text-slate-400 mb-0.5">
                            Front (Prompt)
                          </label>
                          <textarea
                            rows={2}
                            value={row.front}
                            onChange={(e) =>
                              setReviewCards((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, front: e.target.value } : r
                                )
                              )
                            }
                            className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-500 dark:text-slate-400 mb-0.5">
                            Back (Answer)
                          </label>
                          <textarea
                            rows={2}
                            value={row.back}
                            onChange={(e) =>
                              setReviewCards((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, back: e.target.value } : r
                                )
                              )
                            }
                            className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-xs font-medium text-accent hover:underline"
              >
                Choose Another File
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setImportModalOpen(false)}
                  className="px-3.5 py-2 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={
                    isParsingFile || reviewCards.filter((r) => r.selected).length === 0
                  }
                  onClick={handleConfirmImport}
                  className="px-4 py-2 text-xs font-medium bg-accent disabled:opacity-40 text-white rounded-md"
                >
                  Import {reviewCards.filter((r) => r.selected).length} Card
                  {reviewCards.filter((r) => r.selected).length === 1 ? '' : 's'}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
