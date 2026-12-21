// Renders public/icon.svg into the PNG sizes the PWA manifest needs.
import sharp from 'sharp';
import { readFileSync } from 'node:fs';
const svg = readFileSync('public/icon.svg');
await sharp(svg).resize(192, 192).png().toFile('public/icon-192.png');
await sharp(svg).resize(512, 512).png().toFile('public/icon-512.png');
await sharp(svg).resize(180, 180).png().toFile('public/apple-touch-icon.png');
// Maskable: icon shrunk into the safe zone on a full-bleed background.
const inner = await sharp(svg).resize(400, 400).png().toBuffer();
await sharp({ create: { width: 512, height: 512, channels: 4, background: '#111111' } })
  .composite([{ input: inner, top: 56, left: 56 }]).png().toFile('public/icon-maskable-512.png');
console.log('icons written');
