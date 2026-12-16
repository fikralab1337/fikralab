import { GoogleGenAI, Type } from '@google/genai';

export type PdfAiAction = 'summarize' | 'translate' | 'ocr';

export interface PdfAiRequest {
  action: PdfAiAction;
  text?: string;
  pages?: string[];
  targetLanguage?: string;
  summaryStyle?: 'concise' | 'detailed' | 'bullets';
  images?: Array<{ pageIndex: number; base64Png: string }>;
}

export interface PdfAiResponse {
  ok: boolean;
  summary?: string;
  translatedPages?: string[];
  ocrPages?: Array<{ pageIndex: number; text: string }>;
  errorCode?: string;
  error?: string;
}

const PRIMARY_GEMINI_MODEL = 'gemini-4-hydrogen';
const FALLBACK_GEMINI_MODEL = 'gemini-3.5-flash-lite';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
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

async function generateWithFallback(
  ai: GoogleGenAI,
  request: Omit<Parameters<GoogleGenAI['models']['generateContent']>[0], 'model'>
) {
  try {
    return await ai.models.generateContent({
      model: PRIMARY_GEMINI_MODEL,
      ...request,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('429')) {
      return await ai.models.generateContent({
        model: FALLBACK_GEMINI_MODEL,
        ...request,
      });
    }
    throw err;
  }
}

export async function processPdfAiTask(body: PdfAiRequest): Promise<PdfAiResponse> {
  const ai = getGeminiClient();
  if (!ai) {
    return {
      ok: false,
      errorCode: 'AI_UNAVAILABLE',
      error: 'Gemini API key is not configured on this server.',
    };
  }

  try {
    if (body.action === 'summarize') {
      const rawText = typeof body.text === 'string' ? body.text.trim() : '';
      if (!rawText) {
        return { ok: false, error: 'No readable PDF text provided to summarize.' };
      }
      const clipped = rawText.slice(0, 60000);
      const style = body.summaryStyle || 'concise';
      const outputLang = (body.targetLanguage || 'English').slice(0, 48);

      const styleInstruction =
        style === 'bullets'
          ? 'Provide 6-10 crisp bullet points grouped by topic plus a 1-sentence bottom line.'
          : style === 'detailed'
            ? 'Provide an Executive Overview, Key Findings & Arguments, Important Figures/Dates, and Actionable Conclusions.'
            : 'Provide a crisp 1-paragraph overview followed by 4-6 essential bullet takeaways.';

      const response = await generateWithFallback(ai, {
        contents: `You are an expert document analyst. Summarize the following PDF document in ${outputLang}.
${styleInstruction}
Use clean Markdown headings and bullet points. Preserve exact numbers, dates, and proper nouns from the source text.

DOCUMENT TEXT:
${clipped}`,
      });

      const summary = (response.text || '').trim();
      if (!summary) {
        return { ok: false, error: 'AI returned an empty summary.' };
      }
      return { ok: true, summary };
    }

    if (body.action === 'translate') {
      const pages = Array.isArray(body.pages)
        ? body.pages
            .filter((p): p is string => typeof p === 'string')
            .slice(0, 25)
            .map((p) => p.slice(0, 8000))
        : [];
      if (pages.length === 0 || pages.every((p) => !p.trim())) {
        return { ok: false, error: 'No readable PDF pages provided to translate.' };
      }
      const targetLanguage = (body.targetLanguage || 'English').slice(0, 48);

      const response = await generateWithFallback(ai, {
        contents: `Translate every element of this PDF pages array naturally and accurately into ${targetLanguage}.
Preserve paragraph breaks, bullet lists, headings, numbers, and formatting. Do not omit or merge pages; return an array with the exact same length (${pages.length}).

PAGES JSON:
${JSON.stringify(pages)}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              translatedPages: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['translatedPages'],
          },
        },
      });

      const parsed = JSON.parse((response.text || '{}').trim()) as {
        translatedPages?: unknown;
      };
      if (!Array.isArray(parsed.translatedPages)) {
        return { ok: false, error: 'Translation response format was invalid.' };
      }
      const translatedPages = pages.map((orig, idx) => {
        const candidate = parsed.translatedPages && (parsed.translatedPages as unknown[])[idx];
        return typeof candidate === 'string' && candidate.trim() ? candidate.trim() : orig;
      });
      return { ok: true, translatedPages };
    }

    if (body.action === 'ocr') {
      const images = Array.isArray(body.images)
        ? body.images
            .filter(
              (img) =>
                img &&
                typeof img.pageIndex === 'number' &&
                Number.isInteger(img.pageIndex) &&
                typeof img.base64Png === 'string' &&
                img.base64Png.length > 32 &&
                img.base64Png.length < 2_500_000
            )
            .slice(0, 8)
        : [];

      if (images.length === 0) {
        return { ok: false, error: 'No valid scanned PDF page images provided for OCR.' };
      }

      const ocrPages: Array<{ pageIndex: number; text: string }> = [];
      for (const item of images) {
        const cleanBase64 = item.base64Png.replace(/^data:image\/[a-z]+;base64,/i, '');
        const response = await generateWithFallback(ai, {
          contents: [
            {
              inlineData: {
                mimeType: 'image/png',
                data: cleanBase64,
              },
            },
            'Perform accurate OCR on this scanned document page. Extract all visible text in reading order, preserving headings, paragraphs, numbers, and tables cleanly. Support English, French, Spanish, Arabic, and mixed scripts. Return only the extracted text.',
          ],
        });
        ocrPages.push({
          pageIndex: item.pageIndex,
          text: (response.text || '').trim(),
        });
      }
      return { ok: true, ocrPages };
    }

    return { ok: false, error: 'Unsupported PDF AI action.' };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'PDF AI service encountered an error.';
    const friendly =
      rawMsg.includes('503') || rawMsg.includes('UNAVAILABLE')
        ? 'AI model is temporarily busy. Please try again in a moment.'
        : rawMsg;
    return {
      ok: false,
      errorCode: 'AI_UNAVAILABLE',
      error: friendly,
    };
  }
}
