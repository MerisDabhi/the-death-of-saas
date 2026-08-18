import type { APIRoute } from 'astro';
import { getApps } from '../lib/db';
import { ogPng } from '../lib/og-card';

export const GET: APIRoute = async () => {
  const apps = await getApps();
  const png = await ogPng({
    title: `Which software did AI make optional?`,
    sub: `${apps.length} tools judged  ·  killed / wounded / survived`,
  });
  return new Response(png, {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=86400',
    },
  });
};
