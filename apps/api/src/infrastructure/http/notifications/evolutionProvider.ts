export interface EnviarWhatsAppParams {
  readonly telefone: string;
  readonly mensagem: string;
}

interface EvolutionSendTextResponse {
  readonly key?: {
    readonly id?: string;
    readonly remoteJid?: string;
    readonly fromMe?: boolean;
  };
  readonly status?: string;
}

const REQUEST_TIMEOUT_MS = 10_000;

function formatarNumeroBrasil(telefone: string): string {
  const apenasDigitos = telefone.replace(/\D/g, '');
  return apenasDigitos.startsWith('55') ? apenasDigitos : `55${apenasDigitos}`;
}

export async function enviarMensagemEvolution({
  telefone,
  mensagem,
}: EnviarWhatsAppParams): Promise<string | null> {
  const apiUrl = process.env.EVOLUTION_API_URL?.trim().replace(/\/+$/, '');
  const instance = process.env.EVOLUTION_INSTANCE?.trim();
  const apiKey = process.env.EVOLUTION_API_KEY?.trim();

  if (!apiUrl || !instance || !apiKey) {
    throw new Error('Variáveis de ambiente da Evolution API não configuradas.');
  }

  const numeroFormatado = formatarNumeroBrasil(telefone);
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
      linkPreview: false,
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    const corpoErro = await response.text().catch(() => 'Sem detalhes');
    throw new Error(`Evolution API retornou HTTP ${response.status}: ${corpoErro}`);
  }

  const dados = (await response.json().catch(() => null)) as EvolutionSendTextResponse | null;
  return dados?.key?.id ?? null;
}