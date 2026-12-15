# A planilha (o "banco de dados")

## Abas por mês (uma linha por lavagem, nunca editada pelo app depois de gravada)

Cada mês tem a sua aba, com nome "MM - Mês AAAA" (ex.: "01 - Janeiro 2027"), em ordem, antes das abas de configuração. Quando o mês vira, a primeira lavagem do mês novo cria a aba sozinha. A lavagem vai para o mês em que foi FEITA (data do celular), mesmo que chegue atrasada. A antiga aba "Lavagens" foi renomeada para o mês dela, sem apagar nada.
| Coluna | O que é |
|---|---|
| Foto da placa | Miniatura do recorte da placa, dentro da célula |
| Placa | Sem hífen (ABC1234 ou ABC1D23), já conferida pelo lavador |
| Padrão | Mercosul ou Antiga |
| Data / Hora | Momento da foto (relógio do celular), fuso de São Paulo |
| Lavagem | Uma ou mais, separadas por " + " |
| Funcionário | Quem estava conectado no celular |
| Observação | Opcional |
| Placa lida pelo app | O que o leitor automático leu (para medir acertos) |
| Corrigida à mão? | Sim quando o lavador mudou a leitura |
| Foto (arquivo) | Link "Abrir foto" para a foto inteira no Drive |
| Recebido em | Hora em que a planilha recebeu (servidor) |
| ID | Código único da lavagem (não apagar: é o que impede duplicar) |

Pode filtrar, ordenar, colorir e criar abas de resumo à vontade. **Não renomeie as abas nem mude a ordem das colunas.**

## Aba Tipos de lavagem
`Lavagem` e `Ativo` (SIM/NÃO). O app busca esta lista ao abrir com internet e guarda para usar sem internet
(botão "Atualizar lista de lavagens" na aba Conta).

## Aba Funcionários
`Nome`, `Ativo` (SIM/NÃO), `Criado em` e duas colunas escondidas com o PIN protegido. Use sempre o menu
**Lava-rápido** para adicionar, trocar PIN ou excluir. Para bloquear sem excluir, mude Ativo para NÃO.

## Medir o acerto do leitor
Porcentagem de leituras certas: `=1-CONT.SE('12 - Dezembro 2026'!J:J;"Sim")/(CONT.VALORES('12 - Dezembro 2026'!J:J)-1)` (troque pelo nome da aba do mês)
