// Câmera com moldura de placa. Se a câmera ao vivo não abrir (permissão negada,
// navegador antigo), o app usa a câmera normal do celular pelo campo de arquivo.

const PROPORCAO_PLACA = 400 / 130; // placa de carro: 40 cm x 13 cm
const MAX_FOTO = 1024; // lado maior da foto guardada (px): ~120 KB, placa legível e o Drive grátis dura uns 3 anos

let fluxo = null;

export async function abrirCamera(video) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('sem_camera');
  // Pede a maior resolução que a câmera der (até 4K): placa de longe precisa de pixels.
  fluxo = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } },
    audio: false,
  });
  video.srcObject = fluxo;
  await video.play();
  const trilha = fluxo.getVideoTracks()[0];
  const pode = trilha?.getCapabilities?.() || {};
  // foco contínuo, quando o celular deixa escolher
  if (pode.focusMode?.includes('continuous')) trilha.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
  // zoom da própria câmera (melhor que ampliar a foto depois). Sem ele (ex.: iPhone),
  // o zoom é digital: a imagem é ampliada na tela e o recorte acompanha.
  zoomDaCamera = !!pode.zoom?.max && pode.zoom.max > 1;
  zoomMin = zoomDaCamera ? Math.max(1, pode.zoom.min || 1) : 1;
  zoomMaxCamera = zoomDaCamera ? pode.zoom.max : 1;
  videoAtual = video;
  video.style.transform = '';
  return { zoomMin, zoomMax: ZOOM_MAX };
}

export const ZOOM_MAX = 3; // pedido dela: o zoom vai até 3x
let zoomDaCamera = false, zoomMin = 1, zoomMaxCamera = 1, videoAtual = null;

/** Aplica o zoom (1 a 3). Usa o zoom da câmera quando existe; senão amplia a imagem. */
export function aplicarZoom(valor) {
  const z = Math.min(ZOOM_MAX, Math.max(zoomMin, valor));
  // a câmera faz o quanto consegue; o que faltar até 3x vira zoom digital
  const naCamera = zoomDaCamera ? Math.min(z, zoomMaxCamera) : 1;
  const digital = z / naCamera;
  // digital: a moldura continua no mesmo lugar e o recorte é calculado pelo tamanho ampliado
  if (videoAtual) videoAtual.style.transform = digital > 1.01 ? `scale(${digital})` : '';
  if (!zoomDaCamera) return Promise.resolve();
  return fluxo?.getVideoTracks()[0]?.applyConstraints({ advanced: [{ zoom: naCamera }] }).catch(() => {});
}

export function fecharCamera(video) {
  if (video) video.style.transform = '';
  fluxo?.getTracks().forEach((t) => t.stop());
  fluxo = null;
  if (video) video.srcObject = null;
}

/** Onde a moldura está, em pixels do vídeo de verdade (o vídeo é mostrado com object-fit: cover). */
function molduraNoVideo(video, moldura) {
  const vr = video.getBoundingClientRect();
  const mr = moldura.getBoundingClientRect();
  const vw = video.videoWidth, vh = video.videoHeight;
  const escala = Math.max(vr.width / vw, vr.height / vh);
  const sobraX = (vw * escala - vr.width) / 2;
  const sobraY = (vh * escala - vr.height) / 2;
  return {
    x: (mr.left - vr.left + sobraX) / escala,
    y: (mr.top - vr.top + sobraY) / escala,
    l: mr.width / escala,
    a: mr.height / escala,
  };
}

function canvasDe(fonte, sx, sy, sw, sh, maxLado) {
  const escala = Math.min(1, maxLado / Math.max(sw, sh));
  const c = document.createElement('canvas');
  c.width = Math.round(sw * escala);
  c.height = Math.round(sh * escala);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(fonte, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return c;
}

const paraBlob = (canvas, qualidade) =>
  new Promise((ok, falha) => canvas.toBlob((b) => (b ? ok(b) : falha(new Error('Foto não gerou'))), 'image/jpeg', qualidade));

/** Recorte da placa com uma folga em volta, limitado à imagem. */
function recorteComFolga(fonte, fw, fh, r, folga = 0.08) {
  const fx = r.l * folga, fy = r.a * folga;
  const x = Math.max(0, r.x - fx), y = Math.max(0, r.y - fy);
  const l = Math.min(fw - x, r.l + fx * 2), a = Math.min(fh - y, r.a + fy * 2);
  return canvasDe(fonte, x, y, l, a, 1600); // resolução alta: a placa pode estar pequena dentro da moldura
}

/** Tira a foto da câmera ao vivo: foto inteira (para o Drive), recorte da placa (OCR) e miniatura (planilha). */
export async function capturar(video, moldura) {
  const vw = video.videoWidth, vh = video.videoHeight;
  if (!vw) throw new Error('A câmera ainda está abrindo');
  const inteira = canvasDe(video, 0, 0, vw, vh, MAX_FOTO);
  const recorte = recorteComFolga(video, vw, vh, molduraNoVideo(video, moldura));
  return montar(inteira, recorte);
}

/** Foto que veio do campo de arquivo (câmera normal do celular). Usa o centro da foto. */
export async function deArquivo(arquivo) {
  const bmp = await createImageBitmap(arquivo, { imageOrientation: 'from-image' });
  const inteira = canvasDe(bmp, 0, 0, bmp.width, bmp.height, MAX_FOTO);
  // sem moldura: supõe a placa no meio, ocupando boa parte da largura
  const l = bmp.width * 0.8;
  const a = Math.min(bmp.height * 0.6, l / PROPORCAO_PLACA * 1.6);
  const recorte = canvasDe(bmp, (bmp.width - l) / 2, (bmp.height - a) / 2, l, a, 900);
  bmp.close?.();
  return montar(inteira, recorte, true);
}

/** Miniatura da planilha: sempre do mesmo tamanho (300x150), com a placa
 *  inteira centralizada sobre fundo branco, para a coluna ficar padronizada. */
function miniaturaPadrao(recorte) {
  const L = 300, A = 150;
  const c = document.createElement('canvas');
  c.width = L; c.height = A;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, L, A);
  const esc = Math.min(L / recorte.width, A / recorte.height);
  const w = recorte.width * esc, h = recorte.height * esc;
  g.imageSmoothingQuality = 'high';
  g.drawImage(recorte, (L - w) / 2, (A - h) / 2, w, h);
  return c;
}

async function montar(inteira, recorte, semMoldura = false) {
  const mini = miniaturaPadrao(recorte);
  return {
    foto: await paraBlob(inteira, 0.72),
    mini: await paraBlob(mini, 0.75),
    recorte,
    inteira,
    semMoldura,
  };
}

export { PROPORCAO_PLACA };
