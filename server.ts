import express from 'express';
import fs from 'fs';
import path from 'path';
import cors from 'cors';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import { handleWorkerRequest } from './cloudflare/src/index';
import type { Env } from './cloudflare/src/types';
import { createD1SqliteDatabase, type SqlJsD1Database } from './cloudflare/test/d1SqliteAdapter';
import { MemoryOrDiskR2Bucket } from './cloudflare/test/r2MemoryAdapter';

dotenv.config();

export const app = express();
const PORT = Number(process.env.PORT) || 3000;

const DATA_DIR = path.join(process.cwd(), '.data');
const D1_SQLITE_FILE = path.join(DATA_DIR, 'classy_d1_dev.sqlite');
const R2_DISK_DIR = path.join(DATA_DIR, 'r2_dev_bucket');

let devD1Promise: Promise<SqlJsD1Database> | null = null;
let devR2Bucket: MemoryOrDiskR2Bucket | null = null;

async function getDevD1(): Promise<SqlJsD1Database> {
  if (!devD1Promise) {
    devD1Promise = (async () => {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const migrationPath = path.join(
        process.cwd(),
        'cloudflare',
        'migrations',
        '0001_clean_schema.sql'
      );
      const migrationSql = fs.readFileSync(migrationPath, 'utf-8');
      const initialBytes = fs.existsSync(D1_SQLITE_FILE)
        ? new Uint8Array(fs.readFileSync(D1_SQLITE_FILE))
        : undefined;
      return createD1SqliteDatabase(migrationSql, {
        initialBytes,
        onPersist: (bytes) => {
          try {
            fs.mkdirSync(DATA_DIR, { recursive: true });
            fs.writeFileSync(D1_SQLITE_FILE, bytes);
          } catch {}
        },
      });
    })();
  }
  return devD1Promise;
}

function getDevR2(): MemoryOrDiskR2Bucket {
  if (!devR2Bucket) {
    devR2Bucket = new MemoryOrDiskR2Bucket({ diskDir: R2_DISK_DIR });
  }
  return devR2Bucket;
}

function buildDevWorkerEnv(db: SqlJsD1Database): Env {
  return {
    DB: db,
    // Workers AI is not available in the local dev server; the assistant routes
    // report it as unavailable instead of crashing.
    AI: {
      run: async () => {
        throw new Error('Workers AI binding is not available in the local dev server');
      },
    },
    BUCKET: getDevR2(),
    APP_VERSION: '2.2.0',
    BACKUP_SCHEMA_VERSION: '1.0',
    GOOGLE_DRIVE_FOLDER_NAME: process.env.GOOGLE_DRIVE_FOLDER_NAME || 'Classy Backups',
    DEFAULT_BACKUP_RETENTION: process.env.DEFAULT_BACKUP_RETENTION || '30',
    ALLOWED_ORIGINS:
      process.env.ALLOWED_ORIGINS ||
      'https://localhost,capacitor://localhost,http://localhost:3000,http://localhost:5173,http://127.0.0.1:3000',
    JWT_HMAC_SECRET: process.env.JWT_HMAC_SECRET || '',
    DRIVE_TOKEN_ENCRYPTION_KEY: process.env.DRIVE_TOKEN_ENCRYPTION_KEY || '',
    BACKUP_KEK_MASTER_SECRET: process.env.BACKUP_KEK_MASTER_SECRET || '',
    GOOGLE_OAUTH_CLIENT_ID: process.env.GOOGLE_OAUTH_CLIENT_ID || '',
    GOOGLE_OAUTH_CLIENT_SECRET: process.env.GOOGLE_OAUTH_CLIENT_SECRET || '',
    GOOGLE_OAUTH_REDIRECT_URI: process.env.GOOGLE_OAUTH_REDIRECT_URI || '',
    GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
  };
}

app.use(
  cors({
    origin: true,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'HEAD', 'PATCH'],
    allowedHeaders: [
      'Origin',
      'X-Requested-With',
      'Content-Type',
      'Accept',
      'Authorization',
      'x-auth-token',
      'x-drive-access-token',
      'Cache-Control',
      'Pragma',
      'Expires',
    ],
  })
);
app.options('*', cors());

// Raw binary body support for R2 upload PUT endpoint
app.use('/api/files/uploads', express.raw({ type: '*/*', limit: '25mb' }));

app.use(
  express.json({
    limit: '50mb',
    verify: (req: any, _res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(
  express.urlencoded({
    extended: true,
    limit: '50mb',
    verify: (req: any, _res, buf) => {
      if (!req.rawBody) req.rawBody = buf;
    },
  })
);

// ---------------------------------------------------------------------------
// Gemini AI SDK Endpoints (Preserved server-side AI teacher assistants)
// ---------------------------------------------------------------------------
const AI_MODELS_CASCADE = ['gemini-3.8-flash', 'gemini-3.7-flash'];
let aiClient: GoogleGenAI | null = null;
function getGenAI(): GoogleGenAI | null {
  if (!aiClient && process.env.GEMINI_API_KEY) {
    aiClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

async function safeGenerateContent(
  ai: GoogleGenAI,
  params: { contents: string | any; config?: any }
): Promise<string | null> {
  for (const model of AI_MODELS_CASCADE) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: params.contents,
        config: params.config,
      });
      if (response && response.text) return response.text;
    } catch {
      continue;
    }
  }
  return null;
}

app.post('/api/ai/lesson-plan', async (req, res) => {
  const { topic, subject, gradeLevel, duration = '45 mins', objectives } = req.body || {};
  const ai = getGenAI();
  const fallbackPlan = `# خطة درس: ${topic || 'المفاهيم الأساسية'}\n**المادة:** ${subject || 'عام'} | **الصف:** ${gradeLevel || 'المرحلة الدراسية'} | **المدة:** ${duration}\n\n## 🎯 الأهداف التعليمية\n- فهم الطالب للمفاهيم الأساسية لـ ${topic || 'موضوع الدرس'}.\n- تطبيق 3 أمثلة عملية وتمارين تفاعلية.\n- تقييم استيعاب الطلاب ومتابعة الأداء.`;
  if (!ai) return res.json({ plan: fallbackPlan });
  try {
    const prompt = `You are a master educator. Create a detailed, highly practical lesson plan in Arabic.\nSubject: ${subject}\nGrade Level: ${gradeLevel}\nTopic: ${topic}\nDuration: ${duration}\nGoals: ${objectives || 'Interactive activity'}`;
    const text = await safeGenerateContent(ai, { contents: prompt });
    return res.json({ plan: text || fallbackPlan });
  } catch {
    return res.json({ plan: fallbackPlan });
  }
});

app.post('/api/ai/parent-message', async (req, res) => {
  const { studentName, parentName, reason, tone = 'professional & warm', details, teacherName = 'المعلم' } =
    req.body || {};
  const ai = getGenAI();
  const fallbackSubject = `تقرير متابعة بخصوص الطالب/ة ${studentName || 'المحترم/ة'}`;
  const fallbackBody = `السلام عليكم ورحمة الله وبركاته ولي أمر الطالب/ة ${studentName || 'المحترم/ة'}،\n\nنود إحاطتكم علماً بمتابعة أداء الطالب/ة في الحصص الدراسية.\n${details ? `ملاحظات: ${details}\n` : ''}\nمع أطيب التحيات،\n${teacherName}`;
  if (!ai) return res.json({ subject: fallbackSubject, message: fallbackBody });
  try {
    const prompt = `Draft parent message JSON {"subject": string, "message": string} in Arabic.\nTeacher: ${teacherName}\nStudent: ${studentName}\nParent: ${parentName || 'ولي الأمر'}\nReason: ${reason}\nTone: ${tone}\nDetails: ${details || ''}`;
    const text = await safeGenerateContent(ai, {
      contents: prompt,
      config: { responseMimeType: 'application/json' },
    });
    if (text) {
      try {
        return res.json(JSON.parse(text));
      } catch {}
    }
    return res.json({ subject: fallbackSubject, message: text || fallbackBody });
  } catch {
    return res.json({ subject: fallbackSubject, message: fallbackBody });
  }
});

async function handleQuizRequest(req: express.Request, res: express.Response) {
  const { topic, subject, gradeLevel, questionCount = 4, difficulty = 'Medium' } = req.body || {};
  const ai = getGenAI();
  const fallbackQuestions = [
    {
      id: 'q1',
      question: `ما هو المفهوم الأساسي المرتبط بـ (${topic || 'هذا الموضوع'})؟`,
      options: ['مفهوم رئيسي محوري', 'عامل ثانوي غير مباشر', 'حالة شاذة مؤقتة', 'معلومة غير مرتبطة'],
      correctAnswer: 'مفهوم رئيسي محوري',
      explanation: 'هذا هو الأساس الذي ينبني عليه الدرس.',
    },
  ];
  if (!ai) return res.json({ questions: fallbackQuestions });
  try {
    const prompt = `Generate a ${questionCount}-question multiple-choice quiz JSON array in Arabic on Subject: ${subject}, Grade: ${gradeLevel}, Topic: ${topic}, Difficulty: ${difficulty}.`;
    const text = await safeGenerateContent(ai, {
      contents: prompt,
      config: { responseMimeType: 'application/json' },
    });
    if (text) {
      try {
        const parsed = JSON.parse(text);
        return res.json({ questions: Array.isArray(parsed) ? parsed : parsed.questions || fallbackQuestions });
      } catch {}
    }
    return res.json({ questions: fallbackQuestions });
  } catch {
    return res.json({ questions: fallbackQuestions });
  }
}
app.post('/api/ai/quiz-generator', handleQuizRequest);
app.post('/api/ai/quiz', handleQuizRequest);

app.post('/api/ai/attendance-insights', async (req, res) => {
  const { attendanceSummary = [], teacherSubject = 'عام', teacherName = 'المعلم' } = req.body || {};
  const ai = getGenAI();
  const fallback = {
    overallHealthScore: 95,
    headline: 'استقرار عام في حضور الطلاب',
    summary: 'يوصى بمتابعة الطلاب المتغيبين للحفاظ على استمرارية التحصيل الأكاديمي.',
    attentionNeededStudents: [],
    positiveNotes: 'معظم الطلاب يحافظون على حضور منتظم.',
    generatedAt: new Date().toISOString(),
  };
  if (!ai || attendanceSummary.length === 0) return res.json(fallback);
  try {
    const prompt = `Analyze attendance JSON in Arabic for ${teacherName} (${teacherSubject}): ${JSON.stringify(
      attendanceSummary.slice(0, 30)
    )}`;
    const text = await safeGenerateContent(ai, {
      contents: prompt,
      config: { responseMimeType: 'application/json' },
    });
    if (text) {
      try {
        return res.json(JSON.parse(text));
      } catch {}
    }
    return res.json(fallback);
  } catch {
    return res.json(fallback);
  }
});

async function handleStudentRemarkRequest(req: express.Request, res: express.Response) {
  const { studentName, subject, gradeAverage, attendanceRate } = req.body || {};
  const ai = getGenAI();
  const fallbackRemark = {
    remark: `${studentName || 'الطالب'} أظهر التزاماً واجتهاداً ملحوظاً في مادة ${subject || 'الدراسية'}. بمعدل ${gradeAverage || '88%'} وحضور ${attendanceRate || '95%'}.`,
    actionPlan: ['المشاركة المستمرة في الأنشطة', 'المراجعة الأسبوعية للمفاهيم'],
  };
  if (!ai) return res.json(fallbackRemark);
  try {
    const prompt = `Generate Arabic report card JSON {"remark": string, "actionPlan": string[]} for Student: ${studentName}, Subject: ${subject}, Grade: ${gradeAverage}, Attendance: ${attendanceRate}`;
    const text = await safeGenerateContent(ai, {
      contents: prompt,
      config: { responseMimeType: 'application/json' },
    });
    if (text) {
      try {
        return res.json(JSON.parse(text));
      } catch {}
    }
    return res.json(fallbackRemark);
  } catch {
    return res.json(fallbackRemark);
  }
}
app.post('/api/ai/student-remark', handleStudentRemarkRequest);
app.post('/api/ai/report', handleStudentRemarkRequest);

async function handleCopilotRequest(req: express.Request, res: express.Response) {
  const { prompt, context } = req.body || {};
  const ai = getGenAI();
  const fallbackResponse = {
    response: '1. تقسيم الأنشطة إلى مراحل واضحة.\n2. تشجيع المشاركة التفاعلية.\n3. متابعة الواجبات بشكل مستمر.',
  };
  if (!ai) return res.json(fallbackResponse);
  try {
    const text = await safeGenerateContent(ai, {
      contents: `${context ? `Context: ${context}\n` : ''}Question: ${prompt}`,
      config: { systemInstruction: 'You are an expert K-12 educator assisting a teacher in Arabic.' },
    });
    return res.json({ response: text || fallbackResponse.response });
  } catch {
    return res.json(fallbackResponse);
  }
}
app.post('/api/ai/copilot', handleCopilotRequest);
app.post('/api/ai/homework-help', handleCopilotRequest);

// ---------------------------------------------------------------------------
// Forward all Worker API routes (/api/health, /api/auth/*, /api/sync/*, /api/files/*, /api/drive/*, /api/teacher/settings)
// directly to Cloudflare Worker Router backed by persistent local D1 SQLite & R2 FS Adapter
// ---------------------------------------------------------------------------
app.all('/api/*', async (req, res, next) => {
  try {
    const db = await getDevD1();
    const env = buildDevWorkerEnv(db);
    const protocol = req.protocol || 'http';
    const host = req.get('host') || `127.0.0.1:${PORT}`;
    const targetUrl = `${protocol}://${host}${req.originalUrl}`;

    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (v === undefined) continue;
      if (Array.isArray(v)) headers.set(k, v.join(', '));
      else headers.set(k, String(v));
    }

    const method = req.method.toUpperCase();
    let body: BodyInit | undefined = undefined;
    if (method !== 'GET' && method !== 'HEAD') {
      if (Buffer.isBuffer(req.body)) {
        body = new Uint8Array(req.body);
      } else if ((req as any).rawBody && Buffer.isBuffer((req as any).rawBody)) {
        body = new Uint8Array((req as any).rawBody);
      } else if (req.body && typeof req.body === 'object' && Object.keys(req.body).length > 0) {
        body = JSON.stringify(req.body);
      }
    }

    const workerReq = new Request(targetUrl, {
      method,
      headers,
      body,
    });

    const workerRes = await handleWorkerRequest(workerReq, env);
    res.status(workerRes.status);
    workerRes.headers.forEach((val, key) => {
      if (key.toLowerCase() === 'transfer-encoding') return;
      res.setHeader(key, val);
    });

    const buf = Buffer.from(await workerRes.arrayBuffer());
    return res.send(buf);
  } catch (err) {
    return next(err);
  }
});

// Vite Middleware for Development & Production Static Handling
export async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Classy dev server (Worker D1 + R2 + Vite) running on http://0.0.0.0:${PORT}`);
  });
}

if (process.env.CLASSY_DISABLE_AUTO_LISTEN !== '1') {
  startServer();
}
