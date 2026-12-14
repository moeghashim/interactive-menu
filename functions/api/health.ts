import type { PagesContext } from '../../server/env';
import { liveModel } from '../../server/speech';

export function onRequestGet({ env }: PagesContext): Response {
  return Response.json({
    ok: true,
    hasEnvKey: Boolean(env.TYPESAFE_API_KEY),
    hasGeminiKey: Boolean(env.GEMINI_API_KEY),
    sttModel: liveModel,
    model: env.TYPESAFE_API_KEY ? 'jev-latest' : 'local-menu-matching',
  });
}
