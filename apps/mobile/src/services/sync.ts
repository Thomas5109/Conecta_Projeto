import { Alert, Platform } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { synchronize } from '@nozbe/watermelondb/sync';
import database from '../database/database';
import { lerToken, removerToken } from './storage/tokenStorage';
import { fetchComTimeout } from './api/apiTimeout';
import {
  criarTabelaVazia,
  filtrarLotePull,
  mapearContatoServidorParaLocal,
  mapearDisparoServidorParaLocal,
  mapearMedicaoServidorParaLocal,
  montarPayloadPushBackend,
  type SyncTableChanges,
} from './syncMappers';

const SYNC_TIMEOUT_MS = 6_000;

let syncEmAndamento: Promise<boolean> | null = null;

async function tratarErroResposta(
  response: Response,
  etapa: 'PULL' | 'PUSH',
): Promise<never> {
  if (response.status === 401) {
    await removerToken();
    const mensagem =
      'Sua sessão expirou. Entre novamente na sua conta para retomar o backup na nuvem.';
    Alert.alert('Sessão expirada', mensagem);
    throw new Error(mensagem);
  }

  const erroTexto = await response.text();
  throw new Error(`Erro no ${etapa} (${response.status}): ${erroTexto}`);
}

export function syncData(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return Promise.resolve(false);
  }

  if (syncEmAndamento) {
    return syncEmAndamento;
  }

  syncEmAndamento = (async () => {
    const netState = await NetInfo.fetch();
    const online = Boolean(
      netState.isConnected && netState.isInternetReachable !== false,
    );
    if (!online) return false;

    const token = await lerToken();
    if (!token) return false;

    await synchronize({
      database,

      pullChanges: async ({ lastPulledAt }) => {
        const urlParams = lastPulledAt ? `?last_pulled_at=${lastPulledAt}` : '';
        const response = await fetchComTimeout(`/sync${urlParams}`, {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          timeoutMs: SYNC_TIMEOUT_MS,
        });

        if (!response.ok) {
          await tratarErroResposta(response, 'PULL');
        }

        const { changes, timestamp } = await response.json();

        return {
          changes: {
            measurements: filtrarLotePull(
              changes?.evento_medicao,
              (r) => String(r.id_evento_medicao ?? r.id),
              mapearMedicaoServidorParaLocal,
            ),
            alarms: criarTabelaVazia(),
            emergency_contacts: filtrarLotePull(
              changes?.contato_de_emergencia ?? changes?.emergency_contacts,
              (r) => String(r.id_contato_emergencia ?? r.id),
              mapearContatoServidorParaLocal,
            ),
            alerts: criarTabelaVazia(),
            alert_dispatches: filtrarLotePull(
              changes?.envio_alerta ?? changes?.alert_dispatches,
              (r) => String(r.id_envio ?? r.id),
              mapearDisparoServidorParaLocal,
            ),
          },
          timestamp,
        };
      },

      pushChanges: async ({ changes }) => {
        const payloadBackend = montarPayloadPushBackend(
          changes as Record<string, SyncTableChanges | undefined>,
        );

        const response = await fetchComTimeout('/sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payloadBackend),
          timeoutMs: SYNC_TIMEOUT_MS,
        });

        if (!response.ok) {
          await tratarErroResposta(response, 'PUSH');
        }
      },
    });

    return true;
  })().finally(() => {
    syncEmAndamento = null;
  });

  return syncEmAndamento;
}