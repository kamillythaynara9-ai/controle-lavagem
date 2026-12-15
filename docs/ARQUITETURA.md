# Arquitetura

## Peças
1. **App (PWA)** em `app/`: HTML, CSS e JavaScript puros, sem etapa de build, hospedado na Vercel (grátis).
   *PWA* = site que se instala como aplicativo e abre sem internet.
2. **Leitor de placa**: Tesseract.js 7 (código aberto, licença Apache 2.0), copiado para `app/vendor/`.
   Roda no próprio celular: grátis, sem limite de fotos, funciona sem internet.
3. **Receptor**: Google Apps Script dentro da planilha (`apps-script/Codigo.gs`), publicado como "App da Web".
4. **Dados**: a Planilha Google (uma aba por mês, como "01 - Janeiro 2027", mais Tipos de lavagem e Funcionários) e uma pasta no Google Drive com as fotos.

## Por que assim (e não outras opções)
| Opção | Por que não (por enquanto) |
|---|---|
| Supabase/servidor próprio | A dona quer os dados na Planilha Google; um servidor no meio seria mais uma peça para pagar e manter. |
| Google Forms | Não lê a placa pela foto nem funciona sem internet. |
| OCR pago (Plate Recognizer US$ 50/mês, Google Vision, Gemini) | Precisa de cartão/faturamento. Escolha da dona em 15/12/2026: leitor grátis. Pode ser ligado depois. |
| TypeScript com build | Para um app deste tamanho, JavaScript puro com módulos é mais simples de manter e publicar. |

## Caminho de uma lavagem
1. Lavador tira a foto dentro da moldura. O app guarda: foto inteira (até 1600 px, JPEG), recorte da placa e miniatura (320 px).
2. O leitor acha a placa (maior mancha clara com formato de placa), desentorta, testa alguns tratamentos e
   escolhe a leitura que encaixa no formato ABC1234 ou ABC1D23, corrigindo confusões pela posição (O/0, I/1, B/8...).
3. Lavador confere/corrige a placa, escolhe a(s) lavagem(ns) e salva. Data e hora vêm do momento da foto.
4. O registro é gravado **primeiro no celular** (IndexedDB) com um ID único (UUID).
5. A fila envia para o Apps Script, um por vez. O Apps Script confere a sessão, valida, trava (LockService),
   olha se o ID já existe (se sim, responde "duplicado" e não grava de novo), salva a foto no Drive e escreve a linha.
6. Só com a resposta "ok" o celular marca como enviado e apaga a foto grande (a miniatura fica 7 dias no histórico).

## Sem internet (offline-first)
- O app abre do cache (service worker) e grava no IndexedDB a cada lavagem salva.
- A fila tenta de novo: ao salvar, quando a internet volta, ao abrir o app e a cada 60 s com o app aberto.
- Reenvio nunca duplica (ID único conferido na planilha) e nunca apaga o que não foi confirmado.
- Com o app fechado: no Android (Chrome), o service worker é acordado quando a internet volta e envia a fila (Background Sync). No iPhone isso não existe: envia ao abrir o app.

## Contrato do receptor (POST, corpo JSON em text/plain)
| acao | entrada | saída |
|---|---|---|
| `funcionarios` | — | `{ok, funcionarios: [nomes ativos]}` |
| `entrar` | `nome, pin` | `{ok, token, nome, expira}` ou erro `pin_errado`/`bloqueado` |
| `config` | `token` | `{ok, tipos: [lavagens ativas]}` |
| `registrar` | `token, registro{id, placa, placaLida, corrigida, criadoEm, lavagens[], obs, funcionario, foto, mini}` | `{ok}` ou `{ok, duplicado}` |
| `sair` | `token` | `{ok}` |
