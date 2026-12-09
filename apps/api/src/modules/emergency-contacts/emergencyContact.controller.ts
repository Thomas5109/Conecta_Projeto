import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  EmergencyContactService,
  EmergencyContactServiceError,
} from './emergencyContact.service.js';

const createContactBodySchema = z.object({
  id: z.string().trim().min(1).max(255).optional(),
  id_contato_emergencia: z.string().trim().min(1).max(255).optional(),
  nome: z.string().trim().min(1, 'O nome do contato é obrigatório.'),
  telefone: z.string().trim().min(1, 'O telefone do contato é obrigatório.'),
  parentesco: z.string().trim().min(1, 'O parentesco é obrigatório.'),
  canalPreferencial: z.string().trim().min(1).optional(),
  canal_preferencial: z.string().trim().min(1).optional(),
  status: z.string().trim().min(1).optional(),
});

const updateContactBodySchema = z.object({
  nome: z.string().trim().min(1).optional(),
  telefone: z.string().trim().min(1).optional(),
  parentesco: z.string().trim().min(1).optional(),
  canalPreferencial: z.string().trim().min(1).optional(),
  canal_preferencial: z.string().trim().min(1).optional(),
  status: z.string().trim().min(1).optional(),
});

const contactIdParamsSchema = z.object({
  id: z.string().trim().min(1, 'Identificador do contato inválido.').max(255),
});

export class EmergencyContactController {
  constructor(private readonly service: EmergencyContactService) {}

  /** POST /contatos-emergencia */
  async create(request: FastifyRequest, reply: FastifyReply) {
    try {
      const idCliente = this.requireClienteId(request, reply);
      if (!idCliente) return;

      const dados = createContactBodySchema.parse(request.body);
      const contato = await this.service.createContact(idCliente, dados);

      return reply.code(201).send({
        mensagem: 'Contato de emergência cadastrado com sucesso.',
        contato,
      });
    } catch (error) {
      return this.handleError(error, request, reply);
    }
  }

  /** GET /contatos-emergencia */
  async list(request: FastifyRequest, reply: FastifyReply) {
    try {
      const idCliente = this.requireClienteId(request, reply);
      if (!idCliente) return;

      const contatos = await this.service.listContacts(idCliente);
      return reply.code(200).send({ contatos });
    } catch (error) {
      return this.handleError(error, request, reply);
    }
  }

  /** GET /contatos-emergencia/:id */
  async getById(request: FastifyRequest, reply: FastifyReply) {
    try {
      const idCliente = this.requireClienteId(request, reply);
      if (!idCliente) return;

      const { id } = contactIdParamsSchema.parse(request.params);
      const contato = await this.service.getContactById(idCliente, id);

      return reply.code(200).send({ contato });
    } catch (error) {
      return this.handleError(error, request, reply);
    }
  }

  /** PATCH /contatos-emergencia/:id */
  async update(request: FastifyRequest, reply: FastifyReply) {
    try {
      const idCliente = this.requireClienteId(request, reply);
      if (!idCliente) return;

      const { id } = contactIdParamsSchema.parse(request.params);
      const dados = updateContactBodySchema.parse(request.body);
      const contato = await this.service.updateContact(idCliente, id, dados);

      return reply.code(200).send({
        mensagem: 'Contato de emergência atualizado com sucesso.',
        contato,
      });
    } catch (error) {
      return this.handleError(error, request, reply);
    }
  }

  /** DELETE /contatos-emergencia/:id */
  async remove(request: FastifyRequest, reply: FastifyReply) {
    try {
      const idCliente = this.requireClienteId(request, reply);
      if (!idCliente) return;

      const { id } = contactIdParamsSchema.parse(request.params);
      await this.service.deleteContact(idCliente, id);

      return reply.code(200).send({
        mensagem: 'Contato de emergência removido com sucesso.',
      });
    } catch (error) {
      return this.handleError(error, request, reply);
    }
  }

  private requireClienteId(request: FastifyRequest, reply: FastifyReply): string | null {
    const idCliente = request.user?.id_cliente;
    if (!idCliente) {
      void reply.code(401).send({ erro: 'Usuário não autenticado.' });
      return null;
    }
    return idCliente;
  }

  private handleError(error: unknown, request: FastifyRequest, reply: FastifyReply) {
    if (error instanceof z.ZodError) {
      return reply.code(400).send({
        erro: error.issues[0]?.message ?? 'Dados de entrada inválidos.',
        detalhes: error.issues,
      });
    }

    if (error instanceof EmergencyContactServiceError) {
      return reply.code(error.statusCode).send({ erro: error.message });
    }

    request.log.error(error, 'Erro interno no módulo de contatos de emergência');
    return reply.code(500).send({ erro: 'Ocorreu um erro interno no servidor.' });
  }
}
