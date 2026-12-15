# Instalação (passo a passo)

São 3 partes: preparar a planilha, publicar o "receptor" da planilha e ligar o app a ele.
Leva uns 15 minutos. Nada aqui custa dinheiro.

## Parte 1. Colocar o código dentro da planilha

1. Abra a Planilha Google que vai receber as lavagens.
2. Menu **Extensões > Apps Script**. Abre uma página nova com um código de exemplo.
3. Apague tudo que estiver lá e cole o conteúdo do arquivo `apps-script/Codigo.gs`.
4. Em cima, troque "Projeto sem título" por **Controle de Lavagem** e clique no disquete (Salvar).
5. Volte para a planilha e recarregue a página (F5). Aparece um menu novo: **Lava-rápido**.

## Parte 2. Preparar e cadastrar os funcionários

1. Menu **Lava-rápido > 1. Preparar a planilha**.
   *Pelo celular (sem o menu):* no Apps Script, salve, escolha **configurar** na lista de funções ao lado de "Depuração" e toque em **Executar**.
2. O Google pede autorização. Escolha a sua conta. Vai aparecer "O Google não verificou este app":
   clique em **Avançado** e depois em **Acessar Controle de Lavagem (não seguro)** e em **Permitir**.
   *Por que aparece isso:* o código é seu, só não passou pela revisão do Google (isso é para apps vendidos a muita gente).
   Ele pede para mexer nesta planilha e criar a pasta das fotos no seu Drive.
3. Aparecem a aba do mês atual (ex.: **12 - Dezembro 2026**), **Tipos de lavagem** e **Funcionários**, e a pasta
   **Controle de Lavagem · Fotos das placas** no seu Drive.
4. Na aba **Tipos de lavagem**, troque os exemplos pelas lavagens de verdade (uma por linha).
   Para tirar uma lavagem do app sem apagar, mude a coluna **Ativo** para NÃO.
5. Cadastre os lavadores (um destes jeitos):
   - **Pelo celular ou computador, direto na aba Funcionários:** escreva o Nome, SIM e o PIN (4 a 6 números) na coluna C.
     Em segundos o PIN some e aparece "•••• protegido". Pronto.
   - **Pelo menu** (só no computador): **Lava-rápido > Adicionar funcionário**.
   Passe o PIN para ele em particular. O PIN fica guardado protegido (ninguém consegue ler, nem você).
   Esqueceu o PIN de alguém? Escreva um PIN novo na coluna C da linha dele.

## Parte 3. Publicar o receptor e ligar o app

1. No Apps Script, botão azul **Implantar > Nova implantação**.
2. Na engrenagem ao lado de "Selecionar tipo", escolha **App da Web**.
3. Preencha:
   - Descrição: `versão 1`
   - Executar como: **Eu**
   - Quem pode acessar: **Qualquer pessoa**
4. Clique em **Implantar** e copie o **URL do app da Web** (termina em `/exec`).
   *Por que "Qualquer pessoa":* os celulares dos lavadores não entram na sua conta Google. Quem protege os dados
   é o nome + PIN, conferido dentro da planilha. Sem PIN válido, o endereço não grava nem lê nada.
5. Ligue o app ao endereço (um dos dois jeitos):
   - colocar o endereço em `app/js/config.js` (`URL_PLANILHA`) e publicar de novo; ou
   - abrir o app uma vez com `?planilha=` no fim, por exemplo
     `https://SEU-APP.vercel.app/?planilha=https://script.google.com/macros/s/XXXX/exec`

## Parte 4. Instalar nos celulares

1. No celular do lavador, abra o link do app.
2. Android (Chrome): menu ⋮ > **Adicionar à tela inicial**. iPhone (Safari): **Compartilhar > Adicionar à Tela de Início**.
3. Abra pelo ícone, escolha o nome, digite o PIN e permita a câmera.
4. Na primeira vez precisa de internet (para entrar e baixar o leitor de placa). Depois funciona sem.

## Como conferir que está funcionando
1. Faça uma lavagem de teste no celular.
2. Em alguns segundos aparece uma linha nova na aba do mês (ex.: **12 - Dezembro 2026**) com a miniatura da placa, e a foto na pasta do Drive.
3. Teste sem internet: ligue o modo avião, registre uma lavagem (o topo mostra "Sem internet · 1 na fila"),
   desligue o modo avião e veja a linha chegar na planilha, uma vez só.
4. Apague as linhas de teste depois.

## Quando eu mudar o código da planilha
**Implantar > Gerenciar implantações >** lápis **> Versão: Nova versão > Implantar.** O endereço continua o mesmo.
