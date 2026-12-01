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
import {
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
    const [contexto, setContexto] = useState<ContextoGlicose>('JEJUM');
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
        const numero = Number(valor.replace(',', '.'));
        if (!valor.trim() || !Number.isFinite(numero) || numero <= 0) {
            setErro('Informe um valor de glicose válido.');
            return;
        }
        if (!perfil) {
            setErro('Selecione seu perfil de referência.');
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
            <Text style={styles.subtitulo}>Quanto deu no aparelho?</Text>
            {!perfil && perfilCarregado && (
                <Pressable onPress={() => navigation.navigate('Configuracoes')} accessibilityRole="button">
                    <Text style={styles.erro}>Defina seu perfil em Configurações para salvar a medição.</Text>
                </Pressable>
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
