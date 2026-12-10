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
  possuiAlteracoesParaPush,
  type SyncTableChanges,
} from './syncMappers';

const PULL_TIMEOUT_MS = 8_000;
const PUSH_TIMEOUT_MS = 15_000;

let syncEmAndamento: Promise<boolean> | null = null;
let syncPendente = false;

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
    console.log('[SYNC] Ignorado: Platform.OS === web');
    return Promise.resolve(false);
  }

  if (syncEmAndamento) {
    syncPendente = true;
    return syncEmAndamento;
  }

  syncEmAndamento = (async () => {
    const netState = await NetInfo.fetch();
    // Em testes via IP local (LAN), isInternetReachable pode vir false mesmo com o backend acessível
    const online = Boolean(netState.isConnected);
    if (!online) {
      console.log('[SYNC] Abortado: dispositivo offline', netState);
      return false;
    }

    const token = await lerToken();
    if (!token) {
      console.log('[SYNC] Abortado: token JWT ausente no storage');
      return false;
    }

    console.log('[SYNC] Iniciando synchronize...');

    await synchronize({
      database,
      sendCreatedAsUpdated: true,

      pullChanges: async ({ lastPulledAt }) => {
        const urlParams = lastPulledAt ? `?last_pulled_at=${lastPulledAt}` : '';
        console.log(`[SYNC] GET /sync${urlParams}`);

        const response = await fetchComTimeout(`/sync${urlParams}`, {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          timeoutMs: PULL_TIMEOUT_MS,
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

      pushChanges: async ({ changes, lastPulledAt }) => {
        const payloadBackend = montarPayloadPushBackend(
          changes as Record<string, SyncTableChanges | undefined>,
          lastPulledAt,
        );

        if (!possuiAlteracoesParaPush(payloadBackend)) {
          console.log('[SYNC] Push ignorado: nenhuma alteração local pendente');
          return;
        }

        console.log('[SYNC] POST /sync com push_id:', payloadBackend.push_id);

        const response = await fetchComTimeout('/sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'X-Idempotency-Key': payloadBackend.push_id,
          },
          body: JSON.stringify(payloadBackend),
          timeoutMs: PUSH_TIMEOUT_MS,
        });

        if (!response.ok) {
          await tratarErroResposta(response, 'PUSH');
        }
      },
    });

    console.log('[SYNC] Concluído com sucesso');
    return true;
  })().finally(() => {
    syncEmAndamento = null;
    if (syncPendente) {
      syncPendente = false;
      void syncData().catch((err) => console.log('Sync pendente (reagendado):', err));
    }
  });

  return syncEmAndamento;
}