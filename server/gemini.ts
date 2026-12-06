import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { AspectRatio, BrandReference, NewsStory, TemplatePreset } from '../src/types/news.ts';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please attach a Gemini API key in Settings > Secrets.'
    );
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

export interface SearchGroundedStory {
  title: string;
  summary: string;
  sourceName: string;
  sourceUrl: string;
  category: string;
  region: string;
  country: string;
  whyAttractive: string;
}

export async function discoverStoriesWithSearchGrounding(
  categories: string[],
  regions: string[],
  language = 'English'
): Promise<SearchGroundedStory[]> {
  const ai = getAiClient();
  const topicList = categories.length ? categories.join(', ') : 'World, Business, Technology, Science, Politics';
  const regionList = regions.length ? regions.join(', ') : 'Global';

  const prompt = `Search for the 6 most significant, breaking, widely-covered international news stories happening right now across these topics: ${topicList} and regions: ${regionList}. Output in ${language}.

CRITICAL RULES:
- Only report real, verified current news events returned by Google Search.
- Never invent traffic numbers, views, clicks, or social media share counts.
- Return a valid JSON array inside a markdown \`\`\`json block with objects containing:
  title (string), summary (2 concise factual sentences), sourceName (string), sourceUrl (exact publisher URL if known), category (one of: World, Business, Technology, Science, Politics, Sports), region (one of: Global, Americas, Europe, Middle East, Asia, Africa), country (string), whyAttractive (1 concise sentence explaining global importance without inventing numbers).`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      tools: [{ googleSearch: {} }],
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  const text = response.text ?? '';
  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const webChunks = chunks
    .map((c) => c.web)
    .filter((w): w is { uri?: string; title?: string } => Boolean(w?.uri));

  const jsonMatch = text.match(/```json\s*([\s\S]*?)```/i) || text.match(/(\[\s*\{[\s\S]*\}\s*\])/);
  if (!jsonMatch) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonMatch[1].trim());
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  const results: SearchGroundedStory[] = [];
  for (let i = 0; i < parsed.length; i++) {
    const item = parsed[i] as Record<string, unknown>;
    const title = String(item.title || '').trim();
    const summary = String(item.summary || '').trim();
    if (!title || !summary) continue;

    let sourceUrl = String(item.sourceUrl || '').trim();
    let sourceName = String(item.sourceName || 'Verified Web Source').trim();
    if (!sourceUrl.startsWith('http') && webChunks[i]?.uri) {
      sourceUrl = webChunks[i].uri!;
      if (webChunks[i].title && sourceName === 'Verified Web Source') {
        sourceName = webChunks[i].title!;
      }
    }
    if (!sourceUrl.startsWith('http') && webChunks[0]?.uri) {
      sourceUrl = webChunks[0].uri!;
    }
    if (!sourceUrl.startsWith('http')) continue;

    results.push({
      title,
      summary,
      sourceName,
      sourceUrl,
      category: String(item.category || 'World'),
      region: String(item.region || 'Global'),
      country: String(item.country || 'Global'),
      whyAttractive: String(
        item.whyAttractive || 'Surfaced in live Google Search breaking news coverage.'
      ),
    });
  }
  return results;
}

export async function enrichStoriesReasoning(
  stories: { id: string; title: string; summary: string; sourceCount: number; ageHours: number; category: string }[]
): Promise<Record<string, string>> {
  if (stories.length === 0) return {};
  const ai = getAiClient();

  const compact = stories.slice(0, 12).map((s) => ({
    id: s.id,
    title: s.title,
    summary: s.summary.slice(0, 220),
    distinctSources: s.sourceCount,
    ageHours: Number(s.ageHours.toFixed(1)),
    category: s.category,
  }));

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `You are a senior international newsroom desk editor for BM NEWS. For each story below, write ONE concise sentence (max 24 words) explaining why it is newsworthy and attractive to a global Facebook audience based ONLY on its real topic, recency, and distinct source count. NEVER invent views, clicks, searches, or social share statistics.\n\nStories:\n${JSON.stringify(compact)}`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            whyAttractive: { type: Type.STRING },
          },
          required: ['id', 'whyAttractive'],
        },
      },
    },
  });

  const map: Record<string, string> = {};
  try {
    const arr = JSON.parse((response.text ?? '[]').trim()) as { id: string; whyAttractive: string }[];
    for (const item of arr) {
      if (item.id && item.whyAttractive) map[item.id] = item.whyAttractive.trim();
    }
  } catch {
    // Non-fatal fallback
  }
  return map;
}

export interface GeneratedPostPayload {
  headline: string;
  subheadline: string;
  summary: string;
  caption: string;
  hashtags: string[];
  visualPrompt: string;
}

export async function generateFacebookPostContent(
  story: Pick<NewsStory, 'title' | 'summary' | 'sourceName' | 'sourceUrl' | 'category' | 'region' | 'publishedAt'>,
  styleRef?: BrandReference | null,
  language = 'English',
  tone = 'authoritative'
): Promise<GeneratedPostPayload> {
  const ai = getAiClient();
  const styleGuide = styleRef
    ? `Reference Visual Style "${styleRef.name}": ${styleRef.extractedPromptBrief}. Palette: primary ${styleRef.primaryColor}, accent ${styleRef.accentColor}, background ${styleRef.backgroundColor}.`
    : 'Signature BM NEWS Midnight Navy (#070D19) and antique gold (#D4AF37) international broadcast aesthetic.';

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `You are the executive social media editor for BM NEWS, a prestigious international news platform.
Create an ORIGINAL Facebook news post package in ${language} with a ${tone} broadcast tone based on the verified source report below.

COPYRIGHT & ACCURACY RULES:
- Summarize and rewrite completely in original BM NEWS journalistic voice. Never copy the original article verbatim.
- Never fabricate statistics, quotes, or traffic numbers not present in the source facts.
- Credit the original publisher clearly at the end of the caption.

Source Report:
- Title: ${story.title}
- Summary: ${story.summary}
- Publisher: ${story.sourceName}
- Category: ${story.category} | Region: ${story.region}
- Published: ${story.publishedAt}

Brand Visual Direction:
${styleGuide}

Return JSON with:
- headline: crisp high-impact graphic card headline (max 11 words)
- subheadline: short supporting deck line for the graphic card (max 16 words)
- summary: neutral 2-sentence newsroom brief
- caption: engaging, well-structured Facebook post description (2-3 short readable paragraphs + discussion prompt + source credit line "Source: ${story.sourceName}")
- hashtags: 5 to 7 relevant hashtags starting with # (always include #BMNews)
- visualPrompt: detailed editorial photography/illustration prompt for an original copyright-safe backdrop graphic matching the brand visual direction, with dark negative space for foreground text and strictly NO text or logos inside the image.`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          headline: { type: Type.STRING },
          subheadline: { type: Type.STRING },
          summary: { type: Type.STRING },
          caption: { type: Type.STRING },
          hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
          visualPrompt: { type: Type.STRING },
        },
        required: ['headline', 'subheadline', 'summary', 'caption', 'hashtags', 'visualPrompt'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as GeneratedPostPayload;
  return {
    headline: (parsed.headline || story.title).trim(),
    subheadline: (parsed.subheadline || '').trim(),
    summary: (parsed.summary || story.summary).trim(),
    caption: (parsed.caption || `${story.title}\n\n${story.summary}\n\nSource: ${story.sourceName}`).trim(),
    hashtags: Array.isArray(parsed.hashtags)
      ? parsed.hashtags.map((h) => (h.startsWith('#') ? h : `#${h}`)).slice(0, 8)
      : ['#BMNews', `#${story.category.replace(/\s+/g, '')}`, '#WorldNews'],
    visualPrompt: (
      parsed.visualPrompt ||
      `Editorial broadcast background representing ${story.category} news in deep midnight navy and muted antique gold lighting, no text.`
    ).trim(),
  };
}

export interface AnalyzedBrandStyle {
  layoutType: TemplatePreset;
  primaryColor: string;
  accentColor: string;
  backgroundColor: string;
  textColor: string;
  typographyStyle: string;
  compositionNotes: string;
  extractedPromptBrief: string;
}

export async function analyzeGraphicReferenceImage(
  base64Data: string,
  mimeType: string,
  referenceName: string
): Promise<AnalyzedBrandStyle> {
  const ai = getAiClient();

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: {
      parts: [
        { inlineData: { mimeType, data: base64Data } },
        {
          text: `You are a broadcast graphic design director analyzing an uploaded visual style reference named "${referenceName}" for BM NEWS.
Extract its reusable visual design system (palette, layout structure, typography mood, spacing/contrast balance) so BM NEWS can generate ORIGINAL graphics inspired by this visual style without copying any copyrighted content or third-party logos.

Return strict JSON:
- layoutType: closest match from ["breaking-wire", "editorial-feature", "broadcast-split", "quote-card"]
- primaryColor: valid 6-digit hex color for structural bar/surface (e.g. #0E1729)
- accentColor: valid 6-digit hex color for highlights/rules/kickers (e.g. #D4AF37)
- backgroundColor: valid 6-digit hex color for main dark or light canvas (e.g. #070D19)
- textColor: valid 6-digit hex color ensuring WCAG AA contrast against backgroundColor (e.g. #F8FAFC)
- typographyStyle: 1-2 sentences describing font weight, serif/sans feel, casing, and hierarchy
- compositionNotes: 2 sentences describing where the headline, media frame, brand bar, and footer sit
- extractedPromptBrief: reusable AI image generation style directive describing lighting, color grading, mood, texture, and negative space (ending with "strictly no embedded text, watermarks, or third-party logos").`,
        },
      ],
    },
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          layoutType: {
            type: Type.STRING,
            enum: ['breaking-wire', 'editorial-feature', 'broadcast-split', 'quote-card'],
          },
          primaryColor: { type: Type.STRING },
          accentColor: { type: Type.STRING },
          backgroundColor: { type: Type.STRING },
          textColor: { type: Type.STRING },
          typographyStyle: { type: Type.STRING },
          compositionNotes: { type: Type.STRING },
          extractedPromptBrief: { type: Type.STRING },
        },
        required: [
          'layoutType',
          'primaryColor',
          'accentColor',
          'backgroundColor',
          'textColor',
          'typographyStyle',
          'compositionNotes',
          'extractedPromptBrief',
        ],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as AnalyzedBrandStyle;
  const safeHex = (val: string, fallback: string) =>
    /^#[0-9a-fA-F]{6}$/.test(val?.trim() || '') ? val.trim().toUpperCase() : fallback;

  return {
    layoutType: (['breaking-wire', 'editorial-feature', 'broadcast-split', 'quote-card'].includes(parsed.layoutType)
      ? parsed.layoutType
      : 'editorial-feature') as TemplatePreset,
    primaryColor: safeHex(parsed.primaryColor, '#0E1729'),
    accentColor: safeHex(parsed.accentColor, '#D4AF37'),
    backgroundColor: safeHex(parsed.backgroundColor, '#070D19'),
    textColor: safeHex(parsed.textColor, '#F8FAFC'),
    typographyStyle: parsed.typographyStyle || 'High-contrast editorial serif headlines with clean sans metadata.',
    compositionNotes: parsed.compositionNotes || 'Balanced lower-third headline framing with dark contrast scrim.',
    extractedPromptBrief:
      parsed.extractedPromptBrief ||
      'Editorial newsroom visual atmosphere, refined lighting, dark negative space for text, strictly no embedded text or logos.',
  };
}

export async function generateEditorialBackdropImage(
  prompt: string,
  aspectRatio: AspectRatio,
  referenceBase64?: { data: string; mimeType: string } | null
): Promise<string> {
  const ai = getAiClient();
  const mappedRatio = aspectRatio === '4:5' ? '3:4' : aspectRatio;

  const parts: Array<{ text: string } | { inlineData: { data: string; mimeType: string } }> = [];
  if (referenceBase64?.data && referenceBase64?.mimeType) {
    parts.push({ inlineData: { data: referenceBase64.data, mimeType: referenceBase64.mimeType } });
    parts.push({
      text: `Create a completely ORIGINAL, copyright-safe editorial news background visual inspired ONLY by the color mood and lighting style of the reference image above. Do NOT copy any text, logos, faces, or specific graphic elements from the reference. Subject & direction: ${prompt}. Strictly no text, letters, numbers, watermarks, or logos anywhere in the image.`,
    });
  } else {
    parts.push({
      text: `${prompt}. High-resolution editorial broadcast news backdrop, subtle dark negative space in the lower half for overlaid typography, strictly no text, letters, numbers, watermarks, or logos.`,
    });
  }

  const response = await ai.models.generateContent({
    model: 'gemini-3.1-flash-lite-image',
    contents: { parts },
    config: {
      imageConfig: { aspectRatio: mappedRatio },
    },
  });

  for (const part of response.candidates?.[0]?.content?.parts ?? []) {
    if (part.inlineData?.data) {
      const mime = part.inlineData.mimeType ?? 'image/png';
      return `data:${mime};base64,${part.inlineData.data}`;
    }
  }
  throw new Error('Image model returned no image data. Please try refining the visual prompt.');
}
