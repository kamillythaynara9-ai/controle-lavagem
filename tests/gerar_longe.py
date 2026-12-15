"""Gera fotos de placa 'tiradas de longe' a partir de tests/fotos: a foto vira um
pedaço pequeno (1/escala) no meio de uma cena maior, com carro branco em volta.
Uso: python3 tests/gerar_longe.py [escala]"""
import os, sys, random
from PIL import Image, ImageDraw, ImageFilter

escala = float(sys.argv[1]) if len(sys.argv) > 1 else 3
origem, destino = 'tests/fotos', f'tests/fotos-longe-{int(escala)}x'
os.makedirs(destino, exist_ok=True)
random.seed(7)
cena = Image.open('tests/camera-cena.jpg').convert('RGB').resize((1920, 1080))
for f in sorted(os.listdir(origem)):
    foto = Image.open(os.path.join(origem, f)).convert('RGB')
    W, H = foto.size  # 1080 x 1920
    fundo = cena.crop((0, 0, 300, 1080)).resize((W, H)).filter(ImageFilter.GaussianBlur(8))
    d = ImageDraw.Draw(fundo)
    # traseira de carro branco em volta da placa (o caso mais difícil: placa clara em carro claro)
    cx, cy = W // 2, H // 2
    d.rounded_rectangle((cx - 420 / escala * 3, cy - 380 / escala * 3, cx + 420 / escala * 3, cy + 260 / escala * 3), 40, fill=(236, 236, 232))
    # a placa: o meio da foto original (onde está a placa), reduzido
    placa = foto.crop((0, int(H * 0.36), W, int(H * 0.64)))
    pw, ph = int(placa.width / escala), int(placa.height / escala)
    placa = placa.resize((pw, ph), Image.LANCZOS)
    fundo.paste(placa, (cx - pw // 2 + random.randint(-40, 40), cy - ph // 2 + random.randint(-20, 20)))
    fundo = fundo.filter(ImageFilter.GaussianBlur(0.6))
    fundo.save(os.path.join(destino, f), quality=85)
print(destino)
