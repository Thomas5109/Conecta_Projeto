import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { EmergencyContactRepository } from './emergencyContact.repository.js';
import {
  CANAIS_COMUNICACAO_VALIDOS,
  PARENTESCOS_VALIDOS,
  STATUS_CONTATO_VALIDOS,
  type CanalComunicacao,
  type CreateEmergencyContactInput,
  type EmergencyContactRow,
  type ParentescoContato,
  type StatusContato,
  type UpdateEmergencyContactInput,
  type UpdateEmergencyContactRecord,
} from './emergencyContact.types.js';

export class EmergencyContactServiceError extends Error {
  constructor(
    public message: string,
    public statusCode: number = 400,
  ) {
    super(message);
    this.name = 'EmergencyContactServiceError';
  }
}

function normalizarNome(valor: string): string {
  const nome = valor.trim();
  if (nome.length < 2 || nome.length > 255) {
    throw new EmergencyContactServiceError(
      'O nome do contato deve ter entre 2 e 255 caracteres.',
      400,
    );
  }
  return nome;
}

function normalizarTelefone(valor: string): string {
  const telefone = valor.trim();
  if (telefone.length > 25 || !/^\+?[\d\s().-]+$/.test(telefone)) {
    throw new EmergencyContactServiceError(
      'Informe um telefone válido com DDD.',
      400,
    );
  }

  const numero = parsePhoneNumberFromString(telefone, {
    defaultCountry: 'BR',
    extract: false,
  });

  if (!numero?.isValid()) {
    throw new EmergencyContactServiceError(
      'Informe um telefone válido com DDD.',
      400,
    );
  }

  return telefone;
}

function normalizarEnum<T extends string>(
  valor: string,
  permitidos: readonly T[],
  mensagemErro: string,
): T {
  const normalizado = valor.trim().toUpperCase();
  if (!permitidos.includes(normalizado as T)) {
    throw new EmergencyContactServiceError(mensagemErro, 400);
  }
  return normalizado as T;
}

export class EmergencyContactService {
  constructor(private readonly repository: EmergencyContactRepository) {}

  /** Valida as regras de domínio e persiste um novo contato de emergência para o cliente. */
  async createContact(
    idCliente: string,
    input: CreateEmergencyContactInput,
  ): Promise<EmergencyContactRow> {
    const idContato = (input.id_contato_emergencia ?? input.id)?.trim();
    if (idContato !== undefined && (idContato.length === 0 || idContato.length > 255)) {
      throw new EmergencyContactServiceError(
        'O identificador do contato deve ter entre 1 e 255 caracteres.',
        400,
      );
    }

    const nome = normalizarNome(input.nome);
    const telefone = normalizarTelefone(input.telefone);
    const parentesco = normalizarEnum<ParentescoContato>(
      input.parentesco,
      PARENTESCOS_VALIDOS,
      'Selecione um parentesco válido.',
    );

    const canalBruto = input.canalPreferencial ?? input.canal_preferencial ?? 'WHATSAPP';
    const canalPreferencial = normalizarEnum<CanalComunicacao>(
      canalBruto,
      CANAIS_COMUNICACAO_VALIDOS,
      'Selecione um canal de comunicação válido.',
    );

    const status = normalizarEnum<StatusContato>(
      input.status ?? 'ATIVO',
      STATUS_CONTATO_VALIDOS,
      'Selecione um status de contato válido.',
    );

    try {
      return await this.repository.create({
        ...(idContato ? { id_contato_emergencia: idContato } : {}),
        id_cliente: idCliente,
        nome,
        telefone,
        parentesco,
        canal_preferencial: canalPreferencial,
        status,
      });
    } catch (error) {
      const prismaError = error as { code?: string };
      if (prismaError.code === '23505' || prismaError.code === 'P2002') {
        throw new EmergencyContactServiceError(
          'Já existe um contato de emergência cadastrado com este identificador.',
          409,
        );
      }
      if (prismaError.code === '23503' || prismaError.code === 'P2003') {
        throw new EmergencyContactServiceError(
          'Cliente vinculado não encontrado.',
          404,
        );
      }
      throw error;
    }
  }

  /** Lista os contatos de emergência ativos do cliente autenticado. */
  async listContacts(idCliente: string): Promise<EmergencyContactRow[]> {
    return this.repository.findAllByClient(idCliente);
  }

  /** Retorna um contato específico do cliente ou lança 404 caso não exista. */
  async getContactById(
    idCliente: string,
    idContato: string,
  ): Promise<EmergencyContactRow> {
    const contato = await this.repository.findByIdAndClient(idContato, idCliente);
    if (!contato) {
      throw new EmergencyContactServiceError(
        'Contato de emergência não encontrado.',
        404,
      );
    }
    return contato;
  }

  /** Atualiza os campos informados de um contato de emergência pertencente ao cliente. */
  async updateContact(
    idCliente: string,
    idContato: string,
    input: UpdateEmergencyContactInput,
  ): Promise<EmergencyContactRow> {
    const updates: UpdateEmergencyContactRecord = {};

    if (input.nome !== undefined) {
      updates.nome = normalizarNome(input.nome);
    }
    if (input.telefone !== undefined) {
      updates.telefone = normalizarTelefone(input.telefone);
    }
    if (input.parentesco !== undefined) {
      updates.parentesco = normalizarEnum<ParentescoContato>(
        input.parentesco,
        PARENTESCOS_VALIDOS,
        'Selecione um parentesco válido.',
      );
    }

    const canalBruto = input.canalPreferencial ?? input.canal_preferencial;
    if (canalBruto !== undefined) {
      updates.canal_preferencial = normalizarEnum<CanalComunicacao>(
        canalBruto,
        CANAIS_COMUNICACAO_VALIDOS,
        'Selecione um canal de comunicação válido.',
      );
    }
    if (input.status !== undefined) {
      updates.status = normalizarEnum<StatusContato>(
        input.status,
        STATUS_CONTATO_VALIDOS,
        'Selecione um status de contato válido.',
      );
    }

    if (Object.keys(updates).length === 0) {
      throw new EmergencyContactServiceError(
        'Informe ao menos um campo para atualização.',
        400,
      );
    }

    const atualizado = await this.repository.updateByIdAndClient(
      idContato,
      idCliente,
      updates,
    );

    if (!atualizado) {
      throw new EmergencyContactServiceError(
        'Contato de emergência não encontrado.',
        404,
      );
    }

    return atualizado;
  }

  /** Remove (soft delete) um contato de emergência pertencente ao cliente. */
  async deleteContact(idCliente: string, idContato: string): Promise<void> {
    const removido = await this.repository.softDeleteByIdAndClient(idContato, idCliente);
    if (!removido) {
      throw new EmergencyContactServiceError(
        'Contato de emergência não encontrado.',
        404,
      );
    }
  }
}
