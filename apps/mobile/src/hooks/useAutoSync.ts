import { useEffect, useRef } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { syncData } from '../services/sync';

const ATRASO_RETOMADA_REDE_MS = 500;

type MotivoAutoSync = 'boot' | 'reconexao' | 'foreground' | 'background';

function dispararSincronizacao(motivo: MotivoAutoSync): void {
  void syncData(motivo).catch((erro) => {
    console.warn(`[AUTO-SYNC] Falha ao sincronizar (${motivo}):`, erro);
  });
}

function normalizarEstadoApp(estado: string | null | undefined): AppStateStatus {
  if (
    estado === 'active' ||
    estado === 'background' ||
    estado === 'inactive' ||
    estado === 'unknown' ||
    estado === 'extension'
  ) {
    return estado;
  }

  return 'unknown';
}

export function useAutoSync(): void {
  const estavaDesconectadoRef = useRef<boolean | null>(null);
  const estadoAppAnteriorRef = useRef<AppStateStatus>(
    normalizarEstadoApp(AppState.currentState),
  );
  const timerRetomadaRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // 1. Dispara ao iniciar o app (cold start)
    dispararSincronizacao('boot');

    // 2. Dispara quando a conexão física (Wi-Fi / dados móveis) é restabelecida
    const removerListenerNetInfo = NetInfo.addEventListener((state) => {
      const estaConectado = Boolean(state.isConnected);

      if (estavaDesconectadoRef.current === null) {
        estavaDesconectadoRef.current = !estaConectado;
        return;
      }

      if (estaConectado && estavaDesconectadoRef.current) {
        dispararSincronizacao('reconexao');
      }

      estavaDesconectadoRef.current = !estaConectado;
    });

    // 3. Dispara ao sair ou retornar ao primeiro plano (background/inactive -> active)
    const assinaturaAppState = AppState.addEventListener('change', (proximoEstado) => {
      const estadoAnterior = estadoAppAnteriorRef.current;
      estadoAppAnteriorRef.current = proximoEstado;

      const retornouAoPrimeiroPlano =
        (estadoAnterior === 'background' || estadoAnterior === 'inactive') &&
        proximoEstado === 'active';

      if (retornouAoPrimeiroPlano) {
        if (timerRetomadaRef.current) {
          clearTimeout(timerRetomadaRef.current);
        }

        // Aguarda o stack de rede do SO acordar antes de validar conexão e abrir socket
        timerRetomadaRef.current = setTimeout(() => {
          timerRetomadaRef.current = null;
          dispararSincronizacao('foreground');
        }, ATRASO_RETOMADA_REDE_MS);
        return;
      }

      if (proximoEstado === 'background') {
        dispararSincronizacao('background');
      }
    });

    return () => {
      removerListenerNetInfo();
      assinaturaAppState.remove();
      if (timerRetomadaRef.current) {
        clearTimeout(timerRetomadaRef.current);
      }
    };
  }, []);
}