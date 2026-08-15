import type { APIRoute } from 'astro';
import { getApps } from '../../lib/db';
import { ogPng } from '../../lib/og-card';
import type { App } from '../../data/apps';

export async function getStaticPaths() {
  const apps = await getApps();
  return apps.map((app) => ({ params: { slug: app.slug }, props: { app } }));
}

export const GET: APIRoute = async ({ props }) => {
  const app = (props as { app: App }).app;
  const png = await ogPng({
    title: `Can AI kill ${app.name}?`,
    verdict: app.verdict,
    sub: `${app.category}  ·  $${app.price}/mo  ·  threatened by ${app.company}`,
  });
  return new Response(png, {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
};
