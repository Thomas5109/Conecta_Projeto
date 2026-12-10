import { Q, type Model } from '@nozbe/watermelondb';
import database from '../database';
import Alert from '../models/AlertModel';
import AlertDispatch from '../models/AlertDispatchModel';
import EmergencyContact, {
  type CanalComunicacao,
} from '../models/EmergencyContactModel';
import { formatarDataHoraCurta } from '../../utils/dateTime';
import type { ResultadoReferenciaGlicose } from '../../types/glicose.types';

const alertsCollection = database.get<Alert>('alerts');
const dispatchesCollection = database.get<AlertDispatch>('alert_dispatches');
const contactsCollection = database.get<EmergencyContact>('emergency_contacts');

export type DadosMedicaoCritica =
  | {
      tipo: 'GLICOSE';
      valorMgDl: number;
      classificacao: ResultadoReferenciaGlicose;
    }
  | {
      tipo: 'PRESSAO';
      sistolica: number;
      diastolica: number;
    };

export interface PrepararAlertaParams {
  eventoMedicaoId: string;
  clienteId: string;
  nomePaciente?: string;
  dataHora: Date;
  medicao: DadosMedicaoCritica;
}

function normalizarCanalComunicacao(canal?: string | null): CanalComunicacao {
  const valor = String(canal ?? '').trim().toUpperCase();
  if (valor === 'SMS' || valor === 'WHATSAPP') {
    return valor;
  }
  return 'WHATSAPP';
}

function montarTextoNotificacao(
  nomePaciente: string | undefined,
  dataHora: Date,
  medicao: DadosMedicaoCritica,
): string {
  const identificacao = nomePaciente?.trim() || 'Seu familiar/amigo';
  const horario = formatarDataHoraCurta(dataHora);

  if (medicao.tipo === 'GLICOSE') {
    const posicao =
      medicao.classificacao.status === 'ABAIXO_DA_META'
        ? 'abaixo da faixa de referência'
        : 'acima da faixa de referência';
    const condicao = `${posicao} (${medicao.valorMgDl} mg/dL; faixa ${medicao.classificacao.faixa})`;

    return `ALERTA DE SAÚDE: ${identificacao} registrou glicose ${condicao} em ${horario} e precisa de ajuda.`;
  }

  return `ALERTA DE SAÚDE: ${identificacao} registrou pressão arterial crítica (${medicao.sistolica}/${medicao.diastolica} mmHg, muito acima do normal) em ${horario} e precisa de ajuda.`;
}

/**
 * Prepara os registros de Alerta e Envios (1 por contato ativo) para serem
 * gravados junto com a medição dentro do mesmo `database.batch()`.
 */
export async function prepararRegistrosAlertaCritico({
  eventoMedicaoId,
  clienteId,
  nomePaciente,
  dataHora,
  medicao,
}: PrepararAlertaParams): Promise<Model[]> {
  const contatosAtivos = await contactsCollection
    .query(Q.where('cliente_id', clienteId), Q.where('status', 'ATIVO'))
    .fetch();

  // Mantém a cardinalidade 1..* entre AlertaMedicao e EnvioAlerta:
  // se não há contatos ativos cadastrados, não gera alerta órfão.
  if (contatosAtivos.length === 0) {
    return [];
  }

  const textoNotificacao = montarTextoNotificacao(nomePaciente, dataHora, medicao);

  const alertaPreparado = alertsCollection.prepareCreate((alerta) => {
    alerta.eventoMedicaoId = eventoMedicaoId;
    alerta.textoNotificacao = textoNotificacao;
    alerta.dataHoraGeracao = dataHora;
    alerta.statusSincronizacao = 'PENDENTE';
  });

  const enviosPreparados = contatosAtivos.map((contato) =>
    dispatchesCollection.prepareCreate((envio) => {
      envio.alertaId = alertaPreparado.id;
      envio.contatoEmergenciaId = contato.id;
      envio.canalComunicacao = normalizarCanalComunicacao(
        contato.canalPreferencial,
      );
      envio.statusEnvio = 'PENDENTE';
      envio.dataHoraEnvio = null;
      envio.dataHoraRecebimento = null;
      envio.statusSincronizacao = 'PENDENTE';
    }),
  );

  return [alertaPreparado, ...enviosPreparados];
}

export async function listarAlertasPendentes(): Promise<Alert[]> {
  return alertsCollection.query(Q.where('sync_status', 'PENDENTE')).fetch();
}

export async function listarDisparosPendentes(): Promise<AlertDispatch[]> {
  return dispatchesCollection.query(Q.where('sync_status', 'PENDENTE')).fetch();
}