import prisma from '../../infrastructure/database/Prisma.database.js';
import { Prisma, EventoMedicao, contato_de_emergencia } from '@prisma/client';
import {
  montarOperacoesSyncAlertas,
  type SyncContatosAlertasPayload,
} from '../alerts/alertSync.repository.js';

export type EventoMedicaoPushInput = Prisma.EventoMedicaoUncheckedCreateInput & {
  readonly id?: string;
};

export type WatermelonPushChanges<T> = {
  readonly created: readonly T[];
  readonly updated: readonly T[];
  readonly deleted: readonly string[];
};

export interface FullSyncPushPayload extends SyncContatosAlertasPayload {
  readonly evento_medicao?: WatermelonPushChanges<EventoMedicaoPushInput>;
}

function extrairIdEvento(record: EventoMedicaoPushInput): string {
  return String(record.id_evento_medicao ?? record.id ?? '').trim();
}

function extrairMudancasMedicoes(
  changes: WatermelonPushChanges<EventoMedicaoPushInput> | FullSyncPushPayload,
): WatermelonPushChanges<EventoMedicaoPushInput> {
  if ('evento_medicao' in changes && changes.evento_medicao) {
    return changes.evento_medicao;
  }
  if ('created' in changes) {
    return changes;
  }
  return { created: [], updated: [], deleted: [] };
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

function montarPayloadAlertasComIsolamento(
  changes: WatermelonPushChanges<EventoMedicaoPushInput> | FullSyncPushPayload,
  medicoesChanges: WatermelonPushChanges<EventoMedicaoPushInput>,
  idCliente: string,
  extraPayload?: SyncContatosAlertasPayload,
): SyncContatosAlertasPayload {
  const payloadBase: SyncContatosAlertasPayload =
    'evento_medicao' in changes ||
    'emergency_contacts' in changes ||
    'alerts' in changes ||
    'alert_dispatches' in changes
      ? (changes as SyncContatosAlertasPayload)
      : {};

  const payloadCombinado: SyncContatosAlertasPayload = {
    ...payloadBase,
    ...(extraPayload ?? {}),
    evento_medicao: {
      created: medicoesChanges.created.map((record) => ({
        id_evento_medicao: extrairIdEvento(record),
      })),
      deleted: medicoesChanges.deleted,
    },
  };

  return aplicarClienteNoPayloadAlertas(payloadCombinado, idCliente);
}

export class EventoMedicaoRepository {
  async getMeasurementsSince(
    lastPulledAt: Date,
    idCliente: string,
  ): Promise<EventoMedicao[]> {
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
    changes: WatermelonPushChanges<EventoMedicaoPushInput> | FullSyncPushPayload,
    idCliente: string,
    extraPayload?: SyncContatosAlertasPayload,
  ): Promise<void> {
    const medicoesChanges = extrairMudancasMedicoes(changes);
    const alertasPayload = montarPayloadAlertasComIsolamento(
      changes,
      medicoesChanges,
      idCliente,
      extraPayload,
    );

    const { created, updated, deleted } = medicoesChanges;
    const operacoes: Prisma.PrismaPromise<unknown>[] = [];
    const idsEventosCriadosNoLote: string[] = [];

    if (created.length > 0) {
      const recordsToCreate = created
        .map((record) => {
          const idEvento = extrairIdEvento(record);
          if (!idEvento) return null;

          idsEventosCriadosNoLote.push(idEvento);

          return {
            id_evento_medicao: idEvento,
            id_cliente: idCliente,
            id_tipo_medicao: record.id_tipo_medicao,
            data_hora_do_evento: new Date(record.data_hora_do_evento),
            fhir_observation_payload: record.fhir_observation_payload,
          };
        })
        .filter((record): record is NonNullable<typeof record> => record !== null);

      if (recordsToCreate.length > 0) {
        operacoes.push(
          prisma.eventoMedicao.createMany({
            data: recordsToCreate,
            skipDuplicates: true,
          }),
        );
      }
    }

    for (const record of updated) {
      const idEvento = extrairIdEvento(record);
      if (!idEvento) continue;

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

    if (deleted.length > 0) {
      operacoes.push(
        prisma.eventoMedicao.updateMany({
          where: {
            id_evento_medicao: { in: [...deleted] },
            id_cliente: idCliente,
          },
          data: {
            deleted_at: new Date(),
          },
        }),
      );
    }

    const operacoesAlertas = await montarOperacoesSyncAlertas(
      prisma,
      alertasPayload,
      idCliente,
      {
        idsEventosCriadosNoLote,
        estrategiaOrfaos: 'descartar',
      },
    );

    operacoes.push(...operacoesAlertas);

    if (operacoes.length > 0) {
      await prisma.$transaction(operacoes);
    }
  }
}