import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const STYLE_PROMPTS: Record<string, string> = {
  REALISTIC: 'Estilo fotográfico ultra realista, iluminação cinematográfica, resolução 8k, texturas detalhadas, fotografia profissional moderna, foco nítido.',
  COMIC: 'Estilo de arte de história em quadrinhos, cores vibrantes, contornos marcados, composição dinâmica, sombras dramáticas, estética Marvel/DC.',
  CARTOON: 'Estilo animação 3D, inspirado em Pixar/Disney, expressivo, iluminação suave, cores vibrantes, superfícies polidas.',
  CYBERPUNK: 'Estética cyberpunk, luzes neon, atmosfera futurista, cores synthwave, alta tecnologia, ruas chuvosas e melancólicas.',
  OIL_PAINTING: 'Pintura a óleo clássica, pinceladas visíveis, texturas ricas, obra de arte magistral, qualidade de museum, iluminação quente.',
};

const TEXT_IMPACT_PROMPTS: Record<string, string> = {
  NEON: 'O texto deve ser em letreiro neon brilhante, cores vibrantes e pulsantes, estilo futurista.',
  BOLD: 'O texto deve ser em tipografia bold gigante, sem serifa, impacto publicitário massivo, cores contrastantes.',
  GOLD: 'O texto deve ser em letras douradas luxuosas e metálicas, com reflexos de luz premium e elegantes.',
  RETRO: 'O texto deve ter estilo vintage/retro, possivelmente dentro de um selo ou moldura clássica, cores pastéis.',
  GRAFFITI: 'O texto deve ser em estilo grafite urbano, arte de rua, cores vivas e traços dinâmicos.',
  CLEAN: 'O texto deve ser minimalista, elegante, tipografia fina e moderna, integração suave com a cena.',
  GLITCH: "O texto deve ter efeito de erro digital 'glitch', com distorções horizontais, aberração cromática em azul e vermelho, estilo hacker/tech.",
  CHROME: 'O texto deve ser em metal líquido cromado ultra-reflexivo, estilo futurista Y2K, superfície 3D espelhada.',
  FIRE: 'O texto deve ser feito de chamas reais e brasas ardentes, com fumaça subindo e brilho incandescente intenso.',
  CRYSTAL: 'O texto deve ser esculpido em cristal translúcido ou diamante, com refração de luz arco-íris e brilho prismático.',
  HOLOGRAPHIC: 'O texto deve ser uma projeção holográfica flutuante, semi-transparente, com cores irisadas e feixes de laser.',
  ANIME: 'O texto deve ter tipografia estilizada de abertura de anime japonês, com linhas de ação, faíscas de energia e bordas afiadas.',
  MINIMAL_PREMIUM: 'O texto deve ser extremamente minimalista, tipografia sans-serif moderna e fina, cores neutras (branco/preto/cinza), espaçamento generoso, ar de marca de luxo tecnológica.',
  SALES_URGENCY: "O texto deve focar em conversão e urgência, tipografia extra-bold impactante, cores vibrantes como vermelho ou amarelo sobre fundo escuro, estilo de oferta 'call to action'.",
  TRUST_SERIF: 'O texto deve passar confiança e autoridade, tipografia serifada clássica e elegante (estilo Times ou Georgia), cores sóbrias como azul marinho ou bordô.',
  MODERN_MONO: 'O texto deve ter estilo técnico e moderno, tipografia monospace (estilo código), visual limpo, possivelmente com pequenos elementos geométricos ou linhas de dados.',
  BUBBLE_POP: "O texto deve ser amigável e divertido, tipografia arredondada 'bubble', cores pastéis vibrantes, estilo redes sociais e público jovem.",
  LUXURY_ITALIC: 'O texto deve ser em itálico elegante e fluido, tipografia serifada de alta costura, cores metálicas suaves, ar sofisticado e exclusivo.',
  GAMER_TECH: 'O texto deve ter estética gamer/e-sports, tipografia angular e agressiva, brilhos internos, cores ciano ou verde limão, estilo interface de jogo.',
  ORGANIC_HANDWRITTEN: 'O texto deve parecer escrito à mão de forma artística e fluida, estilo caligrafia moderna ou brush script, toque humano e orgânico.',
};

const ALLOWED_ASPECT_RATIOS = new Set(['1:1', '3:4', '4:3', '9:16', '16:9']);
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VIDEO_JOB_TTL_MS = 15 * 60 * 1000;
const MAX_VIDEO_JOBS = 100;

interface VideoJob {
  operation: any;
  createdAt: number;
  errorMessage?: string;
}

const videoJobs = new Map<string, VideoJob>();

function pruneVideoJobs(): void {
  const now = Date.now();
  for (const [id, job] of videoJobs.entries()) {
    if (now - job.createdAt > VIDEO_JOB_TTL_MS) {
      videoJobs.delete(id);
    }
  }
  while (videoJobs.size >= MAX_VIDEO_JOBS) {
    const oldestKey = videoJobs.keys().next().value;
    if (!oldestKey) break;
    videoJobs.delete(oldestKey);
  }
}

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function getApiKey(): string {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'PLACEHOLDER_API_KEY') {
    throw new HttpError(
      500,
      'API_KEY_MISSING: Chave de API não configurada no servidor. Verifique Settings > Secrets.'
    );
  }
  return apiKey;
}

function createAiClient(): GoogleGenAI {
  const apiKey = getApiKey();
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 3): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn();
    } catch (error: any) {
      lastError = error;
      if (error instanceof HttpError && error.status < 500) {
        throw error;
      }
      const errText = `${error?.message || ''} ${error?.status || ''} ${JSON.stringify(error || {})}`;
      const isQuotaError =
        errText.includes('429') || errText.includes('RESOURCE_EXHAUSTED');

      if (isQuotaError && i < maxRetries - 1) {
        const delay = Math.pow(2, i) * 1000 + Math.random() * 1000;
        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }
      throw error;
    }
  }
  throw lastError;
}

function parseDataUrl(input: string, fallbackMime: string): { data: string; mimeType: string } {
  const trimmed = input.trim();
  const match = /^data:([a-zA-Z0-9.+\-]+\/[a-zA-Z0-9.+\-]+);base64,(.+)$/s.exec(trimmed);
  if (match) {
    return { mimeType: match[1].toLowerCase(), data: match[2].trim() };
  }
  return { mimeType: fallbackMime, data: trimmed };
}

function isAllowedGoogleMediaUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'generativelanguage.googleapis.com' ||
      host.endsWith('.googleapis.com') ||
      host.endsWith('.googleusercontent.com')
    );
  } catch {
    return false;
  }
}

function formatErrorResponse(error: unknown): { status: number; message: string } {
  if (error instanceof HttpError) {
    return { status: error.status, message: error.message };
  }
  const errObj = error as any;
  const rawMessage = typeof errObj?.message === 'string' ? errObj.message : 'Erro inesperado.';
  const rawDetails = `${rawMessage} ${errObj?.status || ''} ${errObj?.code || ''}`;

  if (rawDetails.includes('API_KEY_MISSING')) {
    return {
      status: 500,
      message: 'API_KEY_MISSING: Chave de API não configurada no servidor. Verifique Settings > Secrets.',
    };
  }
  if (rawDetails.includes('429') || rawDetails.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Limite de cota excedido. Aguarde um momento ou verifique o plano da sua chave em Settings > Secrets.',
    };
  }
  if (rawDetails.includes('403') || rawDetails.includes('PERMISSION_DENIED') || rawDetails.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'PERMISSION_DENIED: Permissão negada ou chave inválida. Verifique a chave configurada em Settings > Secrets.',
    };
  }
  if (rawDetails.includes('VEO_AUTH_ERROR')) {
    return { status: 404, message: rawMessage };
  }
  const statusCode =
    typeof errObj?.status === 'number' && errObj.status >= 400 && errObj.status < 600
      ? errObj.status
      : 500;
  return { status: statusCode, message: rawMessage };
}

function sendError(res: Response, error: unknown): void {
  const { status, message } = formatErrorResponse(error);
  console.error(`[API Error ${status}]`, message);
  res.status(status).json({ error: message });
}

const app = express();
app.use(express.json({ limit: '50mb' }));

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

// 1. Analyze audio -> scene prompts
app.post('/api/gemini/analyze-audio', async (req: Request, res: Response) => {
  try {
    const body = req.body ?? {};
    const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
    const rawCount = Number(body.count ?? 4);

    if (!audioBase64) {
      throw new HttpError(400, 'Arquivo de áudio ausente.');
    }
    if (!mimeType || !mimeType.startsWith('audio/')) {
      throw new HttpError(400, 'Tipo MIME de áudio inválido.');
    }
    const count = Number.isFinite(rawCount)
      ? Math.max(1, Math.min(60, Math.floor(rawCount)))
      : 4;

    const cleanBase64 = parseDataUrl(audioBase64, mimeType).data;

    const scenes = await withRetry(async () => {
      const ai = createAiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: {
          parts: [
            {
              inlineData: {
                data: cleanBase64,
                mimeType,
              },
            },
            {
              text: `Ouça este áudio. Crie exatamente ${count} cenas distintas e altamente detalhadas para uma IA geradora de imagens. 
            Cada cena deve capturar um momento, humor ou assunto específico no áudio.
            IMPORTANTE: 
            1. As descrições (prompts) DEVEM ser em PORTUGUÊS.
            2. Para cada cena, identifique o momento exato do áudio (formato MM:SS).
            Retorne um array JSON de objetos com "prompt" e "timestamp".`,
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                prompt: { type: Type.STRING },
                timestamp: { type: Type.STRING },
              },
              required: ['prompt', 'timestamp'],
            },
          },
        },
      });

      try {
        const parsed = JSON.parse(response.text || '[]');
        return Array.isArray(parsed) ? parsed : [];
      } catch (parseErr) {
        console.error('Erro no parse JSON da análise de áudio:', parseErr);
        return [];
      }
    });

    res.json({ scenes });
  } catch (error) {
    sendError(res, error);
  }
});

// 2. Generate image
app.post('/api/gemini/generate-image', async (req: Request, res: Response) => {
  try {
    const body = req.body ?? {};
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const aspectRatio =
      typeof body.aspectRatio === 'string' && ALLOWED_ASPECT_RATIOS.has(body.aspectRatio)
        ? body.aspectRatio
        : '1:1';
    const style =
      typeof body.style === 'string' && Object.hasOwn(STYLE_PROMPTS, body.style)
        ? body.style
        : 'REALISTIC';
    const overlayText = typeof body.overlayText === 'string' ? body.overlayText.slice(0, 300) : '';
    const descriptionText =
      typeof body.descriptionText === 'string' ? body.descriptionText.slice(0, 500) : '';
    const textStyle =
      typeof body.textStyle === 'string' && Object.hasOwn(TEXT_IMPACT_PROMPTS, body.textStyle)
        ? body.textStyle
        : 'BOLD';

    if (!prompt) {
      throw new HttpError(400, 'Prompt da cena é obrigatório.');
    }

    const imageUrl = await withRetry(async () => {
      const ai = createAiClient();
      const styleSuffix = STYLE_PROMPTS[style] || STYLE_PROMPTS.REALISTIC;
      let fullPrompt = `${prompt.slice(0, 2000)}. Estilo: ${styleSuffix}`;

      if (overlayText.trim() !== '') {
        const textInstruction = TEXT_IMPACT_PROMPTS[textStyle] || TEXT_IMPACT_PROMPTS.BOLD;
        let textPrompt = `Inclua o título principal "${overlayText.toUpperCase()}" de forma artística e legível.`;
        if (descriptionText.trim() !== '') {
          textPrompt += ` Abaixo do título, inclua a descrição menor "${descriptionText}" com uma fonte complementar e menor, mantendo a hierarquia visual.`;
        }
        fullPrompt += `. IMPORTANTE: ${textPrompt} ${textInstruction}`;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image',
        contents: {
          parts: [{ text: fullPrompt }],
        },
        config: {
          imageConfig: { aspectRatio: aspectRatio as any },
        },
      });

      for (const part of response.candidates?.[0]?.content?.parts || []) {
        if (part.inlineData?.data) {
          const outMime = part.inlineData.mimeType || 'image/png';
          return `data:${outMime};base64,${part.inlineData.data}`;
        }
      }
      throw new HttpError(502, 'Falha ao gerar imagem.');
    });

    res.json({ imageUrl });
  } catch (error) {
    sendError(res, error);
  }
});

// 3. Generate text variation from base image
app.post('/api/gemini/generate-variation', async (req: Request, res: Response) => {
  try {
    const body = req.body ?? {};
    const baseImageB64 = typeof body.baseImageB64 === 'string' ? body.baseImageB64 : '';
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const newText = typeof body.newText === 'string' ? body.newText.trim().slice(0, 300) : '';
    const newDescription =
      typeof body.newDescription === 'string' ? body.newDescription.slice(0, 500) : '';
    const textStyle =
      typeof body.textStyle === 'string' && Object.hasOwn(TEXT_IMPACT_PROMPTS, body.textStyle)
        ? body.textStyle
        : 'BOLD';
    const aspectRatio =
      typeof body.aspectRatio === 'string' && ALLOWED_ASPECT_RATIOS.has(body.aspectRatio)
        ? body.aspectRatio
        : '1:1';

    if (!baseImageB64) {
      throw new HttpError(400, 'Imagem base é obrigatória.');
    }
    if (!newText) {
      throw new HttpError(400, 'Novo texto é obrigatório.');
    }

    const { data: base64Data, mimeType } = parseDataUrl(baseImageB64, 'image/png');
    if (!mimeType.startsWith('image/')) {
      throw new HttpError(400, 'Formato de imagem base inválido.');
    }

    const imageUrl = await withRetry(async () => {
      const ai = createAiClient();
      const textInstruction = TEXT_IMPACT_PROMPTS[textStyle] || TEXT_IMPACT_PROMPTS.BOLD;

      let textPrompt = `altere o título para "${newText.toUpperCase()}"`;
      if (newDescription.trim() !== '') {
        textPrompt += ` e a descrição para "${newDescription}"`;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image',
        contents: {
          parts: [
            {
              inlineData: {
                data: base64Data,
                mimeType,
              },
            },
            {
              text: `Baseado nesta imagem, mantenha a mesma composição e estilo, mas ${textPrompt}. O novo texto deve ser legível e integrado. Instrução de estilo do texto: ${textInstruction}. Contexto original da cena: ${prompt.slice(0, 2000)}`,
            },
          ],
        },
        config: {
          imageConfig: { aspectRatio: aspectRatio as any },
        },
      });

      for (const part of response.candidates?.[0]?.content?.parts || []) {
        if (part.inlineData?.data) {
          const outMime = part.inlineData.mimeType || 'image/png';
          return `data:${outMime};base64,${part.inlineData.data}`;
        }
      }
      throw new HttpError(502, 'Falha ao gerar variação.');
    });

    res.json({ imageUrl });
  } catch (error) {
    sendError(res, error);
  }
});

// 4. Start Veo video animation job
app.post('/api/gemini/animate', async (req: Request, res: Response) => {
  try {
    const body = req.body ?? {};
    const imageB64 = typeof body.imageB64 === 'string' ? body.imageB64 : '';
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 2000) : '';
    const aspectRatio = typeof body.aspectRatio === 'string' ? body.aspectRatio : '16:9';

    if (!imageB64) {
      throw new HttpError(400, 'Imagem é obrigatória para animação.');
    }

    const { data: base64Data, mimeType } = parseDataUrl(imageB64, 'image/png');
    if (!mimeType.startsWith('image/')) {
      throw new HttpError(400, 'Formato de imagem inválido.');
    }

    const validAspectRatio = aspectRatio === '9:16' ? '9:16' : '16:9';
    const ai = createAiClient();

    let operation: any;
    try {
      operation = await ai.models.generateVideos({
        model: 'veo-3.1-fast-generate-preview',
        prompt: `Dê movimento cinematográfico a esta cena em português: ${prompt}. Movimento suave e realista.`,
        image: { imageBytes: base64Data, mimeType },
        config: {
          numberOfVideos: 1,
          resolution: '720p',
          aspectRatio: validAspectRatio as any,
        },
      });
    } catch (err: any) {
      const errStr = `${err?.message || ''} ${JSON.stringify(err || {})}`;
      if (errStr.includes('404') || errStr.includes('Requested entity was not found')) {
        throw new HttpError(
          404,
          'VEO_AUTH_ERROR: Verifique se a chave de API configurada em Settings > Secrets possui faturamento ativo e acesso ao modelo Veo.'
        );
      }
      throw err;
    }

    pruneVideoJobs();
    const jobId = crypto.randomUUID();
    videoJobs.set(jobId, { operation, createdAt: Date.now() });

    res.status(202).json({ jobId });
  } catch (error) {
    sendError(res, error);
  }
});

// 5. Poll Veo video animation job status
app.get('/api/gemini/animate/:jobId', async (req: Request, res: Response) => {
  try {
    const jobId = String(req.params.jobId || '');
    if (!UUID_REGEX.test(jobId)) {
      throw new HttpError(400, 'ID de animação inválido.');
    }

    const job = videoJobs.get(jobId);
    if (!job || Date.now() - job.createdAt > VIDEO_JOB_TTL_MS) {
      videoJobs.delete(jobId);
      throw new HttpError(404, 'Tarefa de animação não encontrada ou expirada.');
    }

    if (!job.operation.done) {
      const ai = createAiClient();
      job.operation = await ai.operations.getVideosOperation({
        operation: job.operation,
      });
    }

    if (!job.operation.done) {
      res.json({ done: false });
      return;
    }

    if (job.operation.error) {
      const errMsg = job.operation.error.message || 'Erro ao gerar vídeo.';
      job.errorMessage = errMsg;
      res.json({ done: true, error: errMsg });
      return;
    }

    const downloadLink = job.operation.response?.generatedVideos?.[0]?.video?.uri;
    if (!downloadLink || !isAllowedGoogleMediaUrl(downloadLink)) {
      res.json({ done: true, error: 'Link do vídeo não disponível.' });
      return;
    }

    res.json({ done: true, ready: true });
  } catch (error) {
    sendError(res, error);
  }
});

// 6. Download generated Veo video through server
app.get('/api/gemini/animate/:jobId/video', async (req: Request, res: Response) => {
  try {
    const jobId = String(req.params.jobId || '');
    if (!UUID_REGEX.test(jobId)) {
      throw new HttpError(400, 'ID de animação inválido.');
    }

    const job = videoJobs.get(jobId);
    if (!job || Date.now() - job.createdAt > VIDEO_JOB_TTL_MS) {
      videoJobs.delete(jobId);
      throw new HttpError(404, 'Tarefa de animação não encontrada ou expirada.');
    }

    if (!job.operation.done) {
      throw new HttpError(409, 'Vídeo ainda está sendo processado.');
    }

    const downloadLink = job.operation.response?.generatedVideos?.[0]?.video?.uri;
    if (!downloadLink || !isAllowedGoogleMediaUrl(downloadLink)) {
      throw new HttpError(502, 'Link do vídeo não disponível.');
    }

    const apiKey = getApiKey();
    const videoRes = await withRetry(async () => {
      const initial = await fetch(downloadLink, {
        headers: { 'x-goog-api-key': apiKey },
        redirect: 'manual',
      });

      if (initial.status >= 300 && initial.status < 400) {
        const location = initial.headers.get('location');
        if (!location) {
          throw new HttpError(502, 'Redirecionamento de vídeo inválido.');
        }
        const resolvedUrl = new URL(location, downloadLink).toString();
        if (!isAllowedGoogleMediaUrl(resolvedUrl)) {
          throw new HttpError(502, 'Redirecionamento de vídeo inválido.');
        }
        const redirected = await fetch(resolvedUrl);
        if (!redirected.ok) {
          throw new Error(`Status HTTP ${redirected.status}`);
        }
        return redirected;
      }

      if (!initial.ok) {
        throw new Error(`Status HTTP ${initial.status}`);
      }
      return initial;
    });

    const contentType = videoRes.headers.get('content-type') || 'video/mp4';
    const buffer = Buffer.from(await videoRes.arrayBuffer());
    res.setHeader('Content-Type', contentType.startsWith('video/') ? contentType : 'video/mp4');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(buffer);
  } catch (error) {
    sendError(res, error);
  }
});

// Unknown API routes return JSON 404
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'Rota de API não encontrada.' });
});

// Express error handler for malformed/oversized JSON bodies
app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  if (req.path.startsWith('/api/')) {
    if (err?.type === 'entity.too.large') {
      res.status(413).json({ error: 'Arquivo muito grande para envio.' });
      return;
    }
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Corpo da requisição JSON inválido.' });
      return;
    }
    sendError(res, err);
    return;
  }
  next(err);
});

async function startServer(): Promise<void> {
  const isProduction = process.env.NODE_ENV === 'production';

  if (isProduction) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`AudioViz AI server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
