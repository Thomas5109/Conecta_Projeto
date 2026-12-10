import { AlertWebhookRepository } from './alertWebhook.repository.js';
import type {
  EventoEntregaWhatsApp,
  ResultadoProcessamentoWebhook,
  TwilioStatusWebhookBody,
} from './alertWebhook.types.js';

const EVENTOS_ATUALIZACAO_MENSAGEM = new Set([
  'MESSAGES_UPDATE',
  'MESSAGES.UPDATE',
]);

const STATUS_CONFIRMACAO_ENTREGA = new Set<string | number>([
  3,
  4,
  'DELIVERY_ACK',
  'DELIVERED',
  'READ',
  'PLAYED',
]);

function isRecord(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null;
}

function extrairIdMensagem(item: Record<string, unknown>): string | null {
  if (typeof item.keyId === 'string' && item.keyId.trim()) {
    return item.keyId.trim();
  }
  if (typeof item.id === 'string' && item.id.trim()) {
    return item.id.trim();
  }

  const key = isRecord(item.key) ? item.key : null;
  if (key && typeof key.id === 'string' && key.id.trim()) {
    return key.id.trim();
  }

  return null;
}

function isMensagemEnviadaPeloSistema(item: Record<string, unknown>): boolean {
  const key = isRecord(item.key) ? item.key : null;
  if (key && typeof key.fromMe === 'boolean') {
    return key.fromMe;
  }
  return true;
}

function extrairStatusItem(item: Record<string, unknown>): string | number | null {
  if (typeof item.status === 'string' || typeof item.status === 'number') {
    return item.status;
  }

  const update = isRecord(item.update) ? item.update : null;
  if (update && (typeof update.status === 'string' || typeof update.status === 'number')) {
    return update.status;
  }

  return null;
}

function normalizarEventosEvolution(payload: unknown): EventoEntregaWhatsApp[] {
  if (!isRecord(payload)) return [];

  // Ignora eventos que não sejam atualização de status de mensagem (ex.: messages.upsert, connection.update)
  if (typeof payload.event === 'string') {
    const eventoNormalizado = payload.event.trim().toUpperCase();
    if (!EVENTOS_ATUALIZACAO_MENSAGEM.has(eventoNormalizado)) {
      return [];
    }
  }

  const dataBruta = payload.data;
  const itens: Record<string, unknown>[] = Array.isArray(dataBruta)
    ? dataBruta.filter(isRecord)
    : isRecord(dataBruta)
      ? [dataBruta]
      : [payload];

  const eventos: EventoEntregaWhatsApp[] = [];

  for (const item of itens) {
    if (!isMensagemEnviadaPeloSistema(item)) continue;

    const idMensagemExterna = extrairIdMensagem(item);
    if (!idMensagemExterna) continue;

    const statusBruto = extrairStatusItem(item);
    const statusNormalizado =
      typeof statusBruto === 'string' ? statusBruto.trim().toUpperCase() : statusBruto;

    const foiEntregue =
      statusNormalizado !== null && STATUS_CONFIRMACAO_ENTREGA.has(statusNormalizado);

    eventos.push({ idMensagemExterna, foiEntregue });
  }

  return eventos;
}

export class AlertWebhookService {
  constructor(private readonly repository: AlertWebhookRepository) {}

  async processarConfirmacaoEvolution(
    payload: unknown,
  ): Promise<ResultadoProcessamentoWebhook> {
    const eventos = normalizarEventosEvolution(payload);

    if (eventos.length === 0) {
      return {
        processado: false,
        registrosAtualizados: 0,
        motivo: 'Evento ignorado ou sem identificador de mensagem válido.',
      };
    }

    const entregasConfirmadas = eventos.filter((evento) => evento.foiEntregue);

    if (entregasConfirmadas.length === 0) {
      return {
        processado: false,
        registrosAtualizados: 0,
        motivo: 'Status intermediário (ex.: SERVER_ACK), aguardando entrega.',
      };
    }

    const agora = new Date();
    const contagens = await Promise.all(
      entregasConfirmadas.map((evento) =>
        this.repository.confirmarEntregaPorIdExterno(evento.idMensagemExterna, agora),
      ),
    );

    const registrosAtualizados = contagens.reduce((total, atual) => total + atual, 0);

    return {
      processado: true,
      registrosAtualizados,
    };
  }

  //SMS
  async processarStatusTwilio(payload: TwilioStatusWebhookBody): Promise<void> {
    const messageSid = payload.MessageSid ?? payload.SmsSid;
    const statusTwilio = payload.MessageStatus ?? payload.SmsStatus;

    if (!messageSid || !statusTwilio) {
      return;
    }

    let novoStatus: 'ENVIADO' | 'FALHA' | null = null;

    if (statusTwilio === 'delivered') {
      novoStatus = 'ENVIADO';
    } else if (
      statusTwilio === 'undelivered' ||
      statusTwilio === 'failed' ||
      statusTwilio === 'canceled'
    ) {
      novoStatus = 'FALHA';
    }

    // Ignora estados intermediários (queued, sending, sent, etc.)
    if (!novoStatus) {
      return;
    }

    if (novoStatus === 'FALHA') {
      console.error(
        `[WebhookTwilio] Falha na entrega do SMS (SID: ${messageSid}) - Código: ${payload.ErrorCode ?? 'N/A'} | Motivo: ${payload.ErrorMessage ?? 'Não informado'}`,
      );
    }

    const registrosAtualizados =
      await this.repository.atualizarStatusPorIdExterno(messageSid, novoStatus);

    if (registrosAtualizados === 0) {
      console.warn(
        `[WebhookTwilio] Nenhum envio encontrado para MessageSid: ${messageSid}`,
      );
    }
  }
}