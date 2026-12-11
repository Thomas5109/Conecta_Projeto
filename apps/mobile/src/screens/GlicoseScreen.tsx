import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../types/navigation.types';
import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import MainScreenLayout from '../components/MainScreenLayout';
import ContextoRefeicaoSelector from '../components/ContextoRefeicaoSelector';
import AlertaRiscoModal from '../components/AlertaRiscoModal';
import { localDataStyles as styles } from '../theme/localDataStyles';
import { colors } from '../theme/colors';
import { salvarMedicaoGlicose } from '../database/helpers/measurementRepository';
import { classificarGlicose, PERFIS_REFERENCIA_GLICOSE } from '../utils/glicoseReference';
import {
    converterNumeroEntrada,
    validarLimitesGlicose,
} from '../utils/clinicalValidation';
import type {
    ContextoGlicose,
    PerfilReferenciaGlicose,
    ResultadoReferenciaGlicose,
} from '../types/glicose.types';
import {
    lerPerfilReferenciaGlicose,
    lerUsuario,
    salvarPerfilReferenciaGlicose,
} from '../services/storage/localData';
import { syncData } from '../services/sync';

interface EstadoAvisoRisco {
    visivel: boolean;
    valorMedicao: string;
    motivoRisco: string;
    sincronizado: boolean;
}

function avaliarRiscoGlicose(
    classificacao: ResultadoReferenciaGlicose,
): { isCritico: boolean; motivo: string } {
    if (classificacao.status === 'ABAIXO_DA_META') {
        return {
            isCritico: true,
            motivo: `Abaixo da faixa de referência (${classificacao.faixa})`,
        };
    }
    if (classificacao.status === 'ACIMA_DA_META') {
        return {
            isCritico: true,
            motivo: `Acima da faixa de referência (${classificacao.faixa})`,
        };
    }
    return { isCritico: false, motivo: '' };
}

export default function GlicoseScreen() {
    const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
    const [valor, setValor] = useState('');
    const [contexto, setContexto] = useState<ContextoGlicose>('JEJUM');
    const [perfil, setPerfil] = useState<PerfilReferenciaGlicose | null>(null);
    const [perfilCarregado, setPerfilCarregado] = useState(false);
    const [salvandoPerfil, setSalvandoPerfil] = useState<PerfilReferenciaGlicose | null>(null);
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

    async function selecionarPerfil(novoPerfil: PerfilReferenciaGlicose) {
        if (salvandoPerfil !== null) return;
        setErro('');
        setSalvandoPerfil(novoPerfil);
        try {
            await salvarPerfilReferenciaGlicose(novoPerfil);
            const perfilSalvo = await lerPerfilReferenciaGlicose();
            if (perfilSalvo !== novoPerfil) {
                throw new Error('A preferência não foi confirmada no armazenamento.');
            }
            setPerfil(perfilSalvo);
        } catch {
            setErro('Não foi possível salvar o perfil. Tente novamente.');
        } finally {
            setSalvandoPerfil(null);
        }
    }

    const numeroAtual = converterNumeroEntrada(valor);
    const resultadoAtual =
        validarLimitesGlicose(numeroAtual).valido && perfil && contexto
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

        const validacao = validarLimitesGlicose(numero);
        if (!validacao.valido) {
            setErro(validacao.mensagemErro);
            return;
        }

        setCarregando(true);

        try {
            await salvarMedicaoGlicose(
                numero,
                idCliente,
                contextoSelecionado,
                perfilSelecionado,
                resultado,
                risco.isCritico,
                nomePaciente,
            );

            void syncData()
                .then((ok) => {
                    if (ok && risco.isCritico) {
                        setAvisoRisco((prev) => (prev.visivel ? { ...prev, sincronizado: true } : prev));
                    }
                })
                .catch((err) => {
                    console.log('Sync pendente (glicose):', err);
                });

            setValor('');
            setContexto('JEJUM');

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

        const numero = converterNumeroEntrada(valor);
        const validacao = validarLimitesGlicose(numero);
        if (!validacao.valido) {
            setErro(validacao.mensagemErro);
            return;
        }

        if (!perfil) {
            setErro('Selecione seu perfil de referência.');
            return;
        }

        const classificacao = classificarGlicose(numero, perfil, contexto);
        const risco = avaliarRiscoGlicose(classificacao);

        void registrar(numero, contexto, perfil, classificacao, risco);
    }

    return (
        <MainScreenLayout>
            <Text style={styles.titulo}>Registrar glicose</Text>
            <Text style={styles.subtitulo}>Quanto deu no aparelho?</Text>
            {!perfil && perfilCarregado && (
                <View style={[styles.cartao, { marginBottom: 22 }]}>
                    <Text style={[styles.tituloSecao, { marginTop: 0 }]}>Escolha seu perfil de referência</Text>
                    <Text style={[styles.texto, { marginTop: 0 }]}>Selecione o perfil que será usado para comparar suas medições.</Text>
                    <View style={{ gap: 10, marginTop: 14 }}>
                        {PERFIS_REFERENCIA_GLICOSE.map((opcao) => (
                            <Pressable
                                key={opcao.valor}
                                style={[styles.botaoSecundario, { marginTop: 0 }, salvandoPerfil !== null && { opacity: 0.7 }]}
                                onPress={() => void selecionarPerfil(opcao.valor)}
                                disabled={salvandoPerfil !== null}
                                accessibilityRole="button"
                                accessibilityState={{ disabled: salvandoPerfil !== null }}
                            >
                                <Text style={styles.textoBotaoSecundario}>
                                    {salvandoPerfil === opcao.valor ? 'Salvando…' : opcao.rotulo}
                                </Text>
                            </Pressable>
                        ))}
                    </View>
                </View>
            )}

            <View style={{ position: 'relative', marginBottom: 28 }}>
                <TextInput
                    style={[styles.entrada, { minHeight: 112, borderColor: colors.primary, borderWidth: 3, fontSize: 50, fontWeight: '800', paddingRight: 98 }]}
                    placeholder="105"
                    placeholderTextColor={colors.placeholder}
                    value={valor}
                    onChangeText={(texto) => { setValor(texto); setErro(''); }}
                    keyboardType="decimal-pad"
                    editable={!carregando}
                    accessibilityLabel="Valor da glicose em miligramas por decilitro"
                />
                <Text style={{ position: 'absolute', right: 18, top: 40, color: colors.textSecondary, fontSize: 18 }}>mg/dL</Text>
            </View>

            <ContextoRefeicaoSelector valor={contexto} onChange={(proximo) => { setContexto(proximo); setErro(''); }} disabled={carregando} />

            {resultadoAtual && (
                <View style={[styles.cartao, { marginTop: 20 }, resultadoAtual.status === 'ACIMA_DA_META' && styles.cartaoAlertaMeta]}>
                    <Text style={styles.texto}>Faixa de referência: {resultadoAtual.faixa}</Text>
                </View>
            )}

            {erro !== '' && <Text style={styles.erro} accessibilityRole="alert">{erro}</Text>}
            <Pressable
                style={[styles.botao, { marginTop: 30 }, (carregando || !perfil) && { opacity: 0.7 }]}
                onPress={processarMedicao}
                disabled={carregando || !perfilCarregado || !perfil}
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