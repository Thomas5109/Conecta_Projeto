import type { MedicaoLocal } from '../../types/localData.types';
import type {
    ContextoGlicose,
    PerfilReferenciaGlicose,
    ResultadoReferenciaGlicose,
} from '../../types/glicose.types';
import { formatarDataHoraCurta } from '../../utils/dateTime';

type Listener = (medicoes: MedicaoLocal[]) => void;

let medicoesMemoria: MedicaoLocal[] = [];
const listeners = new Set<Listener>();

function notificarListeners(): void {
    const snapshot = [...medicoesMemoria];
    listeners.forEach((listener) => listener(snapshot));
}

export async function salvarMedicaoGlicose(
    valorMgDl: number,
    _idCliente: string,
    contexto: ContextoGlicose,
    perfilReferencia: PerfilReferenciaGlicose,
    classificacao: ResultadoReferenciaGlicose,
    _isCritico = false,
) {
    const agora = new Date();
    const novaMedicao: MedicaoLocal = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        tipo: 'Glicose',
        valor: `${valorMgDl} mg/dL`,
        data: formatarDataHoraCurta(agora),
        dataIso: agora.toISOString(),
        statusSincronizacao: 'PENDENTE',
        contexto,
        perfilReferencia,
        classificacao,
    };

    medicoesMemoria = [novaMedicao, ...medicoesMemoria];
    notificarListeners();
    return { id: novaMedicao.id };
}

export async function salvarMedicaoPressao(
    sistolica: number,
    diastolica: number,
    _idCliente: string,
    _isCritico = false,
) {
    const agora = new Date();
    const novaMedicao: MedicaoLocal = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        tipo: 'Pressão',
        valor: `${sistolica} / ${diastolica} mmHg`,
        data: formatarDataHoraCurta(agora),
        dataIso: agora.toISOString(),
        statusSincronizacao: 'PENDENTE',
    };

    medicoesMemoria = [novaMedicao, ...medicoesMemoria];
    notificarListeners();
    return { id: novaMedicao.id };
}

export async function listarTodasMedicoes(): Promise<MedicaoLocal[]> {
    return [...medicoesMemoria];
}

export function observarTodasMedicoes() {
    return {
        subscribe(observerOrNext: Listener | { next?: Listener }) {
            const nextFn =
                typeof observerOrNext === 'function'
                    ? observerOrNext
                    : observerOrNext?.next;

            if (nextFn) {
                nextFn([...medicoesMemoria]);
                listeners.add(nextFn);
            }

            return {
                unsubscribe() {
                    if (nextFn) {
                        listeners.delete(nextFn);
                    }
                },
            };
        },
    };
}

export type DadosEdicaoMedicao =
    | {
          tipo: 'Glicose';
          valorMgDl: number;
          contexto: ContextoGlicose;
          perfilReferencia: PerfilReferenciaGlicose;
          classificacao: ResultadoReferenciaGlicose;
      }
    | { tipo: 'Pressão'; sistolica: number; diastolica: number };

export async function atualizarMedicao(id: string, dados: DadosEdicaoMedicao): Promise<void> {
    medicoesMemoria = medicoesMemoria.map((item) => {
        if (item.id !== id) return item;

        if (dados.tipo === 'Glicose') {
            return {
                ...item,
                tipo: 'Glicose',
                valor: `${dados.valorMgDl} mg/dL`,
                contexto: dados.contexto,
                perfilReferencia: dados.perfilReferencia,
                classificacao: dados.classificacao,
                statusSincronizacao: 'PENDENTE',
            };
        }

        return {
            ...item,
            tipo: 'Pressão',
            valor: `${dados.sistolica} / ${dados.diastolica} mmHg`,
            contexto: undefined,
            perfilReferencia: undefined,
            classificacao: undefined,
            statusSincronizacao: 'PENDENTE',
        };
    });

    notificarListeners();
}

export async function excluirMedicao(id: string): Promise<void> {
    medicoesMemoria = medicoesMemoria.filter((item) => item.id !== id);
    notificarListeners();
}

export async function listarPendentes(): Promise<MedicaoLocal[]> {
    return medicoesMemoria.filter((item) => item.statusSincronizacao === 'PENDENTE');
}

export async function marcarComoEnviado(id: string): Promise<void> {
    medicoesMemoria = medicoesMemoria.map((item) =>
        item.id === id ? { ...item, statusSincronizacao: 'ENVIADO' } : item,
    );
    notificarListeners();
}