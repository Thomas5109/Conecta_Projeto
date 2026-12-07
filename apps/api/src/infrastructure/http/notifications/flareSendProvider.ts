export interface EnviarWhatsAppParams {
  readonly telefone: string;
  readonly mensagem: string;
}

interface FlareSendResponse {
  readonly id?: string;
  readonly messageId?: string;
  readonly key?: {
    readonly id?: string;
  };
}

const REQUEST_TIMEOUT_MS = 10_000;

export async function enviarMensagemFlareSend({
  telefone,
  mensagem,
}: EnviarWhatsAppParams): Promise<string | null> {
  const apiUrl = process.env.FLARESEND_API_URL?.trim();
  const instance = process.env.FLARESEND_INSTANCE?.trim();
  const apiKey = process.env.FLARESEND_API_KEY?.trim();

  if (!apiUrl || !instance || !apiKey) {
    throw new Error('Variáveis de ambiente da FlareSend não configuradas.');
  }

  const apenasDigitos = telefone.replace(/\D/g, '');
  const numeroFormatado = apenasDigitos.startsWith('55')
    ? apenasDigitos
    : `55${apenasDigitos}`;

  const instanceCodificada = encodeURIComponent(instance);

  const response = await fetch(`${apiUrl}/message/sendText/${instanceCodificada}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: apiKey,
    },
    body: JSON.stringify({
      number: numeroFormatado,
      text: mensagem,
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    const corpoErro = await response.text().catch(() => 'Sem detalhes');
    throw new Error(`FlareSend retornou HTTP ${response.status}: ${corpoErro}`);
  }

  const dados = (await response.json().catch(() => null)) as FlareSendResponse | null;
  return dados?.key?.id ?? dados?.messageId ?? dados?.id ?? null;
}