// Configuração do aplicativo. Nada aqui é segredo: o endereço da planilha é
// público, quem protege os dados é o login (nome + PIN) conferido na planilha.
export const CONFIG = {
  // Endereço do "App da Web" do Apps Script (termina em /exec). Ver docs/INSTALACAO.md.
  // Também dá para trocar sem mexer no código: abra o app com ?planilha=URL_DO_EXEC uma vez.
  URL_PLANILHA: '',
  NOME_APP: 'Controle de Lavagem',
  // Aviso de placa repetida: mesma placa registrada neste celular há menos de X minutos.
  MINUTOS_REPETIDA: 60,
  // Registros já enviados ficam visíveis no celular por estes dias (a planilha guarda tudo).
  DIAS_HISTORICO: 7,
};
