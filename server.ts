import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const DETECTION_SCHEMA = {
  type: 'object',
  properties: {
    detections: {
      type: 'array',
      description: 'List of all visible vehicles detected in the traffic camera frame.',
      items: {
        type: 'object',
        properties: {
          label: {
            type: 'string',
            enum: ['car', 'motorcycle', 'bus', 'truck'],
            description: 'Vehicle category.',
          },
          confidence: {
            type: 'number',
            description: 'Detection confidence score between 0.50 and 0.99.',
          },
          ymin: { type: 'number', description: 'Top edge normalized 0-1000.' },
          xmin: { type: 'number', description: 'Left edge normalized 0-1000.' },
          ymax: { type: 'number', description: 'Bottom edge normalized 0-1000.' },
          xmax: { type: 'number', description: 'Right edge normalized 0-1000.' },
        },
        required: ['label', 'confidence', 'ymin', 'xmin', 'ymax', 'xmax'],
      },
    },
    occupancyPercent: {
      type: 'number',
      description: 'Estimated percentage of drivable road area occupied by vehicles (0-100).',
    },
    congestionLevel: {
      type: 'string',
      enum: ['Low', 'Moderate', 'High'],
      description: 'Overall traffic congestion assessment based on visible density and spacing.',
    },
    summary: {
      type: 'string',
      description: 'Concise 1-2 sentence operator summary describing vehicle mix and lane flow.',
    },
  },
  required: ['detections', 'occupancyPercent', 'congestionLevel', 'summary'],
};

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', hasApiKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  app.post('/api/analyze-frame', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'Frame analysis requires a configured Gemini API key in Settings > Secrets.',
        });
        return;
      }

      const body = req.body as {
        imageBase64?: unknown;
        mimeType?: unknown;
        junctionName?: unknown;
      };

      const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
      const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : 'image/jpeg';
      const junctionName = typeof body.junctionName === 'string' ? body.junctionName.slice(0, 80) : 'Uploaded camera frame';

      if (!imageBase64) {
        res.status(400).json({ error: 'No image data provided.' });
        return;
      }

      if (!ALLOWED_MIME_TYPES.has(mimeType)) {
        res.status(400).json({ error: 'Unsupported image format. Please use JPEG, PNG, or WebP.' });
        return;
      }

      // Strip data URL prefix if client sent one
      const cleanedBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You are a computer vision traffic analyst inspecting municipal camera imagery. Detect every clearly visible road vehicle and classify strictly into car (sedans, SUVs, vans, taxis, hatchbacks), motorcycle (motorbikes, scooters), bus, or truck (commercial lorries, box trucks, pickups). Return accurate normalized bounding boxes in [0, 1000] coordinates (ymin, xmin, ymax, xmax), realistic confidence scores, road occupancy percentage, congestion classification, and a brief factual operator note. Avoid detecting pedestrians or parked bicycles.',
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: cleanedBase64,
          },
          {
            type: 'text',
            text: `Analyze this traffic camera frame from "${junctionName}". Locate all road vehicles with bounding boxes (0-1000 scale), classify each vehicle, estimate road occupancy %, classify congestion level, and summarize lane conditions.`,
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: DETECTION_SCHEMA,
        },
        generation_config: {
          thinking_level: 'low',
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'The vision model returned an empty response.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        detections?: Array<{
          label?: string;
          confidence?: number;
          ymin?: number;
          xmin?: number;
          ymax?: number;
          xmax?: number;
        }>;
        occupancyPercent?: number;
        congestionLevel?: string;
        summary?: string;
      };

      const validLabels = new Set(['car', 'motorcycle', 'bus', 'truck']);
      const detections = (Array.isArray(parsed.detections) ? parsed.detections : [])
        .filter((d) => d && typeof d.ymin === 'number' && typeof d.xmin === 'number' && typeof d.ymax === 'number' && typeof d.xmax === 'number')
        .map((d) => ({
          label: validLabels.has(String(d.label)) ? String(d.label) : 'car',
          confidence: Math.min(0.99, Math.max(0.4, Number(d.confidence ?? 0.78))),
          ymin: Math.min(1000, Math.max(0, Number(d.ymin))),
          xmin: Math.min(1000, Math.max(0, Number(d.xmin))),
          ymax: Math.min(1000, Math.max(0, Number(d.ymax))),
          xmax: Math.min(1000, Math.max(0, Number(d.xmax))),
        }))
        .filter((d) => d.ymax > d.ymin && d.xmax > d.xmin);

      const occupancyPercent = Math.min(100, Math.max(0, Math.round(Number(parsed.occupancyPercent ?? 0))));
      const congestionLevel =
        parsed.congestionLevel === 'High' || parsed.congestionLevel === 'Moderate' || parsed.congestionLevel === 'Low'
          ? parsed.congestionLevel
          : occupancyPercent >= 65
            ? 'High'
            : occupancyPercent >= 35
              ? 'Moderate'
              : 'Low';

      res.json({
        detections,
        occupancyPercent,
        congestionLevel,
        summary: typeof parsed.summary === 'string' ? parsed.summary : 'Frame inspection completed.',
        analyzedAt: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unexpected server error while analyzing frame.';
      console.error('Error in /api/analyze-frame:', message);
      res.status(500).json({ error: message });
    }
  });

  if (isProduction) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TrafficVision server running on http://0.0.0.0:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
