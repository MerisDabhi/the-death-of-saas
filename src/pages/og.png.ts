import type { APIRoute } from 'astro';
import { getApps } from '../lib/db';
import { ogPng } from '../lib/og-card';

export const GET: APIRoute = async () => {
  const apps = await getApps();
  const png = await ogPng({
    title: `Who's losing to AI feature creep?`,
    sub: `${apps.length} tools tracked  ·  a running casualty list`,
  });
  return new Response(png, {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=86400',
    },
  });
};
