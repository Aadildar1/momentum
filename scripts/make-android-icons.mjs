// Android launcher icons + splash screens from public/icon.svg.
import sharp from 'sharp';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
const res = 'android/app/src/main/res';
const full = readFileSync('public/icon.svg');
// Foreground for adaptive icons: the symbol only (no black disc), on transparent.
const fg = Buffer.from(readFileSync('public/icon.svg', 'utf8').replace(/<rect[^>]*\/>/, ''));
const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [d, s] of Object.entries(dens)) {
  const dir = `${res}/mipmap-${d}`;
  await sharp(full).resize(48 * s, 48 * s).png().toFile(`${dir}/ic_launcher.png`);
  await sharp(full).resize(48 * s, 48 * s).png().toFile(`${dir}/ic_launcher_round.png`);
  const size = 108 * s;
  const inner = Math.round(size * 0.62);
  const sym = await sharp(fg).resize(inner, inner).png().toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: sym, top: Math.round((size - inner) / 2), left: Math.round((size - inner) / 2) }])
    .png().toFile(`${dir}/ic_launcher_foreground.png`);
}
writeFileSync(`${res}/values/ic_launcher_background.xml`, '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#111111</color>\n</resources>\n');
for (const dir of readdirSync(res).filter((d) => d.startsWith('drawable'))) {
  const f = `${res}/${dir}/splash.png`;
  let meta;
  try { meta = await sharp(f).metadata(); } catch { continue; }
  const s = Math.round(Math.min(meta.width, meta.height) * 0.22);
  const logo = await sharp(full).resize(s, s).png().toBuffer();
  const out = await sharp({ create: { width: meta.width, height: meta.height, channels: 4, background: '#ecebe6' } })
    .composite([{ input: logo, top: Math.round((meta.height - s) / 2), left: Math.round((meta.width - s) / 2) }]).png().toBuffer();
  writeFileSync(f, out);
}
console.log('android icons written');
