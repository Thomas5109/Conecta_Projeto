import { Alert, Platform } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { synchronize } from '@nozbe/watermelondb/sync';
import database from '../database/database';
import { lerToken, removerToken } from './storage/tokenStorage';
import { fetchComTimeout } from './api/apiTimeout';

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

// Converte registro do PostgreSQL (evento_medicao) -> SQLite do WatermelonDB (measurements)
function mapearServidorParaLocal(record: any) {
  return {
    id: record.id_evento_medicao ?? record.id,
    cliente_id: record.id_cliente,
    tipo_medicao_id: record.id_tipo_medicao,
    data_hora: new Date(record.data_hora_do_evento).getTime(),
    fhir_payload:
      typeof record.fhir_observation_payload === 'string'
        ? record.fhir_observation_payload
        : JSON.stringify(record.fhir_observation_payload),
    is_critico: Boolean(record.is_critico ?? false),
    sync_status: 'sincronizado',
    created_at: new Date(record.created_at).getTime(),
    updated_at: new Date(record.updated_at).getTime(),
  };
}

function normalizarFhirPressao(fhir: any) {
  if (!fhir || typeof fhir !== 'object') return fhir;

  if (fhir.valueQuantity) {
    fhir.valueQuantity.unit = 'mm[Hg]';
    fhir.valueQuantity.code = 'mm[Hg]';
  }

  if (Array.isArray(fhir.component)) {
    fhir.component = fhir.component.map((comp: any) =>
      comp?.valueQuantity
        ? {
            ...comp,
            valueQuantity: {
              ...comp.valueQuantity,
              unit: 'mm[Hg]',
              code: 'mm[Hg]',
            },
          }
        : comp,
    );
  }

  return fhir;
}

// Converte registro cru do WatermelonDB (measurements) -> Payload esperado pela API (evento_medicao)
function mapearLocalParaServidor(raw: any) {
  const payload =
    typeof raw.fhir_payload === 'string'
      ? JSON.parse(raw.fhir_payload)
      : JSON.parse(JSON.stringify(raw.fhir_payload));

  const fhirNormalizado =
    raw.tipo_medicao_id === 'pressao' ? normalizarFhirPressao(payload) : payload;

  return {
    id_evento_medicao: raw.id,
    id_tipo_medicao: raw.tipo_medicao_id,
    data_hora_do_evento: new Date(raw.data_hora).toISOString(),
    fhir_observation_payload: fhirNormalizado,
  };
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
    const online = Boolean(netState.isConnected && netState.isInternetReachable !== false);

    if (!online) {
      return false;
    }

    const token = await lerToken();

    if (!token) {
      return false;
    }

    await synchronize({
      database,

      // 1. PULL: Baixa de evento_medicao e entrega como measurements para o WatermelonDB
      pullChanges: async ({ lastPulledAt }) => {
        const urlParams = lastPulledAt ? `?last_pulled_at=${lastPulledAt}` : '';

        const response = await fetchComTimeout(`/sync${urlParams}`, {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          timeoutMs: 4000,
        });

        if (!response.ok) {
          await tratarErroResposta(response, 'PULL');
        }

        const { changes, timestamp } = await response.json();
        const eventoMedicao = changes?.evento_medicao ?? {
          created: [],
          updated: [],
          deleted: [],
        };

        const estaAtivo = (record: any) => 
          record.deleted_at == null;
        
        const extrairId = (record: any) =>
          String(record.id_evento_medicao ?? record.id);

        const rawCreated = eventoMedicao.created ?? [];
        const rawUpdated = eventoMedicao.updated ?? [];

        const idsExcluidosNoLote = [...rawCreated, ...rawUpdated]
          .filter((record: any) => !estaAtivo(record))
          .map(extrairId);

        const deletedUnicos = Array.from(
          new Set([
            ...(eventoMedicao.deleted ?? []).map(String),
            ...idsExcluidosNoLote,
          ]),
        );

        return {
          changes: {
            measurements: {
              created: rawCreated.filter(estaAtivo).map(mapearServidorParaLocal),
              updated: rawUpdated.filter(estaAtivo).map(mapearServidorParaLocal),
              deleted: deletedUnicos,
            },
            alarms: {
              created: [],
              updated: [],
              deleted: [],
            },
          },
          timestamp,
        };
      },

      // 2. PUSH: Extrai measurements locais e envia como evento_medicao para o Fastify
      pushChanges: async ({ changes }) => {
        const measurements = (changes as any)?.measurements ?? {
          created: [],
          updated: [],
          deleted: [],
        };

        const payloadBackend = {
          changes: {
            evento_medicao: {
              created: (measurements.created ?? []).map(mapearLocalParaServidor),
              updated: (measurements.updated ?? []).map(mapearLocalParaServidor),
              deleted: measurements.deleted ?? [],
            },
          },
        };

        const response = await fetchComTimeout('/sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payloadBackend),
          timeoutMs: 4000,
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