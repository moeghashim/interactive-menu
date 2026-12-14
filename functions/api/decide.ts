import { decide, type DecideRequest } from '../../server/decide';
import { loadMenu, type PagesContext } from '../../server/env';

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const body = (await context.request.json().catch(() => null)) as DecideRequest | null;
  if (!body || typeof body.delta !== 'string' || !body.state) return Response.json({ error: 'Send delta and state' }, { status: 400 });
  const menu = await loadMenu(context);
  return Response.json(await decide(menu, body, context.env.TYPESAFE_API_KEY));
}
