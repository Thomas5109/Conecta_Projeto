import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Alert, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import MainScreenLayout from '../components/MainScreenLayout';
import CampoGlicose from '../components/CampoGlicose';
import ContextoRefeicaoSelector from '../components/ContextoRefeicaoSelector';
import PressureReadingFields from '../components/PressureReadingFields';
import AlertaRiscoModal from '../components/AlertaRiscoModal';
import { atualizarMedicao, excluirMedicao, observarTodasMedicoes } from '../database/helpers/measurementRepository';
import { lerPerfilReferenciaGlicose } from '../services/storage/localData';
import { syncData } from '../services/sync';
import { localDataStyles as styles } from '../theme/localDataStyles';
import { colors } from '../theme/colors';
import type { MedicaoLocal } from '../types/localData.types';
import type { ContextoGlicose, PerfilReferenciaGlicose } from '../types/glicose.types';
import { classificarGlicose } from '../utils/glicoseReference';

const PRESSAO_SISTOLICA_RISCO_MIN = 180;
const PRESSAO_DIASTOLICA_RISCO_MIN = 120;
const LIMITE_PRESSAO_ABREVIADA = 30;
const FATOR_CONVERSAO_PRESSAO_ABREVIADA = 10;

interface RascunhoEdicao {
    valor: string;
    pressaoDiastolica: string;
    contexto: ContextoGlicose;
    perfil: PerfilReferenciaGlicose | null;
}

interface EstadoAvisoRisco {
    visivel: boolean;
    tituloMedicao: string;
    valorMedicao: string;
    motivoRisco: string;
    sincronizado: boolean;
}

function rotuloContexto(contexto: ContextoGlicose): string {
    if (contexto === 'JEJUM' || contexto === 'ANTES_REFEICAO') return 'Antes de comer';
    if (contexto === 'UMA_HORA_APOS_REFEICAO' || contexto === 'DUAS_HORAS_APOS_REFEICAO') return 'Após comer';
    return contexto === 'ANTES_DORMIR' ? 'Ao deitar' : 'Outro momento';
}

function extrairTrechosNumericos(valorFormatado: string): string[] {
    return valorFormatado.match(/\d+(?:[.,]\d+)?/g) ?? [];
}

function isPressaoAnomala(medicao: MedicaoLocal): boolean {
    if (medicao.tipo !== 'Pressão') return false;

    const [sistolicaTexto, diastolicaTexto] = extrairTrechosNumericos(medicao.valor);
    if (!sistolicaTexto || !diastolicaTexto) return false;

    const sistolica = Number(sistolicaTexto.replace(',', '.'));
    const diastolica = Number(diastolicaTexto.replace(',', '.'));
    if (!Number.isFinite(sistolica) || !Number.isFinite(diastolica)) return false;

    return (
        sistolica >= PRESSAO_SISTOLICA_RISCO_MIN ||
        diastolica >= PRESSAO_DIASTOLICA_RISCO_MIN
    );
}

function isMedicaoAnomala(medicao: MedicaoLocal): boolean {
    if (medicao.tipo === 'Glicose') {
        return medicao.classificacao?.status === 'ACIMA_DA_META';
    }

    return isPressaoAnomala(medicao);
}

export default function HistoricoScreen() {
    const [medicoes, setMedicoes] = useState<MedicaoLocal[]>([]);
    const [erro, setErro] = useState('');
    const [edicao, setEdicao] = useState<MedicaoLocal | null>(null);
    const [rascunho, setRascunho] = useState<RascunhoEdicao | null>(null);
    const [salvando, setSalvando] = useState(false);
    const [avisoRisco, setAvisoRisco] = useState<EstadoAvisoRisco>({
        visivel: false,
        tituloMedicao: '',
        valorMedicao: '',
        motivoRisco: '',
        sincronizado: false,
    });

    useEffect(() => {
        const subscription = observarTodasMedicoes().subscribe((listaAtualizada) => {
            setMedicoes(listaAtualizada);
            setErro('');
        });
        return () => subscription.unsubscribe();
    }, []);

    useFocusEffect(useCallback(() => {
        if (!edicao || edicao.tipo !== 'Glicose') return;
        let ativo = true;
        void lerPerfilReferenciaGlicose().then((perfil) => {
            if (ativo) setRascunho((atual) => (atual ? { ...atual, perfil } : atual));
        });
        return () => { ativo = false; };
    }, [edicao]));

    async function abrirEdicao(medicao: MedicaoLocal) {
        setErro('');
        setEdicao(medicao);
        const perfil = medicao.tipo === 'Glicose' ? await lerPerfilReferenciaGlicose() : null;
        const valores = extrairTrechosNumericos(medicao.valor);
        const contexto = medicao.contexto === 'UMA_HORA_APOS_REFEICAO' || medicao.contexto === 'DUAS_HORAS_APOS_REFEICAO'
            ? 'UMA_HORA_APOS_REFEICAO'
            : 'JEJUM';
        setRascunho({ valor: valores[0] ?? '', pressaoDiastolica: valores[1] ?? '', contexto, perfil });
    }

    async function salvarEdicao() {
        if (!edicao || !rascunho || salvando) return;
        setErro('');
        setSalvando(true);

        try {
            let isCritico = false;
            let tituloMedicao = '';
            let valorMedicao = '';
            let motivoRisco = '';

            if (edicao.tipo === 'Glicose') {
                if (!rascunho.perfil) {
                    setErro('Defina o perfil de referência em Configurações para classificar esta medição.');
                    return;
                }
                const valorMgDl = Number(rascunho.valor.replace(',', '.'));
                if (!Number.isFinite(valorMgDl) || valorMgDl <= 0) {
                    setErro('Informe um valor de glicose válido.');
                    return;
                }

                const classificacao = classificarGlicose(valorMgDl, rascunho.perfil, rascunho.contexto);
                isCritico = classificacao.status === 'ACIMA_DA_META' || classificacao.status === 'ABAIXO_DA_META';
                tituloMedicao = 'Glicemia fora da meta de referência';
                valorMedicao = `${valorMgDl} mg/dL`;
                motivoRisco = `${classificacao.rotulo} (${classificacao.faixa})`;

                await atualizarMedicao(edicao.id, {
                    tipo: 'Glicose',
                    valorMgDl,
                    contexto: rascunho.contexto,
                    perfilReferencia: rascunho.perfil,
                    classificacao,
                    isCritico,
                });
            } else {
                let sistolica = Number(rascunho.valor.replace(',', '.'));
                let diastolica = Number(rascunho.pressaoDiastolica.replace(',', '.'));
                if (!Number.isFinite(sistolica) || !Number.isFinite(diastolica) || sistolica <= 0 || diastolica <= 0) {
                    setErro('Informe os valores sistólico e diastólico.');
                    return;
                }
                if (sistolica < LIMITE_PRESSAO_ABREVIADA) sistolica *= FATOR_CONVERSAO_PRESSAO_ABREVIADA;
                if (diastolica < LIMITE_PRESSAO_ABREVIADA) diastolica *= FATOR_CONVERSAO_PRESSAO_ABREVIADA;

                isCritico = sistolica >= PRESSAO_SISTOLICA_RISCO_MIN || diastolica >= PRESSAO_DIASTOLICA_RISCO_MIN;
                tituloMedicao = 'Pressão arterial em nível crítico';
                valorMedicao = `${sistolica}/${diastolica} mmHg`;
                motivoRisco = 'Pressão muito elevada';
                await atualizarMedicao(edicao.id, { tipo: 'Pressão', sistolica, diastolica, isCritico });
            }

            let sincronizado = false;
            try {
                sincronizado = await syncData();
            } catch (syncError) {
                console.log('Sync pendente (edição):', syncError);
            }

            setEdicao(null);
            setRascunho(null);
            if (isCritico) {
                setAvisoRisco({ visivel: true, tituloMedicao, valorMedicao, motivoRisco, sincronizado });
            } else {
                Alert.alert(
                    'Medição atualizada',
                    sincronizado
                        ? 'As alterações foram salvas e sincronizadas com a nuvem.'
                        : 'As alterações foram salvas neste aparelho e aguardam sincronização.',
                );
            }
        } catch {
            setErro('Não foi possível atualizar a medição.');
        } finally {
            setSalvando(false);
        }
    }

    function confirmarExclusao(medicao: MedicaoLocal) {
        Alert.alert('Excluir medição?', 'Este registro será removido do histórico deste aparelho.', [
            { text: 'Cancelar', style: 'cancel' },
            {
                text: 'Excluir',
                style: 'destructive',
                onPress: () => {
                    void excluirMedicao(medicao.id)
                        .then(() => Alert.alert('Medição excluída', 'O registro foi removido deste aparelho.'))
                        .catch(() => setErro('Não foi possível excluir a medição.'));
                },
            },
        ]);
    }

    function fecharEdicao() {
        setEdicao(null);
        setRascunho(null);
        setErro('');
    }

    return (
        <MainScreenLayout>
            <Text style={styles.titulo}>Histórico</Text>
            <Text style={styles.subtitulo}>Suas medições recentes</Text>
            {erro !== '' && !edicao && <Text style={styles.erro} accessibilityRole="alert">{erro}</Text>}

            {medicoes.length === 0 ? (
                <Text style={styles.textoVazio}>Nenhuma medição registrada ainda.</Text>
            ) : medicoes.map((medicao) => {
                const partesValor = medicao.valor.match(/^(.*?)\s*(mg\/dL|mmHg)$/);
                const medicaoAnomala = isMedicaoAnomala(medicao);
                return (
                    <View key={medicao.id} style={[styles.cartao, medicaoAnomala && styles.cartaoAlertaMeta]}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                            <Text style={[styles.tituloCartao, { fontSize: 18 }, medicaoAnomala && styles.tituloMetaAlta]}>
                                {medicao.tipo === 'Glicose' ? 'Glicose' : 'Pressão arterial'}
                            </Text>
                            <Text style={[styles.texto, { marginTop: 0, fontSize: 13 }]}>{medicao.data}</Text>
                        </View>
                        <Text style={styles.valorMedicao}>
                            {partesValor?.[1] ?? medicao.valor}
                            {partesValor?.[2] && <Text style={styles.unidadeMedicao}> {partesValor[2]}</Text>}
                        </Text>
                        {medicaoAnomala && <View style={styles.badgeRisco}><Text style={styles.textoBadgeRisco}>Alerta de risco</Text></View>}
                        {medicao.contexto && <Text style={styles.texto}>{rotuloContexto(medicao.contexto)}</Text>}
                        <View style={[styles.linha, { marginTop: 12 }]}>
                            <Pressable style={[styles.botaoAcao, { flex: 1 }]} onPress={() => void abrirEdicao(medicao)} accessibilityRole="button">
                                <Text style={styles.textoBotaoAcao}>Editar</Text>
                            </Pressable>
                            <Pressable style={[styles.botaoAcao, styles.botaoAcaoPerigo, { flex: 1 }]} onPress={() => confirmarExclusao(medicao)} accessibilityRole="button">
                                <Text style={[styles.textoBotaoAcao, styles.textoBotaoAcaoPerigo]}>Excluir</Text>
                            </Pressable>
                        </View>
                    </View>
                );
            })}

            <Modal visible={edicao !== null} transparent animationType="slide" onRequestClose={fecharEdicao}>
                <View style={{ flex: 1, justifyContent: 'center', backgroundColor: '#17203B99', padding: 18 }}>
                    <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: '92%', backgroundColor: colors.surface, borderRadius: 26, padding: 22 }}>
                        <Text style={styles.titulo}>Editar medição</Text>
                        {edicao && rascunho && <>
                            {edicao.tipo === 'Glicose' && <Text style={styles.rotulo}>Valor da glicose (mg/dL)</Text>}
                            {edicao.tipo === 'Glicose' && (
                                <CampoGlicose
                                    style={{ marginBottom: 20 }}
                                    value={rascunho.valor}
                                    onChangeText={(valor) => setRascunho({ ...rascunho, valor })}
                                    editable={!salvando}
                                    accessibilityLabel="Valor da glicose em miligramas por decilitro"
                                />
                            )}
                            {edicao.tipo === 'Pressão' && <PressureReadingFields
                                systolic={rascunho.valor}
                                diastolic={rascunho.pressaoDiastolica}
                                onSystolicChange={(valor) => setRascunho({ ...rascunho, valor })}
                                onDiastolicChange={(pressaoDiastolica) => setRascunho({ ...rascunho, pressaoDiastolica })}
                                editable={!salvando}
                            />}
                            {edicao.tipo === 'Glicose' && <ContextoRefeicaoSelector
                                valor={rascunho.contexto}
                                onChange={(contexto) => setRascunho({ ...rascunho, contexto })}
                                disabled={salvando}
                            />}
                        </>}
                        {edicao && erro !== '' && <Text style={styles.erro} accessibilityRole="alert">{erro}</Text>}
                        <Pressable style={[styles.botao, { marginTop: 22 }]} onPress={() => void salvarEdicao()} disabled={salvando} accessibilityRole="button">
                            <Text style={styles.textoBotao}>{salvando ? 'Salvando…' : 'Salvar alterações'}</Text>
                        </Pressable>
                        <Pressable style={styles.botaoSecundario} onPress={fecharEdicao} accessibilityRole="button">
                            <Text style={styles.textoBotaoSecundario}>Cancelar</Text>
                        </Pressable>
                    </ScrollView>
                </View>
            </Modal>

            <AlertaRiscoModal
                visivel={avisoRisco.visivel}
                tituloMedicao={avisoRisco.tituloMedicao}
                valorMedicao={avisoRisco.valorMedicao}
                motivoRisco={avisoRisco.motivoRisco}
                sincronizado={avisoRisco.sincronizado}
                onFechar={() => setAvisoRisco((atual) => ({ ...atual, visivel: false }))}
                onVerHistorico={() => setAvisoRisco((atual) => ({ ...atual, visivel: false }))}
            />
        </MainScreenLayout>
    );
}