# Mudanças

## 1.6.0 (21/12/2026): botão sol/lua
- Botão pequeno de sol e lua no topo para trocar entre claro e escuro. Sem escolha, segue o celular, como antes; a escolha fica guardada no celular.
- Arquivo novo app/tema.js (padrão DERS), já guardado para funcionar sem internet. Versão do app no celular: v1.6.0.

## 1.5.0 (16/12/2026): fotos no Drive do dono da planilha (só o Codigo.gs mudou)
- Link de ativação: o dono da planilha abre no celular, toca em Permitir e as fotos passam a ir para o Drive dele (ajudante de 1 em 1 minuto na conta dele). Passo a passo em docs/DRIVE-DO-CLIENTE.md.
- Sem ativação, tudo continua como antes.
- O código agora pede também permissão para gatilhos e para saber o e-mail de quem abre o link: ao colar, o Google pede autorização de novo.

## 1.4.4 (16/12/2026): sem a coluna "Padrão" (só o Codigo.gs mudou)
- A planilha não tem mais a coluna C "Padrão" (as placas são todas Mercosul). A Data passa para a coluna C.
- Abas já existentes perdem a coluna sozinhas na próxima lavagem que chegar (só se o título da coluna C for "Padrão").

## 1.4.3 (15/12/2026): planilha separada por mês (só o Codigo.gs mudou)
- Cada mês tem a sua aba ("12 - Dezembro 2026", "01 - Janeiro 2027"...), criada sozinha na virada do mês, em ordem.
- A lavagem vai para o mês em que foi feita, mesmo se chegar atrasada (sem internet na virada).
- A aba antiga "Lavagens" vira a aba do mês dela só trocando o nome (nada apagado nem copiado).

## 1.4.2 (15/12/2026)
- Logo da Detalhe Perfeito no topo e na tela de entrar, sem o fundo preto: versão escura (grafite e verde) no modo claro e a original (prata e verde) no modo escuro. Ícone do app não mudou.
- Zoom da câmera até 3x (botões 1x, 2x, 3x e pinça de dois dedos só em cima da imagem da câmera). Usa o zoom de verdade da câmera quando o celular tem; senão, zoom digital. O resto do app não aumenta mais com pinça.

## 1.4.1 (15/12/2026)
- Botão grande "Tirar a foto de novo" logo abaixo da foto (antes era um link pequeno), e a foto da placa aparece maior para conferir se ficou tremida.

## 1.4.0 (15/12/2026): placa de longe
- Leitor acha placa pequena no meio da foto pelas letras (bordas verticais), inclusive placa clara em carro claro, e lê de novo o pedaço aumentado. Teste de longe: 3x 7/10 → 10/10; 5x 4/10 → 10/10; de perto continua 10/10.
- Câmera pede até 4K, foco contínuo e mostra botões de zoom 1x/2x/3x/4x quando o celular tem zoom (lembra o último usado).
- Recorte da moldura em até 1600 px (antes 900).
- Fonte das placas: Mercosul usa FE-Engschrift e a antiga "Mandatory". Não embutida: as cópias grátis encontradas são só para uso pessoal.

## 1.3.1 (15/12/2026)
- Foto grande guardada no Drive menor (1024 px, qualidade 72%: cerca de 40% do tamanho anterior), decisão dela para o Drive grátis durar uns 3 anos. A leitura da placa não muda (usa o recorte da câmera).

## 1.3.0 (15/12/2026): bateria de testes de carga, caos e segurança
- Celular e envio em segundo plano não mandam a fila ao mesmo tempo (trava compartilhada).
- Tela de entrar tenta buscar a lista de nomes de novo sozinha (antes ficava em "Sem conexão" até reabrir).
- Memória do celular cheia: a lavagem é salva com a foto pequena e o app avisa (antes dava erro).
- Lista de registros mostra as 150 mais recentes e a contagem da fila não carrega as fotos (5 a 14 vezes mais rápido com milhares guardadas).
- Apps Script: foto vai para o Drive fora da trava (vários celulares não esperam um ao outro); planilha lotada responde "ocupado" e o app tenta de novo; apaga as 13 colunas vazias da aba Lavagens (cabe o dobro); lista de funcionários guardada 1 minuto; lavagem lançada no nome de outro funcionário aparece como "Ana (enviado por Carlos)".
- Testes novos: tests/carga.mjs (vários celulares + caos), tests/fila-grande.mjs (milhares offline), segurança e dados maliciosos no Apps Script.

## 1.2.1 (15/12/2026)
- Miniatura da placa na planilha sempre do mesmo tamanho (retângulo 2:1, placa inteira centralizada), coluna da foto mais larga (140 px) e linhas com 70 px. O número da placa fica na coluna do lado.

## 1.2.0 (15/12/2026)
- PIN digitado num teclado do próprio app (não é mais campo de senha): o celular e o gerenciador de senhas não oferecem guardar nem preencher o PIN. O PIN só fica na memória enquanto é digitado e some depois de entrar ou errar.
- Conta continua conectada ao fechar o app ou desligar o celular, até tocar em "Sair".
- Apps Script: sessão deslizante (cada uso renova a validade para 30 dias; 30 dias sem uso desconecta). Precisa colar o Codigo.gs novo e publicar nova versão da implantação.

## 1.1.0 (15/12/2026)
- Envio em segundo plano: no Android, a fila vai para a planilha quando a internet volta mesmo com o app fechado (Background Sync). No iPhone, envia ao abrir o app.

## 1.0.1 (15/12/2026)
- Cadastro de funcionário pelo celular: PIN digitado na coluna C da aba Funcionários é protegido sozinho.
- "Preparar a planilha" também funciona executado pelo editor do Apps Script (sem o menu).

## 1.0.0 (15/12/2026)
- Primeira versão: login por nome + PIN, foto da placa com moldura, leitura automática (Tesseract no celular),
  correção manual, data e hora automáticas, tipos de lavagem vindos da planilha, observação,
  aviso de placa repetida, fila offline com reenvio sem duplicar, lista de registros, modo escuro automático.
- Apps Script: menu "Lava-rápido" na planilha (preparar, adicionar/trocar PIN/excluir funcionário, desconectar todos),
  miniatura da placa na célula, foto no Drive privado, proteção contra fórmula e contra PIN chutado.
- Tipos de lavagem ainda são EXEMPLOS: trocar pela lista real na aba "Tipos de lavagem".
