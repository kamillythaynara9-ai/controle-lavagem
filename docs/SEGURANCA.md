# Segurança

O que foi feito, o que foi conferido e o que fica de risco. Nada aqui é garantia de "100% seguro".

## Feito
- **Sem chave secreta no site.** O app só conhece o endereço público do receptor; o que protege é o login.
- **Login nome + PIN conferido no servidor** (Apps Script), nunca só na tela.
- **PIN guardado só como hash SHA-256 com sal** (coluna escondida na aba Funcionários). Ninguém lê o PIN.
- **PIN nunca é guardado no celular:** é digitado num teclado do próprio app (não existe campo de senha), então o navegador não oferece "salvar senha". Fica só na memória enquanto é digitado e é apagado logo depois.
- **Sessão:** o celular guarda só um token aleatório (a planilha guarda só o hash dele). A conta fica conectada até "Sair"; cada uso renova a validade para 30 dias e 30 dias sem uso desconecta. Desativar o funcionário na planilha corta o acesso na hora. Cuidado: quem pegar o celular desbloqueado já entra conectado; por isso cada lavador usa o próprio celular com bloqueio de tela.
- **Limite de tentativas:** 5 PINs errados bloqueiam aquele nome por 15 minutos.
- **Sessão** com token aleatório de 72 caracteres, guardado no servidor só como hash, vale 30 dias.
  Funcionário desativado ou excluído perde o acesso na hora. Menu "Desconectar todos os celulares".
- **Validação no servidor** de tudo que chega: ID, placa, data (até 1 dia no futuro, até 90 dias atrás), lavagens, tamanho da foto.
- **Proteção contra fórmula:** texto que começa com = + - @ entra como texto (evita "injeção de fórmula" na planilha).
- **Sem duplicar** com trava (LockService) + ID único.
- **Fotos privadas** no Drive da dona (não ficam públicas). A miniatura vai embutida na célula.
- **Erros** não devolvem detalhes internos; o registro de erros não grava PIN, token nem foto.
- **Cabeçalhos de segurança** na Vercel (`vercel.json`): CSP restrita, nosniff, sem referrer, câmera só no próprio site, HSTS, noindex.

## Testado
- Testes automáticos do receptor com imitação do Google (`tests/apps-script.test.mjs`): PIN certo/errado/inativo,
  bloqueio após 5 erros, token não guardado em claro, sem sessão recusa, duplicado não grava, fórmula vira texto,
  dados inválidos recusados, desativado perde acesso, sair encerra sessão.
- Ponta a ponta no navegador com os mesmos cabeçalhos da Vercel (`tests/e2e.mjs`).

## Riscos que ficam (e por quê)
- **A lista de nomes dos funcionários é pública** para quem tiver o endereço (aparece na tela de entrar). Só nomes, sem dados.
- **PIN de 4 a 6 números é curto.** Por isso o bloqueio de tentativas. Prefira 6 números.
- **Celular compartilhado:** a lavagem é registrada com o nome de quem estava conectado no celular na hora.
  Um funcionário mal-intencionado com acesso ao celular de outro poderia registrar no nome dele.
- **O relógio do celular** define a data e hora da lavagem. A planilha também grava "Recebido em" (hora do servidor) para comparar.
- **Apps Script tem cotas diárias do Google** (conta gratuita). 3.000 lavagens/mês dá ~100 por dia, bem abaixo das cotas
  conhecidas, mas confira em https://developers.google.com/apps-script/guides/services/quotas se o volume crescer muito.

## LGPD (sinalizar ao cliente; não é parecer jurídico)
Placa de veículo e foto podem ser consideradas dado pessoal. O lava-rápido é o controlador; a DERS desenvolveu.
Sugestões: aviso visível no balcão ("registramos a placa e uma foto para controle do serviço"), prazo de guarda das fotos
definido pelo cliente e acesso à planilha só para quem precisa. **Confirmar com advogado.**
