import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY_MISSING');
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

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/analyze-dfd', async (req: Request, res: Response) => {
    try {
      const { imageBase64, mimeType } = req.body as {
        imageBase64?: string;
        mimeType?: string;
      };

      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({
          error: 'MISSING_IMAGE',
          message: 'يرجى إرفاق صورة مخطط DFD صالحة للتحليل.',
        });
        return;
      }

      const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, '');
      const validMime = mimeType && mimeType.startsWith('image/') ? mimeType : 'image/png';

      const ai = getGeminiClient();

      const prompt = [
        'أنت محلل نظم هندسي متخصص في استخراج عناصر مخططات تدفق البيانات (DFD - Gane & Sarson) بدقة متناهية ودون حذف أو اختصار أي عنصر أو نص.',
        'قم بتحليل الصورة المرفقة واستخراج جميع البيانات التالية حرفياً كما وردت في الصورة:',
        '1. عنوان المخطط (title) والعنوان الفرعي (subtitle).',
        '2. جميع العمليات المركزية (processes) برقمها (code مثل 1.0, 2.0 ...) واسمها الكامل.',
        '3. جميع مخازن البيانات (dataStores) برمزها (code مثل D1, D2 ...) واسمها الكامل.',
        '4. جميع الكيانات الخارجية (externalEntities) باسمها العربي والترجمة الإنجليزية إن وجدت (subtitle).',
        '5. جميع تدفقات البيانات (flows) مع تحديد: معرف فريد، معرف المصدر الدقيق (sourceId)، معرف الوجهة الدقيق (targetId)، النص المكتوب على السهم كاملاً دون اختصار (label)، ونوع التدفق: "direct" للأسهم المتصلة المباشرة أو "reference" للأسهم المتقطعة المرجعية.',
        'تأكد من مطابقة sourceId و targetId تماماً لمعرفات العناصر المستخرجة، وتأكد من تتبع اتجاه السهم بدقة من المصدر إلى رأس السهم.',
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: validMime,
                data: cleanBase64,
              },
            },
            { text: prompt },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: 'Main diagram title' },
              subtitle: { type: Type.STRING, description: 'Diagram subtitle or scope' },
              processes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    code: { type: Type.STRING },
                    title: { type: Type.STRING },
                  },
                  required: ['id', 'code', 'title'],
                },
              },
              dataStores: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    code: { type: Type.STRING },
                    title: { type: Type.STRING },
                  },
                  required: ['id', 'code', 'title'],
                },
              },
              externalEntities: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    title: { type: Type.STRING },
                    subtitle: { type: Type.STRING },
                  },
                  required: ['id', 'title'],
                },
              },
              flows: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    sourceId: { type: Type.STRING },
                    targetId: { type: Type.STRING },
                    label: { type: Type.STRING },
                    flowType: { type: Type.STRING, description: 'Either "direct" or "reference"' },
                  },
                  required: ['id', 'sourceId', 'targetId', 'label', 'flowType'],
                },
              },
            },
            required: ['title', 'processes', 'dataStores', 'externalEntities', 'flows'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({
          error: 'EMPTY_RESPONSE',
          message: 'لم يرجع نموذج التحليل بيانات صالحة من الصورة.',
        });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json({ diagram: parsed });
    } catch (err: unknown) {
      const errorObj = err as { status?: number; message?: string };
      const message = errorObj?.message ?? 'حدث خطأ أثناء تحليل الصورة.';
      if (message === 'GEMINI_API_KEY_MISSING') {
        res.status(500).json({
          error: 'GEMINI_API_KEY_MISSING',
          message: 'مفتاح GEMINI_API_KEY غير مضبوط في إعدادات الخادم (Settings > Secrets).',
        });
        return;
      }
      const status = typeof errorObj?.status === 'number' ? errorObj.status : 500;
      res.status(status).json({
        error: 'ANALYZE_FAILED',
        message: `تعذر تحليل صورة المخطط عبر الخادم: ${message}`,
      });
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
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DFD Engineering Studio server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
