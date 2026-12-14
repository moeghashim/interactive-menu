import { checkMenuFile, type MenuFile } from '../shared/menuFile';

export interface PagesEnv {
  GEMINI_API_KEY?: string;
  TYPESAFE_API_KEY?: string;
  ASSETS: { fetch(input: string | URL): Promise<Response> };
}

export interface PagesContext {
  request: Request;
  env: PagesEnv;
}

export async function loadMenu({ request, env }: PagesContext): Promise<MenuFile> {
  const response = await env.ASSETS.fetch(new URL('/menu.json', request.url));
  return checkMenuFile((await response.json()) as MenuFile);
}
