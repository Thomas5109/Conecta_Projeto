// apps/api/src/infrastructure/http/notifications/twilioProvider.ts
import twilio from 'twilio';

interface EnviarMensagemTwilioParams {
  telefone: string;
  mensagem: string;
}

const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
const twilioPhoneNumber = process.env.TWILIO_PHONE_NUMBER;

// Em conta Trial, a Twilio adiciona 38 chars de prefixo aos 160 chars do GSM-7 (sobram 122).
// Quando migrar para conta paga, altere TWILIO_MAX_SMS_LENGTH=160 no .env.
const MAX_SMS_CHARS = Number(process.env.TWILIO_MAX_SMS_LENGTH ?? 120);

const client = accountSid && authToken ? twilio(accountSid, authToken) : null;

function formatarTelefoneE164(telefone: string): string {
  const apenasDigitos = telefone.replace(/\D/g, '');

  if (telefone.trim().startsWith('+')) {
    return `+${apenasDigitos}`;
  }

  if (apenasDigitos.length === 10 || apenasDigitos.length === 11) {
    return `+55${apenasDigitos}`;
  }

  if (
    apenasDigitos.startsWith('55') &&
    (apenasDigitos.length === 12 || apenasDigitos.length === 13)
  ) {
    return `+${apenasDigitos}`;
  }

  return `+${apenasDigitos}`;
}

function normalizarTextoSmsGsm7(texto: string): string {
  const semAcentos = texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/·/g, '-')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (semAcentos.length <= MAX_SMS_CHARS) {
    return semAcentos;
  }

  return `${semAcentos.slice(0, MAX_SMS_CHARS - 3).trimEnd()}...`;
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
  const corpoSms = normalizarTextoSmsGsm7(mensagem);
  const apiPublicUrl = process.env.API_PUBLIC_URL;

  const response = await client.messages.create({
    body: corpoSms,
    from: twilioPhoneNumber,
    to: destinatario,
    ...(apiPublicUrl
      ? { statusCallback: `${apiPublicUrl}/webhooks/twilio/status` }
      : {}),
  });

  return response.sid;
}