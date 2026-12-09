import type { FastifyInstance } from 'fastify';
import prisma from '../../infrastructure/database/Prisma.database.js';
import { verifyJwt } from '../../infrastructure/http/middlewares/verifyJwt.js';
import { EmergencyContactController } from './emergencyContact.controller.js';
import { EmergencyContactRepository } from './emergencyContact.repository.js';
import { EmergencyContactService } from './emergencyContact.service.js';

export async function emergencyContactsRoutes(app: FastifyInstance) {
  // Instancia as dependências "de baixo para cima"
  const repository = new EmergencyContactRepository(prisma);
  const service = new EmergencyContactService(repository);
  const controller = new EmergencyContactController(service);

  const authPreHandler = { preHandler: [verifyJwt] };

  app.post('/contatos-emergencia', authPreHandler, (req, rep) =>
    controller.create(req, rep),
  );

  app.get('/contatos-emergencia', authPreHandler, (req, rep) =>
    controller.list(req, rep),
  );

  app.get('/contatos-emergencia/:id', authPreHandler, (req, rep) =>
    controller.getById(req, rep),
  );

  app.patch('/contatos-emergencia/:id', authPreHandler, (req, rep) =>
    controller.update(req, rep),
  );

  app.delete('/contatos-emergencia/:id', authPreHandler, (req, rep) =>
    controller.remove(req, rep),
  );
}
