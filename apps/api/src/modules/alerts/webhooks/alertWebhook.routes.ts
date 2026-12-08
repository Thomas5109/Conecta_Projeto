import type { FastifyInstance } from 'fastify';
import { AlertWebhookRepository } from './alertWebhook.repository.js';
import prisma from '../../../infrastructure/database/Prisma.database.js'; // ajuste para o caminho do seu singleton
import { AlertWebhookService } from './alertWebhook.service.js';
import { AlertWebhookController } from './alertWebhook.controller.js';

export async function alertWebhookRoutes(fastify: FastifyInstance) {
  // Instancia as dependências "de baixo para cima"
  const repository = new AlertWebhookRepository(prisma);
  const service = new AlertWebhookService(repository);
  const controller = new AlertWebhookController(service);

  // Rota pública (sem verifyJwt) para receber callbacks do servidor da FlareSend
  fastify.post('/webhooks/flaresend', (req, rep) =>
    controller.receberEventoWhatsApp(req, rep),
  );
}