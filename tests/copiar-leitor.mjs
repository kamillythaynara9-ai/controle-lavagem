// Copia os arquivos do leitor de placa (Tesseract) de node_modules para app/vendor.
// Use depois de atualizar a versão do tesseract.js no package.json (ver docs/MANUTENCAO.md).
import fs from 'node:fs';
const de = (p) => new URL(`../node_modules/${p}`, import.meta.url);
const para = (p) => new URL(`../app/vendor/tesseract/${p}`, import.meta.url);
for (const f of ['tesseract.min.js', 'worker.min.js']) fs.copyFileSync(de(`tesseract.js/dist/${f}`), para(f));
for (const f of ['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js'])
  fs.copyFileSync(de(`tesseract.js-core/${f}`), para(`core/${f}`));
console.log('Leitor copiado. Troque CACHE_LEITOR em app/sw.js para os celulares baixarem a versão nova.');
