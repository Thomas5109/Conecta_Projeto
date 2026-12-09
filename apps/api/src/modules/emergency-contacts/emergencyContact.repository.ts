import { PrismaClient } from '@prisma/client';
import type {
  CreateEmergencyContactRecord,
  EmergencyContactRow,
  UpdateEmergencyContactRecord,
} from './emergencyContact.types.js';

export class EmergencyContactRepository {
  constructor(private readonly prisma: PrismaClient) {}

  /** Persiste um novo contato de emergência na tabela `contato_de_emergencia`. */
  async create(data: CreateEmergencyContactRecord): Promise<EmergencyContactRow> {
    return this.prisma.contato_de_emergencia.create({
      data: {
        ...(data.id_contato_emergencia
          ? { id_contato_emergencia: data.id_contato_emergencia }
          : {}),
        id_cliente: data.id_cliente,
        nome: data.nome,
        telefone: data.telefone,
        parentesco: data.parentesco,
        canal_preferencial: data.canal_preferencial,
        status: data.status,
      },
    });
  }

  /** Lista os contatos de emergência não removidos de um cliente, do mais recente ao mais antigo. */
  async findAllByClient(idCliente: string): Promise<EmergencyContactRow[]> {
    return this.prisma.contato_de_emergencia.findMany({
      where: {
        id_cliente: idCliente,
        deleted_at: null,
      },
      orderBy: {
        created_at: 'desc',
      },
    });
  }

  /** Busca um contato ativo específico pertencente ao cliente informado. */
  async findByIdAndClient(
    idContato: string,
    idCliente: string,
  ): Promise<EmergencyContactRow | null> {
    return this.prisma.contato_de_emergencia.findFirst({
      where: {
        id_contato_emergencia: idContato,
        id_cliente: idCliente,
        deleted_at: null,
      },
    });
  }

  /** Atualiza um contato garantindo isolamento multi-tenant via `id_cliente` e `deleted_at: null`. */
  async updateByIdAndClient(
    idContato: string,
    idCliente: string,
    data: UpdateEmergencyContactRecord,
  ): Promise<EmergencyContactRow | null> {
    const resultado = await this.prisma.contato_de_emergencia.updateMany({
      where: {
        id_contato_emergencia: idContato,
        id_cliente: idCliente,
        deleted_at: null,
      },
      data: {
        ...data,
        updated_at: new Date(),
      },
    });

    if (resultado.count === 0) {
      return null;
    }

    return this.findByIdAndClient(idContato, idCliente);
  }

  /** Realiza soft delete do contato (marca `deleted_at` e `status = 'INATIVO'`). */
  async softDeleteByIdAndClient(
    idContato: string,
    idCliente: string,
  ): Promise<boolean> {
    const agora = new Date();
    const resultado = await this.prisma.contato_de_emergencia.updateMany({
      where: {
        id_contato_emergencia: idContato,
        id_cliente: idCliente,
        deleted_at: null,
      },
      data: {
        deleted_at: agora,
        updated_at: agora,
        status: 'INATIVO',
      },
    });

    return resultado.count > 0;
  }
}
