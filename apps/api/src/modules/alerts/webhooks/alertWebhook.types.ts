export interface EventoEntregaWhatsApp {
  readonly idMensagemExterna: string;
  readonly foiEntregue: boolean;
}

export interface ResultadoProcessamentoWebhook {
  readonly processado: boolean;
  readonly registrosAtualizados: number;
  readonly motivo?: string;
}