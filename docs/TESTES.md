# Testes

| Comando | O que testa |
|---|---|
| `npm test` | Regras da placa e o Codigo.gs com imitação do Google (login, bloqueio, sessão, duplicados, dados maliciosos, planilha ocupada, nome de outro funcionário). |
| `npm run test:e2e` (`node tests/e2e.mjs tudo`) | App no navegador: leitura de placa, câmera, fila offline, reabrir sem internet, reenvio sem duplicar, PIN, memória cheia, envio em segundo plano, telas claro/escuro em 390 e 360 px. |
| `npm run test:carga` | 24 celulares ao mesmo tempo mandando 960 lavagens para o Codigo.gs de verdade (imitado), com internet caindo, 8% de respostas perdidas, 8% de planilha ocupada e o limite de 30 execuções do Google. `LIMITE=6` simula um pico muito pior. |
| `npm run test:fila-grande` | Um celular com 2.000 lavagens guardadas sem internet: abrir a lista, contar a fila e mandar tudo quando a internet volta. |

## Resultados (15/12/2026, v1.3.0)
- Carga: 960/960 lavagens na planilha, 0 perdidas, 0 duplicadas, 0 fotos repetidas. Com limite 6 (pico): 600/600.
- Fila grande: 2.000/2.000 enviadas uma vez só; lista abre em 0,4 s (era 2,1 s); fila contada em 0,05 s (era 0,7 s).
- Servidor real (só leitura): 40 pedidos ao mesmo tempo, 40/40 ok, 2 a 4 s cada.

## O que NÃO dá para testar aqui
- Velocidade real de gravação no Google com fotos (estimativa: 1 a 3 s por lavagem).
- Como a Planilha Google se comporta com dezenas de milhares de miniaturas dentro das células.
- Celulares reais (câmera, luz, placas sujas) e o aplicativo Android instalado.
