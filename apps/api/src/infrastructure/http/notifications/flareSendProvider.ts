export interface EnviarWhatsAppParams {
  telefone: string;
  mensagem: string;
}

export async function enviarMensagemFlareSend({
  telefone,
  mensagem,
}: EnviarWhatsAppParams): Promise<void> {
  const apiUrl = process.env.FLARESEND_API_URL;
  const instance = process.env.FLARESEND_INSTANCE;
  const apiKey = process.env.FLARESEND_API_KEY;

  if (!apiUrl || !instance || !apiKey) {
    throw new Error('Variáveis de ambiente da FlareSend não configuradas.');
  }

  // Remove máscaras como "(65) 9 1234-5678" e garante o DDI 55
  const apenasDigitos = telefone.replace(/\D/g, '');
  const numeroFormatado = apenasDigitos.startsWith('55')
    ? apenasDigitos
    : `55${apenasDigitos}`;

  const response = await fetch(`${apiUrl}/message/sendText/${instance}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: apiKey,
    },
    body: JSON.stringify({
      number: numeroFormatado,
      text: mensagem,
    }),
    signal: AbortSignal.timeout(10_000), // Timeout máximo de 10 segundos
  });

  if (!response.ok) {
    const corpoErro = await response.text().catch(() => 'Sem detalhes');
    throw new Error(`FlareSend retornou HTTP ${response.status}: ${corpoErro}`);
  }
}