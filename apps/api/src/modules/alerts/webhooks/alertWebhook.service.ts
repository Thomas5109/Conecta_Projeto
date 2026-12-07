import { AlertWebhookRepository } from './alertWebhook.repository.js';
import type {
  EventoEntregaWhatsApp,
  ResultadoProcessamentoWebhook,
} from './alertWebhook.types.js';

const STATUS_CONFIRMACAO_ENTREGA = new Set<string | number>([
  3,
  4,
  'DELIVERY_ACK',
  'DELIVERED',
  'READ',
]);

function isRecord(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null;
}

function extrairIdMensagem(payload: Record<string, unknown>): string | null {
  if (typeof payload.messageId === 'string' && payload.messageId.trim()) {
    return payload.messageId.trim();
  }
  if (typeof payload.id === 'string' && payload.id.trim()) {
    return payload.id.trim();
  }

  const data = isRecord(payload.data) ? payload.data : null;
  const key = data && isRecord(data.key) ? data.key : null;

  if (key && typeof key.id === 'string' && key.id.trim()) {
    return key.id.trim();
  }

  return null;
}

function extrairStatusEvento(payload: Record<string, unknown>): string | number | null {
  if (typeof payload.status === 'string' || typeof payload.status === 'number') {
    return payload.status;
  }
  if (typeof payload.ack === 'string' || typeof payload.ack === 'number') {
    return payload.ack;
  }

  const data = isRecord(payload.data) ? payload.data : null;
  const update = data && isRecord(data.update) ? data.update : null;

  if (update && (typeof update.status === 'string' || typeof update.status === 'number')) {
    return update.status;
  }

  return null;
}

function normalizarEventoWebhook(payloadDesconhecido: unknown): EventoEntregaWhatsApp | null {
  if (!isRecord(payloadDesconhecido)) return null;

  const idMensagemExterna = extrairIdMensagem(payloadDesconhecido);
  if (!idMensagemExterna) return null;

  const statusBruto = extrairStatusEvento(payloadDesconhecido);
  const statusNormalizado =
    typeof statusBruto === 'string' ? statusBruto.toUpperCase() : statusBruto;

  const foiEntregue =
    statusNormalizado !== null && STATUS_CONFIRMACAO_ENTREGA.has(statusNormalizado);

  return {
    idMensagemExterna,
    foiEntregue,
  };
}

export class AlertWebhookService {
  constructor(private readonly repository: AlertWebhookRepository) {}

  async processarConfirmacaoFlareSend(
    payload: unknown,
  ): Promise<ResultadoProcessamentoWebhook> {
    const evento = normalizarEventoWebhook(payload);

    if (!evento) {
      return {
        processado: false,
        registrosAtualizados: 0,
        motivo: 'Payload sem identificador de mensagem válido.',
      };
    }

    if (!evento.foiEntregue) {
      return {
        processado: false,
        registrosAtualizados: 0,
        motivo: 'Evento intermediário ignorado (aguardando entrega).',
      };
    }

    const registrosAtualizados = await this.repository.confirmarEntregaPorIdExterno(
      evento.idMensagemExterna,
      new Date(),
    );

    return {
      processado: true,
      registrosAtualizados,
    };
  }
}