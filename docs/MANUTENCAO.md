# Manutenção e backup

## Publicar uma versão nova do app
1. Mude o código em `app/`.
2. Em `app/sw.js`, aumente a `VERSAO` (ex.: `v1.0.1`) e em `app/js/app.js` a `VERSAO`. Sem isso, os celulares podem continuar com a versão antiga guardada.
3. Rode `npm test` e `npm run test:e2e`.
4. Envie para o GitHub (`main`): a Vercel publica sozinha. Os celulares pegam a versão nova na próxima vez que abrirem com internet.
5. Para voltar atrás: na Vercel, **Deployments >** versão anterior **> Promote to Production** (ou reverter o commit no GitHub).

## Mudar o código da planilha
Cole o `Codigo.gs` novo no Apps Script, salve e faça **Implantar > Gerenciar implantações >** lápis **> Nova versão**.
Para voltar atrás, escolha a versão anterior no mesmo lugar.

## Atualizar o leitor de placa (Tesseract)
`npm install tesseract.js@NOVA` → `npm run atualizar-leitor` → troque `CACHE_LEITOR` em `app/sw.js` → teste com `npm run test:e2e`.

## Backup
- A planilha tem **histórico de versões** do Google (Arquivo > Histórico de versões) e as fotos ficam no Drive.
- Recomendado: uma vez por mês, **Arquivo > Fazer uma cópia** da planilha (ou baixar em .xlsx) e guardar numa pasta separada.
- Teste de restauração: abra a cópia e confira se as linhas e os links das fotos abrem.
- Espaço: cada foto tem ~150 a 300 KB. 3.000 fotos/mês ≈ 0,5 a 1 GB por mês no Drive (a conta grátis tem 15 GB).
  Combine com o cliente quanto tempo guardar as fotos e apague as pastas de meses antigos depois do backup.

## Problemas comuns
| Sintoma | O que fazer |
|---|---|
| Topo do app "Sem internet · N na fila" | Normal sem internet. Abrir o app com internet envia sozinho. |
| Registro "Com problema" | Veja a mensagem (ex.: data do celular errada). Corrija e registre de novo; exclua o antigo. |
| "Sua sessão terminou" | Entrar de novo. Nada da fila se perde. |
| Placa lida errada com frequência | Peça para encaixar a placa na moldura, sem reflexo, de frente. Veja a coluna "Corrigida à mão?". |
| Lavagem nova não aparece no app | Aba Conta > Atualizar lista de lavagens (precisa de internet). |
