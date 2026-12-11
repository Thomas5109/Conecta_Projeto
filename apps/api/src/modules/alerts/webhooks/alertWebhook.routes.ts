import type { FastifyInstance } from 'fastify';
import formbody from '@fastify/formbody';

import prisma from '../../../infrastructure/database/Prisma.database.js'; // ajuste para o caminho do seu singleton
import { AlertWebhookRepository } from './alertWebhook.repository.js';
import { AlertWebhookService } from './alertWebhook.service.js';
import { AlertWebhookController } from './alertWebhook.controller.js';
import type { TwilioStatusWebhookBody } from './alertWebhook.types.js';

export async function alertWebhookRoutes(fastify: FastifyInstance) {
  
  // Permite que o Fastify leia payloads application/x-www-form-urlencoded enviados pela Twilio
  await fastify.register(formbody);

  // Instancia as dependências "de baixo para cima"
  const repository = new AlertWebhookRepository(prisma);
  const service = new AlertWebhookService(repository);
  const controller = new AlertWebhookController(service);

  // Rota pública (sem verifyJwt) para receber callbacks do servidor da FlareSend
  fastify.post('/webhooks/whatsapp', (req, rep) =>
    controller.receberEventoWhatsApp(req, rep),
  );

  // Rota pública (sem verifyJwt) para receber status de entrega de SMS da Twilio
  fastify.post<{ Body: TwilioStatusWebhookBody }>(
    '/webhooks/twilio/status', 
    (req, rep) => controller.receberStatusTwilio(req, rep),
  );
}