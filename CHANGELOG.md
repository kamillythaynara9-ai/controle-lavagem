# Mudanças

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
