import { TextImpactStyle } from "../types";

export interface AudioScene {
  prompt: string;
  timestamp: string;
}

async function parseJsonResponse<T>(res: Response): Promise<T> {
  let payload: any = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }

  if (!res.ok) {
    const message =
      (payload && typeof payload.error === "string" && payload.error) ||
      `Erro na requisição (${res.status}).`;
    const err = new Error(message) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }

  return payload as T;
}

export const analyzeAudio = async (
  audioBase64: string,
  mimeType: string,
  count: number = 4
): Promise<AudioScene[]> => {
  const res = await fetch("/api/gemini/analyze-audio", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ audioBase64, mimeType, count }),
  });

  const data = await parseJsonResponse<{ scenes?: AudioScene[] }>(res);
  return Array.isArray(data.scenes) ? data.scenes : [];
};

export const generateImage = async (
  prompt: string,
  aspectRatio: string = "1:1",
  style: string = "REALISTIC",
  overlayText?: string,
  descriptionText?: string,
  textStyle: TextImpactStyle = "BOLD"
): Promise<string> => {
  const res = await fetch("/api/gemini/generate-image", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      prompt,
      aspectRatio,
      style,
      overlayText,
      descriptionText,
      textStyle,
    }),
  });

  const data = await parseJsonResponse<{ imageUrl?: string }>(res);
  if (!data.imageUrl) {
    throw new Error("Falha ao gerar imagem.");
  }
  return data.imageUrl;
};

export const generateVariation = async (
  baseImageB64: string,
  prompt: string,
  newText: string,
  newDescription: string,
  textStyle: TextImpactStyle,
  aspectRatio: string
): Promise<string> => {
  const res = await fetch("/api/gemini/generate-variation", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      baseImageB64,
      prompt,
      newText,
      newDescription,
      textStyle,
      aspectRatio,
    }),
  });

  const data = await parseJsonResponse<{ imageUrl?: string }>(res);
  if (!data.imageUrl) {
    throw new Error("Falha ao gerar variação.");
  }
  return data.imageUrl;
};

export const animateImage = async (
  imageB64: string,
  prompt: string,
  aspectRatio: string
): Promise<string> => {
  const startRes = await fetch("/api/gemini/animate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ imageB64, prompt, aspectRatio }),
  });

  const startData = await parseJsonResponse<{ jobId?: string }>(startRes);
  const jobId = startData.jobId;
  if (!jobId) {
    throw new Error("Não foi possível iniciar a animação.");
  }

  let done = false;
  while (!done) {
    await new Promise((resolve) => setTimeout(resolve, 10000));
    const pollRes = await fetch(`/api/gemini/animate/${encodeURIComponent(jobId)}`);
    const pollData = await parseJsonResponse<{
      done?: boolean;
      ready?: boolean;
      error?: string;
    }>(pollRes);

    if (pollData.done) {
      if (pollData.error) {
        throw new Error(pollData.error);
      }
      done = true;
    }
  }

  const videoRes = await fetch(`/api/gemini/animate/${encodeURIComponent(jobId)}/video`);
  if (!videoRes.ok) {
    let errMessage = `Status HTTP ${videoRes.status}`;
    try {
      const payload = await videoRes.json();
      if (payload?.error) errMessage = payload.error;
    } catch {
      // Keep default HTTP status message
    }
    throw new Error(errMessage);
  }

  const blob = await videoRes.blob();
  return URL.createObjectURL(blob);
};
