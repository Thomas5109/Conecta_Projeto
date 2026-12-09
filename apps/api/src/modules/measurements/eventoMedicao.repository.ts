import prisma from '../../infrastructure/database/Prisma.database.js';
import { Prisma, EventoMedicao, contato_de_emergencia } from '@prisma/client';
import {
  montarOperacoesSyncAlertas,
  type SyncContatosAlertasPayload,
} from '../alerts/alertSync.repository.js';

export type WatermelonPushChanges<T> = {
  created: T[];
  updated: T[];
  deleted: string[];
};

export interface FullSyncPushPayload extends SyncContatosAlertasPayload {
  evento_medicao?: WatermelonPushChanges<Prisma.EventoMedicaoUncheckedCreateInput>;
}

function aplicarClienteNoPayloadAlertas(
  payload: SyncContatosAlertasPayload,
  idCliente: string,
): SyncContatosAlertasPayload {
  if (!payload.emergency_contacts) {
    return payload;
  }

  return {
    ...payload,
    emergency_contacts: {
      ...payload.emergency_contacts,
      created: payload.emergency_contacts.created?.map((contato) => ({
        ...contato,
        cliente_id: idCliente,
      })),
      updated: payload.emergency_contacts.updated?.map((contato) => ({
        ...contato,
        cliente_id: idCliente,
      })),
    },
  };
}

export class EventoMedicaoRepository {
  async getMeasurementsSince(lastPulledAt: Date, idCliente: string): Promise<EventoMedicao[]> {
    return prisma.eventoMedicao.findMany({
      where: {
        id_cliente: idCliente,
        updated_at: {
          gt: lastPulledAt,
        },
      },
    });
  }

  async getEmergencyContactsSince(
    lastPulledAt: Date,
    idCliente: string,
  ): Promise<contato_de_emergencia[]> {
    return prisma.contato_de_emergencia.findMany({
      where: {
        id_cliente: idCliente,
        updated_at: {
          gt: lastPulledAt,
        },
      },
    });
  }

  async processPushChanges(
    changes:
      | WatermelonPushChanges<Prisma.EventoMedicaoUncheckedCreateInput>
      | FullSyncPushPayload,
    idCliente: string,
    extraPayload?: SyncContatosAlertasPayload,
  ): Promise<void> {
    const medicoesChanges: WatermelonPushChanges<Prisma.EventoMedicaoUncheckedCreateInput> =
      'evento_medicao' in changes && changes.evento_medicao
        ? changes.evento_medicao
        : 'created' in changes
          ? changes
          : { created: [], updated: [], deleted: [] };

    const alertasPayloadBruto: SyncContatosAlertasPayload = {
      ...('evento_medicao' in changes ||
      'emergency_contacts' in changes ||
      'alerts' in changes ||
      'alert_dispatches' in changes
        ? (changes as SyncContatosAlertasPayload)
        : {}),
      ...(extraPayload ?? {}),
    };

    const alertasPayload = aplicarClienteNoPayloadAlertas(alertasPayloadBruto, idCliente);

    const { created, updated, deleted } = medicoesChanges;
    const operacoes: Prisma.PrismaPromise<unknown>[] = [];

    if (created.length > 0) {
      const recordsToCreate = created.map((record) => ({
        id_evento_medicao: record.id_evento_medicao ?? (record as { id?: string }).id,
        id_cliente: idCliente,
        id_tipo_medicao: record.id_tipo_medicao,
        data_hora_do_evento: new Date(record.data_hora_do_evento),
        fhir_observation_payload: record.fhir_observation_payload,
      }));

      operacoes.push(
        prisma.eventoMedicao.createMany({
          data: recordsToCreate,
          skipDuplicates: true,
        }),
      );
    }

    if (updated.length > 0) {
      for (const record of updated) {
        const idEvento = record.id_evento_medicao ?? (record as { id?: string }).id;

        operacoes.push(
          prisma.eventoMedicao.updateMany({
            where: {
              id_evento_medicao: idEvento,
              id_cliente: idCliente,
            },
            data: {
              id_tipo_medicao: record.id_tipo_medicao,
              data_hora_do_evento: new Date(record.data_hora_do_evento),
              fhir_observation_payload: record.fhir_observation_payload,
            },
          }),
        );
      }
    }

    if (deleted.length > 0) {
      operacoes.push(
        prisma.eventoMedicao.updateMany({
          where: {
            id_evento_medicao: { in: deleted },
            id_cliente: idCliente,
          },
          data: {
            deleted_at: new Date(),
          },
        }),
      );
    }

    // Chamada corrigida com isolamento de cliente para contatos e alertas
    const operacoesAlertas = montarOperacoesSyncAlertas(prisma, alertasPayload, idCliente);
    operacoes.push(...operacoesAlertas);

    if (operacoes.length > 0) {
      await prisma.$transaction(operacoes);
    }
  }
}