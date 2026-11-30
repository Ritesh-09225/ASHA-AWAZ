// Generate PWA icons: teal circle, white mic, Hindi "आ" glyph badge.
// Run: bun run scripts/make-icons.ts
import sharp from 'sharp';
import { mkdirSync } from 'fs';

const svg = (maskable = false) => `
<svg width="512" height="512" xmlns="http://www.w3.org/2000/svg">
  <rect width="512" height="512" fill="#0f766e" ${maskable ? '' : 'rx="96"'}/>
  <g transform="translate(256,238)">
    <rect x="-42" y="-130" width="84" height="170" rx="42" fill="#ffffff"/>
    <path d="M -95 -30 A 95 95 0 0 0 95 -30" stroke="#ffffff" stroke-width="26" fill="none" stroke-linecap="round"/>
    <line x1="0" y1="66" x2="0" y2="128" stroke="#ffffff" stroke-width="26" stroke-linecap="round"/>
    <line x1="-58" y1="132" x2="58" y2="132" stroke="#ffffff" stroke-width="26" stroke-linecap="round"/>
  </g>
  <g stroke="#5eead4" stroke-width="18" fill="none" stroke-linecap="round">
    <path d="M 386 168 q 34 30 0 70"/>
    <path d="M 126 168 q -34 30 0 70"/>
  </g>
  <circle cx="392" cy="392" r="86" fill="#fbbf24"/>
  <text x="392" y="432" font-family="Noto Sans Devanagari, sans-serif" font-size="120" font-weight="700" fill="#78350f" text-anchor="middle">आ</text>
</svg>
`;

mkdirSync('public', { recursive: true });
const base = Buffer.from(svg(false));
const maskable = Buffer.from(svg(true));

await sharp(base).resize(192, 192).png().toFile('public/icon-192.png');
await sharp(base).resize(512, 512).png().toFile('public/icon-512.png');
await sharp(maskable).resize(512, 512).flatten({ background: '#0f766e' }).png().toFile('public/icon-maskable-512.png');
console.log('icons written');
