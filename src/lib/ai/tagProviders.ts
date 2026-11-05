import { classifyProviderFailure, TagProviderError, type TagFailureCode } from './tagErrors';
import type { AIProvider } from './tagSettings';

export type PreparedTagImage = { data: string; mimeType: 'image/jpeg' };
export { TagProviderError } from './tagErrors';
export type ExternalTagError = TagFailureCode;

export async function requestProviderJSON(params: {
  provider: AIProvider;
  model: string;
  apiKey: string;
  prompt: string;
  images: PreparedTagImage[];
  signal: AbortSignal;
}): Promise<unknown> {
  const { provider, model, apiKey, prompt, images, signal } = params;
  let url: string;
  let headers: Record<string, string>;
  let body: unknown;
  const imageUrl = (image: PreparedTagImage) => `data:${image.mimeType};base64,${image.data}`;
  if (provider === 'openai') {
    url = 'https://api.openai.com/v1/responses';
    headers = { Authorization: `Bearer ${apiKey}` };
    body = {
      model,
      max_output_tokens: 2048,
      input: [
        {
          role: 'user',
          content: [
            { type: 'input_text', text: prompt },
            ...images.map((image) => ({
              type: 'input_image',
              image_url: imageUrl(image),
              detail: 'auto',
            })),
          ],
        },
      ],
    };
  } else if (provider === 'claude') {
    url = 'https://api.anthropic.com/v1/messages';
    headers = { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' };
    body = {
      model,
      max_tokens: 1024,
      messages: [
        {
          role: 'user',
          content: [
            ...images.map((image) => ({
              type: 'image',
              source: { type: 'base64', media_type: image.mimeType, data: image.data },
            })),
            { type: 'text', text: prompt },
          ],
        },
      ],
    };
  } else {
    url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model.replace(/^models\//, ''))}:generateContent`;
    headers = { 'x-goog-api-key': apiKey };
    body = {
      contents: [
        {
          role: 'user',
          parts: [
            { text: prompt },
            ...images.map((image) => ({
              inlineData: { mimeType: image.mimeType, data: image.data },
            })),
          ],
        },
      ],
      generationConfig: { maxOutputTokens: 4096, responseMimeType: 'application/json' },
    };
  }
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new TagProviderError('network');
  }
  if (!response.ok) {
    let errorBody: unknown = null;
    try {
      errorBody = await response.json();
    } catch {
      /* HTTP status still provides a safe diagnosis. */
    }
    throw classifyProviderFailure(response.status, errorBody, response.headers?.get('retry-after'));
  }
  let text: unknown;
  try {
    const result = await response.json();
    if (!result || typeof result !== 'object') throw new TagProviderError('response');
    if (provider === 'openai') {
      if (result.status === 'incomplete')
        throw new TagProviderError(
          result.incomplete_details?.reason === 'content_filter' ? 'refused' : 'truncated'
        );
      if (
        result.output?.some((item: { content?: { type: string }[] }) =>
          item.content?.some((part) => part.type === 'refusal')
        )
      )
        throw new TagProviderError('refused');
      text = result.output
        ?.flatMap(
          (item: { content?: { type: string; text?: string }[] }) =>
            item.content?.filter((part) => part.type === 'output_text').map((part) => part.text) ??
            []
        )
        .join('');
    } else if (provider === 'claude') {
      if (result.stop_reason === 'max_tokens') throw new TagProviderError('truncated');
      if (result.stop_reason === 'refusal') throw new TagProviderError('refused');
      text = result.content
        ?.filter((part: { type: string }) => part.type === 'text')
        .map((part: { text: string }) => part.text)
        .join('');
    } else {
      const candidate = result.candidates?.[0];
      if (candidate?.finishReason === 'MAX_TOKENS') throw new TagProviderError('truncated');
      if (
        result.promptFeedback?.blockReason ||
        [
          'SAFETY',
          'RECITATION',
          'BLOCKLIST',
          'PROHIBITED_CONTENT',
          'SPII',
          'IMAGE_SAFETY',
        ].includes(candidate?.finishReason)
      )
        throw new TagProviderError('refused');
      if (candidate?.finishReason !== 'STOP') throw new TagProviderError('response');
      text = candidate.content?.parts
        ?.filter((part: { thought?: boolean }) => !part.thought)
        .map((part: { text?: string }) => part.text ?? '')
        .join('');
    }
  } catch (error) {
    if (error instanceof TagProviderError) throw error;
    throw new TagProviderError('response');
  }
  if (typeof text !== 'string') throw new TagProviderError('response');
  try {
    return JSON.parse(
      text
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/, '')
    );
  } catch {
    throw new TagProviderError('response');
  }
}

// Compatibility for existing tag generation callers.
export const requestProviderTags = requestProviderJSON;
