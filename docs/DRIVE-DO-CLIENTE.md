# Fotos no Drive do cliente (link de ativação)

## Por que precisa
No Gmail comum, todo arquivo pertence a quem o cria. Os envios dos lavadores
rodam na conta de quem publicou o Apps Script (a DERS). Por isso, sem ativação,
as fotos ficam no Drive da DERS, mesmo que a planilha seja do cliente.
Transferir a planilha não muda isso.

O link de ativação faz o DONO da planilha autorizar um "ajudante" que roda na
conta dele, de 1 em 1 minuto. Esse ajudante leva as fotos para o Drive do dono.

## Como funciona
1. O lavador registra a lavagem. A linha entra na hora, com a miniatura, e a
   coluna "Foto (arquivo)" mostra "Guardando no Drive…".
2. A foto grande espera na aba escondida "Fotos a guardar (não mexer)".
3. Em até 1 minuto, o ajudante (na conta do dono) cria o arquivo na pasta
   "Controle de Lavagem · Fotos das placas" do Drive do dono, troca o texto
   por "Abrir foto" e tira a foto da aba escondida.
4. Se der erro numa foto, ela continua na fila e é tentada de novo no minuto seguinte.

## Passo a passo com um cliente novo
1. DERS: cria e testa tudo na própria conta (antes da ativação, as fotos dos
   testes ficam no Drive da DERS).
2. DERS: transfere a planilha para o Gmail do cliente (Compartilhar › tornar
   proprietário). O cliente aceita pelo e-mail. A DERS continua como EDITORA
   (não pode sair: os envios dos lavadores passam pela publicação dela).
3. DERS: faz uma segunda publicação do mesmo script, só para o link:
   Implantar › Nova implantação › App da Web ›
   Executar como: **Usuário que acessa o app** ›
   Quem pode acessar: **Qualquer pessoa com Conta do Google** › Implantar.
   Copia o link (termina em /exec) e acrescenta `?ativar` no fim.
4. Cliente: abre o link no celular, já logado no Gmail dele, e escolhe a conta.
   Se aparecer "O Google não verificou este app", toca em Avançado › Acessar.
   Depois toca em Permitir. A página mostra "Pronto, ativado!".
5. A partir daí, as fotos vão para o Drive do cliente. A publicação principal
   (a URL que está no app) NÃO muda.

## Segurança
- Só o dono da planilha consegue ativar: outra conta vê "Só o dono da planilha
  pode ativar" e nada muda.
- Abrir o link de novo não cria outro ajudante.
- Depois da ativação, a conta da DERS não cria pasta nem foto no Drive dela.

## Se parar
- Linhas paradas em "Guardando no Drive…" por mais de alguns minutos: o
  ajudante parou (o cliente tirou a permissão ou trocou a senha). O cliente abre
  o link de ativação de novo. Nenhuma foto se perde: elas esperam na aba escondida.

## O que está testado
- Testado na imitação da planilha (tests/apps-script.test.mjs): só o dono
  ativa; um ajudante só; foto vai inteira para o Drive do dono; link
  "Abrir foto"; falha numa foto não trava as outras; a DERS não cria pasta
  depois da ativação.
- NÃO testado no Google de verdade ainda: precisa de um Gmail de teste fazendo
  o papel do cliente.
