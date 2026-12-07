import type { FastifyReply, FastifyRequest } from 'fastify';
import { AlertWebhookService } from './alertWebhook.service.js';

export class AlertWebhookController {
  constructor(private readonly service: AlertWebhookService) {}

  async receberEventoFlareSend(request: FastifyRequest, reply: FastifyReply) {
    try {
      const resultado = await this.service.processarConfirmacaoFlareSend(request.body);

      return reply.status(200).send({
        success: true,
        data: resultado,
      });
    } catch (error) {
      request.log.error(error, 'Falha ao processar webhook da FlareSend');

      return reply.status(500).send({
        success: false,
        error: 'Erro interno ao processar confirmação de entrega.',
      });
    }
  }
}