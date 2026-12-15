// Mede o leitor de placa em fotos de perto e de longe (moldura da câmera simulada).
// Uso: node tests/ocr-longe.mjs tests/fotos tests/fotos-longe-3x tests/fotos-longe-5x
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const { iniciar } = await import('./servidor-teste.mjs');
const srv = await iniciar({ porta: 8794 });
const b = await chromium.launch(); const p = await b.newPage();
await p.goto('http://localhost:8794/');
for (const dir of process.argv.slice(2)) {
  let certas = 0, total = 0, erradas = [];
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.jpg')).sort()) {
    const b64 = fs.readFileSync(dir + '/' + f).toString('base64');
    const r = await p.evaluate(async (b64) => {
      const ocr = await import('./js/ocr.js');
      const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
      const bmp = await createImageBitmap(new Blob([bin]));
      const l = bmp.width * 0.86, a = l / 3.08, x = (bmp.width - l) / 2, y = bmp.height / 2 - a / 2;
      const fx = l * 0.08, fy = a * 0.08; // recorteComFolga
      const sx = Math.max(0, x - fx), sy = Math.max(0, y - fy), sw = l + 2 * fx, sh = a + 2 * fy;
      const MAX = Number(window.__MAXREC || 900);
      const esc = Math.min(1, MAX / Math.max(sw, sh));
      const c = document.createElement('canvas'); c.width = sw * esc; c.height = sh * esc;
      c.getContext('2d').drawImage(bmp, sx, sy, sw, sh, 0, 0, c.width, c.height);
      const t = performance.now(); const res = await ocr.lerPlaca(c);
      return { placa: res.placa, ms: Math.round(performance.now() - t) };
    }, b64);
    const esperado = f.match(/_([A-Z0-9]{7})\./)?.[1] || f.replace('.jpg', '');
    total++; if (r.placa === esperado) certas++; else erradas.push(`${esperado}→${r.placa || '-'}`);
    process.stdout.write(`.${r.ms}`);
  }
  console.log(`\n${dir}: ${certas}/${total} ${erradas.join(' ')}`);
}
await b.close(); srv.close(); process.exit(0);
