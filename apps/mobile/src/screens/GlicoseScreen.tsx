import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../types/navigation.types';
import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import MainScreenLayout from '../components/MainScreenLayout';
import PerfilReferenciaCard from '../components/PerfilReferenciaCard';
import AlertaRiscoModal from '../components/AlertaRiscoModal';
import { localDataStyles as styles } from '../theme/localDataStyles';
import { colors } from '../theme/colors';
import { salvarMedicaoGlicose } from '../database/helpers/measurementRepository';
import {
    CONTEXTOS_GLICOSE,
    classificarGlicose,
} from '../utils/glicoseReference';
import type {
    ContextoGlicose,
    PerfilReferenciaGlicose,
    ResultadoReferenciaGlicose,
} from '../types/glicose.types';
import {
    lerPerfilReferenciaGlicose,
    lerUsuario,
} from '../services/storage/localData';
import { syncData } from '../services/sync';

interface EstadoAvisoRisco {
    visivel: boolean;
    valorMedicao: string;
    motivoRisco: string;
    sincronizado: boolean;
}

function avaliarRiscoGlicose(valor: number): { isCritico: boolean; motivo: string } {
    if (valor < 70) {
        return { isCritico: true, motivo: 'Hipoglicemia (glicose muito baixa)' };
    }
    if (valor >= 250) {
        return { isCritico: true, motivo: 'Hiperglicemia crítica (glicose muito elevada)' };
    }
    return { isCritico: false, motivo: '' };
}

export default function GlicoseScreen() {
    const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
    const [valor, setValor] = useState('');
    const [contexto, setContexto] = useState<ContextoGlicose | null>(null);
    const [perfil, setPerfil] = useState<PerfilReferenciaGlicose | null>(null);
    const [perfilCarregado, setPerfilCarregado] = useState(false);
    const [idCliente, setIdCliente] = useState('local');
    const [nomePaciente, setNomePaciente] = useState<string | undefined>(undefined);
    const [erro, setErro] = useState('');
    const [carregando, setCarregando] = useState(false);
    const [avisoRisco, setAvisoRisco] = useState<EstadoAvisoRisco>({
        visivel: false,
        valorMedicao: '',
        motivoRisco: '',
        sincronizado: false,
    });

    useFocusEffect(useCallback(() => {
        let ativo = true;
        void Promise.all([lerPerfilReferenciaGlicose(), lerUsuario()])
            .then(([perfilSalvo, usuario]) => {
                if (!ativo) return;
                setPerfil(perfilSalvo);
                if (usuario?.idCliente != null) setIdCliente(String(usuario.idCliente));
                if (usuario?.nome) setNomePaciente(usuario.nome);
            })
            .catch(() => {
                if (ativo) setErro('Não foi possível carregar as preferências de glicose.');
            })
            .finally(() => {
                if (ativo) setPerfilCarregado(true);
            });
        return () => {
            ativo = false;
        };
    }, []));

    const numeroAtual = valor.trim() ? Number(valor.replace(',', '.')) : NaN;
    const resultadoAtual =
        Number.isFinite(numeroAtual) && numeroAtual > 0 && perfil && contexto
            ? classificarGlicose(numeroAtual, perfil, contexto)
            : null;

    async function registrar(
        numero: number,
        contextoSelecionado: ContextoGlicose,
        perfilSelecionado: PerfilReferenciaGlicose,
        resultado: ResultadoReferenciaGlicose,
        risco: { isCritico: boolean; motivo: string },
    ) {
        if (carregando) return;
        setCarregando(true);

        try {
            // 1. Aguarda apenas a gravação no WatermelonDB (poucos ms)
            await salvarMedicaoGlicose(
                numero,
                idCliente,
                contextoSelecionado,
                perfilSelecionado,
                resultado,
                risco.isCritico,
                nomePaciente,
            );

            // 2. Dispara a sincronização em segundo plano sem travar a interface
            void syncData()
                .then((ok) => {
                    if (ok && risco.isCritico) {
                        setAvisoRisco((prev) => (prev.visivel ? { ...prev, sincronizado: true } : prev));
                    }
                })
                .catch((err) => {
                    console.log('Sync pendente (glicose):', err);
                });

            // 3. Limpa o formulário e exibe o feedback imediatamente
            setValor('');
            setContexto(null);

            if (risco.isCritico) {
                setAvisoRisco({
                    visivel: true,
                    valorMedicao: `${numero} mg/dL`,
                    motivoRisco: risco.motivo,
                    sincronizado: false,
                });
            } else {
                Alert.alert(
                    'Medição salva',
                    'O registro foi guardado neste aparelho e será sincronizado automaticamente.',
                    [{ text: 'Ver histórico', onPress: () => navigation.navigate('Historico') }, { text: 'OK' }],
                );
            }
        } catch {
            setErro('Não foi possível salvar a medição no banco local.');
        } finally {
            setCarregando(false);
        }
    }

    function processarMedicao() {
        if (carregando) return;
        setErro('');
        const numero = Number(valor.replace(',', '.'));
        if (!valor.trim() || !Number.isFinite(numero) || numero <= 0) {
            setErro('Informe um valor de glicose válido.');
            return;
        }
        if (!perfil) {
            setErro('Selecione seu perfil de referência.');
            return;
        }
        if (!contexto) {
            setErro('Selecione o contexto da medição antes de salvar.');
            return;
        }

        const classificacao = classificarGlicose(numero, perfil, contexto);
        const risco = avaliarRiscoGlicose(numero);

        if (risco.isCritico) {
            Alert.alert(
                'Atenção: Valor de Risco',
                `A medição de ${numero} mg/dL indica ${risco.motivo.toLowerCase()}. Tem certeza que digitou o valor corretamente?`,
                [
                    { text: 'Não, vou corrigir', style: 'cancel' },
                    {
                        text: 'Sim, salvar',
                        style: 'destructive',
                        onPress: () => void registrar(numero, contexto, perfil, classificacao, risco),
                    },
                ],
            );
        } else {
            void registrar(numero, contexto, perfil, classificacao, risco);
        }
    }

    return (
        <MainScreenLayout>
            <Text style={styles.titulo}>Registrar glicose</Text>
            <Text style={styles.subtitulo}>A medição ficará salva neste aparelho; a sincronização será indicada no histórico.</Text>

            <PerfilReferenciaCard
                perfil={perfil}
                onAlterar={() => navigation.navigate('Configuracoes')}
            />
            {!perfil && perfilCarregado && (
                <Text style={styles.erro}>Defina seu perfil em Configurações antes de registrar a glicose.</Text>
            )}

            <Text style={styles.rotulo}>Valor da glicose (mg/dL)</Text>
            <TextInput
                style={styles.entrada}
                placeholder="Ex.: 105"
                placeholderTextColor={colors.placeholder}
                value={valor}
                onChangeText={setValor}
                keyboardType="decimal-pad"
                editable={!carregando}
                accessibilityLabel="Valor da glicose em miligramas por decilitro"
            />

            <Text style={[styles.rotulo, { marginTop: 28 }]}>Quando foi feita a medição?</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {CONTEXTOS_GLICOSE.map((opcao) => {
                    const selecionado = contexto === opcao.valor;
                    return (
                        <Pressable
                            key={opcao.valor}
                            style={[
                                styles.chip,
                                { flexBasis: '47%', flexGrow: 1, minHeight: 52 },
                                selecionado && styles.chipSelecionado,
                            ]}
                            onPress={() => {
                                setContexto(opcao.valor);
                                setErro('');
                            }}
                            disabled={carregando}
                            accessibilityRole="button"
                            accessibilityState={{ selected: selecionado }}
                        >
                            <Text
                                style={[
                                    styles.textoChip,
                                    selecionado && styles.textoChipSelecionado,
                                ]}
                            >
                                {opcao.rotulo}
                            </Text>
                        </Pressable>
                    );
                })}
            </View>

            {resultadoAtual && (
                <View style={[styles.cartao, { marginTop: 20 }, resultadoAtual.status === 'ACIMA_DA_META' && styles.cartaoAlertaMeta]}>
                    <Text
                        style={[
                            styles.tituloCartao,
                            resultadoAtual.status === 'DENTRO_DA_META'
                                ? { color: colors.primary }
                                : resultadoAtual.status === 'SEM_FAIXA'
                                  ? { color: colors.textSecondary }
                                : { color: colors.error },
                        ]}
                    >
                        {resultadoAtual.rotulo}
                    </Text>
                    <Text style={styles.texto}>Faixa de referência: {resultadoAtual.faixa}</Text>
                </View>
            )}

            {erro !== '' && <Text style={styles.erro} accessibilityRole="alert">{erro}</Text>}
            <Pressable
                style={[styles.botao, carregando && { opacity: 0.7 }]}
                onPress={processarMedicao}
                disabled={carregando || !perfilCarregado}
                accessibilityRole="button"
            >
                <Text style={styles.textoBotao}>{carregando ? 'Salvando…' : 'Salvar medição'}</Text>
            </Pressable>

            <AlertaRiscoModal
                visivel={avisoRisco.visivel}
                tituloMedicao="Glicemia em nível de risco"
                valorMedicao={avisoRisco.valorMedicao}
                motivoRisco={avisoRisco.motivoRisco}
                sincronizado={avisoRisco.sincronizado}
                onFechar={() => setAvisoRisco((prev) => ({ ...prev, visivel: false }))}
                onVerHistorico={() => {
                    setAvisoRisco((prev) => ({ ...prev, visivel: false }));
                    navigation.navigate('Historico');
                }}
            />
        </MainScreenLayout>
    );
}