import type { PagesContext } from '../../server/env';
import { speak } from '../../server/speech';

export async function onRequestPost({ request, env }: PagesContext): Promise<Response> {
  const { text, voiceName, ttsStyle } = (await request.json().catch(() => ({}))) as {
    text?: string;
    voiceName?: string;
    ttsStyle?: string;
  };
  if (!text?.trim() || text.length > 600) return Response.json({ error: 'Send up to 600 characters of text' }, { status: 400 });
  if (!env.GEMINI_API_KEY) return Response.json({ error: 'No GEMINI_API_KEY configured for Gemini TTS' }, { status: 400 });
  try {
    const audio = await speak(env.GEMINI_API_KEY, text.trim(), voiceName || 'Kore', ttsStyle?.trim() || 'Speak naturally and warmly');
    return new Response(audio, { headers: { 'content-type': 'audio/wav', 'cache-control': 'public, max-age=86400' } });
  } catch (error) {
    const message = (error as Error).message;
    return Response.json({ error: message, quotaExceeded: message.includes('429') }, { status: message.includes('429') ? 429 : 502 });
  }
}
