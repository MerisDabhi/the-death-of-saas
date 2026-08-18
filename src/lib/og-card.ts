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
  KILLED: { bg: '#FF4438', fg: '#ffffff' },
  WOUNDED: { bg: '#FFB63D', fg: '#111111' },
  SURVIVED: { bg: '#35D6A4', fg: '#06231a' },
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
        background: '#08090B',
        padding: 64,
        border: '8px solid #E9FF5A', // acid frame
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
        { style: { display: 'flex', color: '#E9FF5A', fontSize: 26, fontWeight: 700, letterSpacing: 2 } },
        'THE DEATH OF SAAS //'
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
        style: { display: 'flex', width: 240, height: 12, marginTop: 30, background: '#E9FF5A' },
      })
    ),
    // footer
    h(
      'div',
      { style: { display: 'flex', fontSize: 30, color: '#98A1AE', fontWeight: 400, letterSpacing: 1 } },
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
