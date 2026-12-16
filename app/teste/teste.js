// App de TESTE do fluxo "fotos no Drive do dono". Sem login: só para aprender.
const $ = (id) => document.getElementById(id);
const CHAVE = 'teste.link';
const doLink = new URLSearchParams(location.search).get('planilha');
if (doLink) localStorage.setItem(CHAVE, doLink);
$('link').value = localStorage.getItem(CHAVE) || '';

let fotoBase64 = '';

$('foto').addEventListener('change', async (e) => {
  const arq = e.target.files[0];
  if (!arq) return;
  const img = await createImageBitmap(arq);
  const escala = Math.min(1, 1024 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * escala); c.height = Math.round(img.height * escala);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  const url = c.toDataURL('image/jpeg', 0.72);
  fotoBase64 = url.split(',')[1];
  $('previa').src = url; $('previa').hidden = false;
  avisar('');
});

function avisar(texto, tipo = '') { $('resultado').textContent = texto; $('resultado').className = tipo; }

$('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const link = $('link').value.trim();
  const nome = $('nome').value.trim();
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(link)) return avisar('Cole o link A (começa com https://script.google.com e termina em /exec).', 'erro');
  if (!nome) return avisar('Escreva o nome.', 'erro');
  if (!fotoBase64) return avisar('Tire a foto primeiro.', 'erro');
  localStorage.setItem(CHAVE, link);
  $('enviar').disabled = true; avisar('Enviando…');
  try {
    const r = await fetch(link, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ nome, foto: fotoBase64 }), redirect: 'follow' });
    const j = await r.json();
    if (j.ok) {
      avisar('Enviado! Foi para: ' + j.onde, 'ok');
      fotoBase64 = ''; $('previa').hidden = true; $('nome').value = ''; $('foto').value = '';
    } else avisar('A planilha recusou: ' + (j.erro || 'erro'), 'erro');
  } catch {
    avisar('Não consegui falar com a planilha. Confira o link e se a implantação está como "Qualquer pessoa".', 'erro');
  } finally { $('enviar').disabled = false; }
});

$('copiar').addEventListener('click', async () => {
  const b = $('copiar');
  try {
    const texto = await (await fetch('codigo.txt', { cache: 'no-store' })).text();
    await navigator.clipboard.writeText(texto);
    b.textContent = 'Copiado! Agora cole no Apps Script';
  } catch { b.textContent = 'Não consegui copiar. Abra /teste/codigo.txt'; }
});
