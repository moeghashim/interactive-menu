import { loadMenu, type PagesContext } from '../../server/env';
import { bridgeLive } from '../../server/speech';

declare const WebSocketPair: { new (): Record<0 | 1, Parameters<typeof bridgeLive>[0]> };

export async function onRequestGet(context: PagesContext): Promise<Response> {
  if (context.request.headers.get('upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
  const pair = new WebSocketPair();
  const key = context.env.GEMINI_API_KEY;
  if (!key) {
    pair[1].accept();
    pair[1].send(JSON.stringify({ type: 'error', code: 'missing_key', message: 'This menu has no Gemini key yet.' }));
    pair[1].close();
  } else {
    await bridgeLive(pair[1], key, await loadMenu(context));
  }
  return new Response(null, { status: 101, webSocket: pair[0] } as ResponseInit);
}
