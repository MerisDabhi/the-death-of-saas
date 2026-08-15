import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import { createElement as h } from 'react';
import fs from 'node:fs';
import path from 'node:path';

const fontDir = path.join(process.cwd(), 'src/assets/og-fonts');
const sansBold = fs.readFileSync(path.join(fontDir, 'Geist-Bold.ttf'));
const monoReg = fs.readFileSync(path.join(fontDir, 'GeistMono-Regular.ttf'));
const monoBold = fs.readFileSync(path.join(fontDir, 'GeistMono-Bold.ttf'));

const VERDICT: Record<string, { bg: string; fg: string }> = {
  KILLED: { bg: '#f44336', fg: '#ffffff' },
  WOUNDED: { bg: '#ffc107', fg: '#111111' },
  SURVIVED: { bg: '#00552e', fg: '#ffffff' },
};

export interface OgOpts {
  title: string;
  verdict?: string | null;
  sub?: string;
}

export async function ogPng({ title, verdict, sub }: OgOpts): Promise<Buffer> {
  const badge =
    verdict && VERDICT[verdict]
      ? h(
          'div',
          {
            style: {
              display: 'flex',
              padding: '10px 26px',
              background: VERDICT[verdict].bg,
              color: VERDICT[verdict].fg,
              fontSize: 30,
              fontWeight: 700,
              letterSpacing: 1,
            },
          },
          verdict
        )
      : null;

  const tree = h(
    'div',
    {
      style: {
        width: 1200,
        height: 630,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        background: '#0f120e',
        padding: 64,
        border: '10px solid #544fc0', // indigo brutalist frame
        fontFamily: 'Geist Mono',
        color: '#ffffff',
      },
    },
    // header
    h(
      'div',
      { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
      h(
        'div',
        { style: { display: 'flex', color: '#8ed6a4', fontSize: 28, fontWeight: 700, letterSpacing: 2 } },
        'THEDEATHOFSAAS //'
      ),
      badge
    ),
    // headline
    h(
      'div',
      { style: { display: 'flex', flexDirection: 'column' } },
      h(
        'div',
        {
          style: {
            display: 'flex',
            fontFamily: 'Geist',
            fontSize: 92,
            fontWeight: 700,
            lineHeight: 0.98,
            letterSpacing: -3,
          },
        },
        title
      ),
      h('div', {
        style: { display: 'flex', width: 240, height: 12, marginTop: 30, background: '#00552e' },
      })
    ),
    // footer
    h(
      'div',
      { style: { display: 'flex', fontSize: 30, color: '#a8ada6', fontWeight: 400, letterSpacing: 1 } },
      sub ?? ''
    )
  );

  const svg = await satori(tree, {
    width: 1200,
    height: 630,
    fonts: [
      { name: 'Geist', data: sansBold, weight: 700, style: 'normal' },
      { name: 'Geist Mono', data: monoReg, weight: 400, style: 'normal' },
      { name: 'Geist Mono', data: monoBold, weight: 700, style: 'normal' },
    ],
  });

  return Buffer.from(new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } }).render().asPng());
}
