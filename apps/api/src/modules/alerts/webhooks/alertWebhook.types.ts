export interface EventoEntregaWhatsApp {
  readonly idMensagemExterna: string;
  readonly foiEntregue: boolean;
}

export interface ResultadoProcessamentoWebhook {
  readonly processado: boolean;
  readonly registrosAtualizados: number;
  readonly motivo?: string;
}

export type TwilioMessageStatus =
  | 'queued'
  | 'sending'
  | 'sent'
  | 'delivered'
  | 'undelivered'
  | 'failed'
  | 'canceled'
  | 'read'
  | 'receiving'
  | 'received'
  | 'accepted'
  | 'scheduled';

export interface TwilioStatusWebhookBody {
  MessageSid?: string;
  SmsSid?: string;
  MessageStatus?: TwilioMessageStatus;
  SmsStatus?: TwilioMessageStatus;
  To?: string;
  From?: string;
  ErrorCode?: string;
  ErrorMessage?: string;
}