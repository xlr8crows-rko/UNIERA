import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import type { GenerateContentParameters, GenerateContentResponse } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MODEL_CANDIDATES = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('AI service key is missing. Please configure GEMINI_API_KEY in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function buildPartsFromUpload(
  promptText: string,
  body: { base64Data?: string; mimeType?: string; textContent?: string }
) {
  if (body.base64Data && body.mimeType) {
    return [
      { inlineData: { mimeType: body.mimeType, data: body.base64Data } },
      { text: promptText },
    ];
  }
  return [{ text: `${promptText}\n\n---\n${body.textContent ?? ''}` }];
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractReadableError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err ?? 'Unknown AI error');
  let parsedMessage = raw;
  let code = 500;

  try {
    const outer = JSON.parse(raw);
    if (outer?.error?.message) parsedMessage = String(outer.error.message);
    if (typeof outer?.error?.code === 'number') code = outer.error.code;
  } catch {
    const match = raw.match(/"message"\s*:\s*"([^"]+)"/);
    if (match?.[1]) parsedMessage = match[1];
    if (raw.includes('503') || raw.includes('UNAVAILABLE')) code = 503;
    else if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) code = 429;
    else if (raw.includes('403') || raw.includes('PERMISSION_DENIED')) code = 403;
    else if (raw.includes('400') || raw.includes('API_KEY_INVALID')) code = 400;
  }

  if (code === 403 || code === 400 || parsedMessage.includes('API_KEY_INVALID') || parsedMessage.includes('PERMISSION_DENIED')) {
    return {
      status: code,
      message: 'Please check your Gemini API key in Settings > Secrets and try again.',
    };
  }
  if (code === 503 || parsedMessage.toLowerCase().includes('high demand')) {
    return {
      status: 503,
      message: 'The AI reader is temporarily busy right now. Please wait a few seconds and try again.',
    };
  }
  if (code === 429) {
    return {
      status: 429,
      message: 'AI request rate limit reached. Please wait a moment and try again.',
    };
  }

  return { status: code >= 400 && code < 600 ? code : 500, message: parsedMessage };
}

function isRetryableError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err ?? '')).toLowerCase();
  return (
    msg.includes('503') ||
    msg.includes('500') ||
    msg.includes('429') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('resource_exhausted') ||
    msg.includes('overloaded') ||
    msg.includes('timeout') ||
    msg.includes('fetch failed') ||
    msg.includes('econnreset')
  );
}

async function generateWithRetry(
  ai: GoogleGenAI,
  params: Omit<GenerateContentParameters, 'model'>
): Promise<GenerateContentResponse> {
  let lastError: unknown;

  for (const model of MODEL_CANDIDATES) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await ai.models.generateContent({
          ...params,
          model,
        });
      } catch (err) {
        lastError = err;
        if (!isRetryableError(err)) {
          throw err;
        }
        if (attempt === 0) {
          await sleep(750);
        }
      }
    }
  }

  throw lastError;
}

function parseGeminiJson<T>(rawText: string | undefined, fallback: T): T {
  const cleaned = (rawText ?? '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned) return fallback;
  return JSON.parse(cleaned) as T;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, hasApiKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  // 0. General Inbuilt AI File & Image Reader (analyze or Q&A)
  app.post('/api/ai-read', async (req, res) => {
    try {
      const {
        base64Data,
        mimeType,
        textContent,
        fileName,
        mode = 'analyze',
        question,
        history = [],
      } = req.body as {
        base64Data?: string;
        mimeType?: string;
        textContent?: string;
        fileName?: string;
        mode?: 'analyze' | 'qa';
        question?: string;
        history?: { role: 'user' | 'model'; text: string }[];
      };

      const hasFile = Boolean((base64Data && mimeType) || (textContent && textContent.trim()));
      const ai = getGeminiClient();

      if (mode === 'qa') {
        if (!question || !question.trim()) {
          res.status(400).json({ error: 'Please enter a question for the AI reader.' });
          return;
        }

        const contextInstruction = [
          'You are TermDesk AI, an inbuilt university academic document and image reader.',
          'Read the attached file/image carefully (including handwriting, tables, equations, diagrams, and PDF text) and answer the student clearly, concisely, and accurately.',
          'Use plain readable math formatting and step-by-step explanations when solving problems or explaining lecture material.',
        ].join('\n');

        const fileParts = hasFile
          ? buildPartsFromUpload(
              `Attached study material${fileName ? ` (${fileName})` : ''}:`,
              { base64Data, mimeType, textContent }
            )
          : [{ text: 'No file attached; answer the student academic question directly.' }];

        const historyTranscript = history
          .slice(-8)
          .map((m) => `${m.role === 'user' ? 'Student' : 'TermDesk AI'}: ${m.text}`)
          .join('\n\n');

        const promptQuestion = historyTranscript
          ? `Previous conversation:\n${historyTranscript}\n\nStudent's new question: ${question.trim()}`
          : `Student's question: ${question.trim()}`;

        const response = await generateWithRetry(ai, {
          contents: {
            parts: [...fileParts, { text: promptQuestion }],
          },
          config: {
            systemInstruction: contextInstruction,
          },
        });

        res.json({ answer: (response.text ?? 'I could not generate an answer from this file.').trim() });
        return;
      }

      // mode === 'analyze'
      if (!hasFile) {
        res.status(400).json({ error: 'Please upload a file or image first.' });
        return;
      }

      const currentYear = new Date().getFullYear();
      const analyzePrompt = [
        `Read and analyze this uploaded academic file or photo${fileName ? ` (${fileName})` : ''} thoroughly.`,
        'Provide:',
        '1. title: A concise title for the document/image.',
        '2. documentType: e.g., "Lecture Notes", "Exam Paper", "Syllabus", "Assignment Sheet", "Formula Sheet", "Timetable", "Lab Manual", or "Study Material".',
        '3. summary: A clear, well-structured explanation of what the file/image says and teaches.',
        '4. keyPoints: 4-8 crisp bullet takeaways, definitions, or solved steps.',
        `5. extractedDeadlines: Any assignment, lab, quiz, or exam dates mentioned (dueDate as YYYY-MM-DD assuming year ${currentYear} if omitted, dueTime HH:mm default "23:59" or "09:30", category one of "Assignment" | "Lab" | "Project" | "Quiz" | "Mid-Sem" | "Major" | "Practical"). Empty array if none.`,
        '6. extractedFormulas: Any equations/theorems shown (title, expression, variables, notes). Empty array if none.',
        '7. extractedFlashcards: Up to 8 high-yield study Q&A flashcards (front, back) covering core concepts in the file. Empty array if not applicable.',
      ].join('\n');

      const response = await generateWithRetry(ai, {
        contents: {
          parts: buildPartsFromUpload(analyzePrompt, { base64Data, mimeType, textContent }),
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              documentType: { type: Type.STRING },
              summary: { type: Type.STRING },
              keyPoints: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              extractedDeadlines: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    category: { type: Type.STRING },
                    dueDate: { type: Type.STRING },
                    dueTime: { type: Type.STRING },
                    location: { type: Type.STRING },
                    subjectCode: { type: Type.STRING },
                  },
                  required: ['title', 'category', 'dueDate'],
                },
              },
              extractedFormulas: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    expression: { type: Type.STRING },
                    variables: { type: Type.STRING },
                    notes: { type: Type.STRING },
                  },
                  required: ['title', 'expression'],
                },
              },
              extractedFlashcards: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    front: { type: Type.STRING },
                    back: { type: Type.STRING },
                  },
                  required: ['front', 'back'],
                },
              },
            },
            required: ['title', 'documentType', 'summary', 'keyPoints'],
          },
        },
      });

      const parsed = parseGeminiJson<Record<string, unknown>>(response.text, {});
      res.json({ analysis: parsed });
    } catch (err) {
      const { status, message } = extractReadableError(err);
      res.status(status).json({ error: message });
    }
  });

  // 1. Parse timetable screenshot/photo/PDF/text into structured class slots
  app.post('/api/parse-timetable', async (req, res) => {
    try {
      const { base64Data, mimeType, textContent, fileName } = req.body as {
        base64Data?: string;
        mimeType?: string;
        textContent?: string;
        fileName?: string;
      };

      if ((!base64Data || !mimeType) && !textContent) {
        res.status(400).json({ error: 'Please upload a timetable image, PDF, or text/CSV file.' });
        return;
      }

      const ai = getGeminiClient();
      const promptText = [
        `Extract every class session from this university timetable${fileName ? ` (${fileName})` : ''}.`,
        'Return a JSON array of class slots.',
        'Rules:',
        '- dayOfWeek must be integer: 0=Sunday, 1=Monday, 2=Tuesday, 3=Wednesday, 4=Thursday, 5=Friday, 6=Saturday.',
        '- startTime and endTime must be 24-hour HH:mm format (e.g. "09:00", "14:30"). If end time is not explicitly shown, infer 1 hour after startTime.',
        '- classType must be one of: "Lecture", "Lab", "Tutorial", "Seminar".',
        '- subjectCode should be the course code (e.g. "CS301") or short code inferred from subjectName.',
        '- room should be the classroom/lab code or "TBA" if absent.',
      ].join('\n');

      const response = await generateWithRetry(ai, {
        contents: {
          parts: buildPartsFromUpload(promptText, { base64Data, mimeType, textContent }),
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                dayOfWeek: { type: Type.INTEGER },
                startTime: { type: Type.STRING },
                endTime: { type: Type.STRING },
                subjectCode: { type: Type.STRING },
                subjectName: { type: Type.STRING },
                classType: { type: Type.STRING },
                room: { type: Type.STRING },
              },
              required: ['dayOfWeek', 'startTime', 'endTime', 'subjectName', 'classType'],
            },
          },
        },
      });

      const parsed = parseGeminiJson<unknown[]>(response.text, []);
      res.json({ slots: Array.isArray(parsed) ? parsed : [] });
    } catch (err) {
      const { status, message } = extractReadableError(err);
      res.status(status).json({ error: message });
    }
  });

  // 2. Parse syllabus file (PDF, image, or text) into structured units & topics
  app.post('/api/parse-syllabus', async (req, res) => {
    try {
      const { base64Data, mimeType, textContent, fileName } = req.body as {
        base64Data?: string;
        mimeType?: string;
        textContent?: string;
        fileName?: string;
      };

      if ((!base64Data || !mimeType) && !textContent) {
        res.status(400).json({ error: 'Please upload a syllabus file (PDF, image, TXT, MD, or CSV).' });
        return;
      }

      const ai = getGeminiClient();
      const promptText = [
        `Extract the structured university course syllabus from this document${fileName ? ` (${fileName})` : ''}.`,
        'Organize all modules/chapters into clean numbered units with concise topic bullet items.',
        'Also extract course code, course title, credits (if mentioned), instructor (if mentioned), textbooks/references, and important grading/exam notes.',
      ].join('\n');

      const response = await generateWithRetry(ai, {
        contents: { parts: buildPartsFromUpload(promptText, { base64Data, mimeType, textContent }) },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              subjectCode: { type: Type.STRING },
              subjectName: { type: Type.STRING },
              credits: { type: Type.INTEGER },
              instructor: { type: Type.STRING },
              textbooks: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              notes: { type: Type.STRING },
              units: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    unitNumber: { type: Type.INTEGER },
                    title: { type: Type.STRING },
                    hours: { type: Type.INTEGER },
                    topics: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                  },
                  required: ['unitNumber', 'title', 'topics'],
                },
              },
            },
            required: ['units'],
          },
        },
      });

      const parsed = parseGeminiJson<Record<string, unknown>>(response.text, {});
      res.json({ syllabus: parsed });
    } catch (err) {
      const { status, message } = extractReadableError(err);
      res.status(status).json({ error: message });
    }
  });

  // 3. Parse exam datesheet file (PDF, image, TXT, MD, CSV) into exam schedule items
  app.post('/api/parse-datesheet', async (req, res) => {
    try {
      const { base64Data, mimeType, textContent, fileName } = req.body as {
        base64Data?: string;
        mimeType?: string;
        textContent?: string;
        fileName?: string;
      };

      if ((!base64Data || !mimeType) && !textContent) {
        res.status(400).json({ error: 'Please upload an exam datesheet file (PDF, image, TXT, MD, or CSV).' });
        return;
      }

      const ai = getGeminiClient();
      const currentYear = new Date().getFullYear();
      const promptText = [
        `Extract every exam date entry from this university exam datesheet${fileName ? ` (${fileName})` : ''}.`,
        'Rules:',
        `- dueDate must be ISO YYYY-MM-DD (assume year ${currentYear} if year is omitted).`,
        '- dueTime must be 24-hour HH:mm (e.g., "09:30", "14:00"; default "09:30" if absent).',
        '- category must be one of: "Mid-Sem", "Major", "Practical", "Quiz". Infer "Major" for End-Sem/Final exams, "Mid-Sem" for midterms/sessionals, "Practical" for viva/lab exams.',
        '- subjectCode should be the course code (e.g., "CS301") or concise uppercase code if absent.',
        '- title should clearly name the exam (e.g., "End-Sem Exam: Computer Networks").',
        '- location should include room/hall/seat if shown, otherwise omit or empty string.',
      ].join('\n');

      const response = await generateWithRetry(ai, {
        contents: { parts: buildPartsFromUpload(promptText, { base64Data, mimeType, textContent }) },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                subjectCode: { type: Type.STRING },
                subjectName: { type: Type.STRING },
                category: { type: Type.STRING },
                dueDate: { type: Type.STRING },
                dueTime: { type: Type.STRING },
                location: { type: Type.STRING },
                weightage: { type: Type.INTEGER },
                notes: { type: Type.STRING },
              },
              required: ['title', 'subjectName', 'category', 'dueDate'],
            },
          },
        },
      });

      const parsed = parseGeminiJson<unknown[]>(response.text, []);
      res.json({ exams: Array.isArray(parsed) ? parsed : [] });
    } catch (err) {
      const { status, message } = extractReadableError(err);
      res.status(status).json({ error: message });
    }
  });

  // 4. Parse formulas from image/PDF/text notes into FormulaCard items
  app.post('/api/parse-formulas', async (req, res) => {
    try {
      const { base64Data, mimeType, textContent, fileName } = req.body as {
        base64Data?: string;
        mimeType?: string;
        textContent?: string;
        fileName?: string;
      };

      if ((!base64Data || !mimeType) && !textContent) {
        res.status(400).json({ error: 'Please upload a photo, PDF, or text file containing formulas.' });
        return;
      }

      const ai = getGeminiClient();
      const promptText = [
        `Extract all mathematical, scientific, or engineering formulas/theorems from this file${fileName ? ` (${fileName})` : ''}.`,
        'Rules:',
        '- title: concise name of the formula or theorem.',
        '- expression: clean readable ASCII/Unicode equation or expression (e.g., "F = m * a", "E[X] = Sum x_i * P(X=x_i)").',
        '- variables: concise explanation of symbols/units if present.',
        '- notes: conditions, assumptions, or exam tips if present.',
        '- subjectCode / subjectName: if a course is mentioned, include it.',
      ].join('\n');

      const response = await generateWithRetry(ai, {
        contents: { parts: buildPartsFromUpload(promptText, { base64Data, mimeType, textContent }) },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                expression: { type: Type.STRING },
                variables: { type: Type.STRING },
                notes: { type: Type.STRING },
                subjectCode: { type: Type.STRING },
                subjectName: { type: Type.STRING },
              },
              required: ['title', 'expression'],
            },
          },
        },
      });

      const parsed = parseGeminiJson<unknown[]>(response.text, []);
      res.json({ formulas: Array.isArray(parsed) ? parsed : [] });
    } catch (err) {
      const { status, message } = extractReadableError(err);
      res.status(status).json({ error: message });
    }
  });

  // 5. Parse flashcards (Q&A pairs) from lecture slides, photo notes, PDF, or text
  app.post('/api/parse-flashcards', async (req, res) => {
    try {
      const { base64Data, mimeType, textContent, fileName } = req.body as {
        base64Data?: string;
        mimeType?: string;
        textContent?: string;
        fileName?: string;
      };

      if ((!base64Data || !mimeType) && !textContent) {
        res.status(400).json({ error: 'Please upload a photo, PDF, or text file of notes to turn into flashcards.' });
        return;
      }

      const ai = getGeminiClient();
      const promptText = [
        `Generate concise, high-yield university study flashcards (question/concept prompt on front, clear accurate answer on back) from this file${fileName ? ` (${fileName})` : ''}.`,
        'If the file already contains Q&A pairs or definitions, preserve and structure them cleanly. Otherwise synthesize 6-15 key active-recall flashcards covering core concepts, definitions, and theorems in the material.',
      ].join('\n');

      const response = await generateWithRetry(ai, {
        contents: { parts: buildPartsFromUpload(promptText, { base64Data, mimeType, textContent }) },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                front: { type: Type.STRING },
                back: { type: Type.STRING },
                subjectCode: { type: Type.STRING },
                subjectName: { type: Type.STRING },
              },
              required: ['front', 'back'],
            },
          },
        },
      });

      const parsed = parseGeminiJson<unknown[]>(response.text, []);
      res.json({ flashcards: Array.isArray(parsed) ? parsed : [] });
    } catch (err) {
      const { status, message } = extractReadableError(err);
      res.status(status).json({ error: message });
    }
  });

  // 6. Parse lab manual / practical experiment list from photo, PDF, or text
  app.post('/api/parse-labs', async (req, res) => {
    try {
      const { base64Data, mimeType, textContent, fileName } = req.body as {
        base64Data?: string;
        mimeType?: string;
        textContent?: string;
        fileName?: string;
      };

      if ((!base64Data || !mimeType) && !textContent) {
        res.status(400).json({ error: 'Please upload a lab manual image, PDF, or text file.' });
        return;
      }

      const ai = getGeminiClient();
      const promptText = [
        `Extract all practicals / lab experiments from this lab manual or experiment list${fileName ? ` (${fileName})` : ''}.`,
        'Return a JSON array of experiments.',
        'For each experiment provide:',
        '- experimentNumber: integer starting at 1 if numbered, or sequential order.',
        '- title: concise experiment objective/title.',
        '- maxMarks: integer max score if shown (default 10).',
        '- note: brief apparatus/viva or key takeaway summary if useful.',
        '- subjectCode and subjectName if identifiable.',
      ].join('\n');

      const response = await generateWithRetry(ai, {
        contents: { parts: buildPartsFromUpload(promptText, { base64Data, mimeType, textContent }) },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                experimentNumber: { type: Type.INTEGER },
                title: { type: Type.STRING },
                maxMarks: { type: Type.INTEGER },
                note: { type: Type.STRING },
                subjectCode: { type: Type.STRING },
                subjectName: { type: Type.STRING },
              },
              required: ['experimentNumber', 'title'],
            },
          },
        },
      });

      const parsed = parseGeminiJson<unknown[]>(response.text, []);
      res.json({ labs: Array.isArray(parsed) ? parsed : [] });
    } catch (err) {
      const { status, message } = extractReadableError(err);
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TermDesk server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
