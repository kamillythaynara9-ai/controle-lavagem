# Controle de Lavagem

Aplicativo de celular (PWA) para os lavadores de um lava-rápido registrarem cada lavagem:
foto da placa, leitura automática do número, data e hora automáticas e o tipo de lavagem.
Tudo vai para uma **Planilha Google**, com a miniatura da placa na linha e a foto inteira guardada no Google Drive.

- Funciona **sem internet**: cada lavagem fica guardada no celular e vai sozinha para a planilha quando a internet volta, **sem duplicar**.
- Leitura da placa **grátis e sem limite** (Tesseract, roda dentro do celular). O lavador sempre confere e pode corrigir.
- Placas **Mercosul** (ABC1D23) e **modelo antigo** (ABC-1234).
- Cada funcionário entra com **nome + PIN**, conferidos na planilha.

## Como é montado

```
Celular (app)  ──►  Apps Script (dentro da planilha)  ──►  Planilha Google + pasta no Drive
 foto, leitura        confere o PIN/sessão,                 aba "Lavagens" com miniatura,
 da placa, fila       valida, grava sem duplicar            placa, data, hora, lavagem...
 offline
```

| Pasta | O que tem |
|---|---|
| `app/` | O aplicativo (HTML, CSS, JavaScript sem etapa de build). É o que vai para a Vercel. |
| `apps-script/Codigo.gs` | O código que fica dentro da Planilha Google. |
| `tests/` | Testes automáticos (placa, servidor da planilha e ponta a ponta no navegador). |
| `docs/` | Instalação, arquitetura, segurança, planilha, manutenção e backup. |

## Instalar
Passo a passo em [docs/INSTALACAO.md](docs/INSTALACAO.md).

## Testar
```bash
npm install          # só na primeira vez (baixa o Tesseract para os testes)
npm test             # regras da placa + código da planilha (com imitação do Google)
npm run test:e2e     # app inteiro no Chromium: leitura, câmera, sem internet, sem duplicar, telas
```

## Documentos
- [Instalação](docs/INSTALACAO.md) · [Arquitetura](docs/ARQUITETURA.md) · [Segurança](docs/SEGURANCA.md)
- [Planilha (o "banco de dados")](docs/PLANILHA.md) · [Manutenção e backup](docs/MANUTENCAO.md) · [Mudanças](CHANGELOG.md)

Site por DERS.
