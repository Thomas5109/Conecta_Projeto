import twilio from 'twilio';

interface EnviarMensagemTwilioParams {
  telefone: string;
  mensagem: string;
}

const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
const twilioPhoneNumber = process.env.TWILIO_PHONE_NUMBER;

const apiPublicUrl = process.env.API_PUBLIC_URL;

const client = accountSid && authToken ? twilio(accountSid, authToken) : null;

function formatarTelefoneE164(telefone: string): string {
  const apenasDigitos = telefone.replace(/\D/g, '');

  if (telefone.trim().startsWith('+')) {
    return `+${apenasDigitos}`;
  }

  // Número brasileiro com DDD (10 ou 11 dígitos) sem o DDI 55
  if (apenasDigitos.length === 10 || apenasDigitos.length === 11) {
    return `+55${apenasDigitos}`;
  }

  // Número brasileiro já com DDI 55 (12 ou 13 dígitos)
  if (
    apenasDigitos.startsWith('55') &&
    (apenasDigitos.length === 12 || apenasDigitos.length === 13)
  ) {
    return `+${apenasDigitos}`;
  }

  return `+${apenasDigitos}`;
}

export async function enviarMensagemTwilio({
  telefone,
  mensagem,
}: EnviarMensagemTwilioParams): Promise<string> {
  if (!client || !twilioPhoneNumber) {
    throw new Error(
      'Credenciais da Twilio não configuradas (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN ou TWILIO_PHONE_NUMBER).',
    );
  }

  const destinatario = formatarTelefoneE164(telefone);

  const response = await client.messages.create({
    body: mensagem,
    from: twilioPhoneNumber,
    to: destinatario,
    ...(apiPublicUrl
      ? { statusCallback: `${apiPublicUrl}/webhooks/twilio/status` }
      : {}),
  });

  // Retorna o MessageSid (ex: SMxxxx...) para salvar em id_mensagem_externa
  return response.sid;
}