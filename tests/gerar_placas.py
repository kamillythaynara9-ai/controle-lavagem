# Gera fotos de teste (sintéticas) de placas Mercosul e antigas dentro de uma cena,
# com borrão, inclinação, ruído e luz variada. Não substituem fotos reais.
import random, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance
random.seed(7)
FONTE = '/usr/share/fonts/truetype/freefont/FreeSansBold.ttf'
saida = sys.argv[1]

def placa_mercosul(txt):
    W, H = 800, 260
    im = Image.new('RGB', (W, H), 'white'); d = ImageDraw.Draw(im)
    d.rectangle([0, 0, W, 62], fill=(28, 79, 160))
    d.text((W/2, 31), 'BRASIL', fill='white', font=ImageFont.truetype(FONTE, 40), anchor='mm')
    f = ImageFont.truetype(FONTE, 170)
    letras = Image.new('RGBA', (1100, 200), (0,0,0,0)); dl = ImageDraw.Draw(letras)
    dl.text((550, 100), txt, fill='black', font=f, anchor='mm')
    letras = letras.crop(letras.getbbox()).resize((700, 165))
    im.paste(letras, (50, 78), letras)
    d.rectangle([0, 0, W-1, H-1], outline='black', width=6)
    return im

def placa_antiga(txt):
    W, H = 800, 260
    im = Image.new('RGB', (W, H), (190, 192, 190)); d = ImageDraw.Draw(im)
    d.text((W/2, 30), 'SP - SAO PAULO', fill='black', font=ImageFont.truetype(FONTE, 34), anchor='mm')
    f = ImageFont.truetype(FONTE, 170)
    t = txt[:3] + '-' + txt[3:]
    letras = Image.new('RGBA', (1200, 200), (0,0,0,0)); dl = ImageDraw.Draw(letras)
    dl.text((600, 100), t, fill='black', font=f, anchor='mm')
    letras = letras.crop(letras.getbbox()).resize((720, 160))
    im.paste(letras, (40, 82), letras)
    d.rectangle([0, 0, W-1, H-1], outline='black', width=6)
    return im

casos = [('RIO2A18', 'm'), ('BRA0S17', 'm'), ('FKX8152', 'a'), ('QOP4E90', 'm'), ('GHJ3021', 'a'),
         ('PNB7C44', 'm'), ('DEF1G06', 'm'), ('MKL5509', 'a'), ('STU9H31', 'm'), ('ABC1234', 'a')]
for i, (txt, tipo) in enumerate(casos):
    p = placa_mercosul(txt) if tipo == 'm' else placa_antiga(txt)
    cena = Image.new('RGB', (1080, 1920), tuple(random.randint(20, 90) for _ in range(3)))
    dc = ImageDraw.Draw(cena)
    dc.rectangle([0, 1100, 1080, 1920], fill=(random.randint(80, 140),) * 3)  # para-choque
    largura = random.randint(780, 900)
    p = p.resize((largura, int(largura * 260 / 800)))
    p = p.rotate(random.uniform(-4, 4), expand=True, fillcolor=(60, 60, 60))
    cena.paste(p, ((1080 - p.width) // 2, 960 - p.height // 2))
    cena = cena.filter(ImageFilter.GaussianBlur(random.uniform(0.5, 2.2)))
    cena = ImageEnhance.Brightness(cena).enhance(random.uniform(0.6, 1.2))
    ruido = Image.effect_noise(cena.size, random.uniform(10, 30)).convert('RGB')
    cena = Image.blend(cena, ruido, 0.08)
    cena.save(f'{saida}/{i:02d}_{txt}.jpg', quality=85)
print('ok')
