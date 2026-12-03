import { PrismaClient, Prisma } from '@prisma/client';

export interface SyncContatosAlertasPayload {
  emergency_contacts?: {
    created?: Array<{
      id: string;
      cliente_id: string;
      nome: string;
      telefone: string;
      parentesco: string;
      canal_preferencial?: string;
      status: string;
    }>;
    deleted?: string[];
  };
  alerts?: {
    created?: Array<{
      id: string;
      evento_medicao_id: string;
      texto_notificacao: string;
      data_hora_geracao: number;
    }>;
  };
  alert_dispatches?: {
    created?: Array<{
      id: string;
      alerta_id: string;
      contato_emergencia_id: string;
      canal_comunicacao: string;
      status_envio: string;
    }>;
  };
}

export function montarOperacoesSyncAlertas(
  prisma: PrismaClient,
  changes: SyncContatosAlertasPayload,
): Prisma.PrismaPromise<unknown>[] {
  const operacoes: Prisma.PrismaPromise<unknown>[] = [];

  // 1. Contatos de emergência criados no app
  const contatosCriados = changes.emergency_contacts?.created ?? [];
  for (const c of contatosCriados) {
    operacoes.push(
      prisma.contato_de_emergencia.upsert({
        where: { id_contato_emergencia: c.id },
        update: {
          nome: c.nome,
          telefone: c.telefone,
          parentesco: c.parentesco as any,
          canal_preferencial: (c.canal_preferencial ?? 'WHATSAPP') as any,
          status: (c.status ?? 'ATIVO') as any,
          deleted_at: null,
        },
        create: {
          id_contato_emergencia: c.id,
          id_cliente: c.cliente_id,
          nome: c.nome,
          telefone: c.telefone,
          parentesco: c.parentesco as any,
          canal_preferencial: (c.canal_preferencial ?? 'WHATSAPP') as any,
          status: (c.status ?? 'ATIVO') as any,
        },
      }),
    );
  }

  // Contatos removidos no app (soft delete)
  const contatosRemovidos = changes.emergency_contacts?.deleted ?? [];
  if (contatosRemovidos.length > 0) {
    operacoes.push(
      prisma.contato_de_emergencia.updateMany({
        where: { id_contato_emergencia: { in: contatosRemovidos } },
        data: { deleted_at: new Date(), status: 'INATIVO' },
      }),
    );
  }

  // 2. Alertas gerados em medições críticas (deve rodar após eventoMedicao.createMany)
  const alertasCriados = changes.alerts?.created ?? [];
  if (alertasCriados.length > 0) {
    operacoes.push(
      prisma.alerta_medicao.createMany({
        data: alertasCriados.map((a) => ({
          id_alerta: a.id,
          id_evento_medicao: a.evento_medicao_id,
          texto_da_notificacao: a.texto_notificacao,
          data_e_hora_geracao: new Date(a.data_hora_geracao),
        })),
        skipDuplicates: true,
      }),
    );
  }

  // 3. Disparos individuais por contato (entram como 'PENDENTE' para o Worker capturar)
  const enviosCriados = changes.alert_dispatches?.created ?? [];
  if (enviosCriados.length > 0) {
    operacoes.push(
      prisma.envio_alerta.createMany({
        data: enviosCriados.map((e) => ({
          id_envio: e.id,
          id_alerta: e.alerta_id,
          id_contato_emergencia: e.contato_emergencia_id,
          canal_de_comunicacao: (e.canal_comunicacao ?? 'WHATSAPP') as any,
          status_de_envio: 'PENDENTE',
        })),
        skipDuplicates: true,
      }),
    );
  }

  return operacoes;
}