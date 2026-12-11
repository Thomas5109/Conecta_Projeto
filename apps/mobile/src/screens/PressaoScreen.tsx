import { useCallback, useState } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../types/navigation.types';
import { Pressable, Text, Alert } from 'react-native';
import MainScreenLayout from '../components/MainScreenLayout';
import PressureReadingFields from '../components/PressureReadingFields';
import { localDataStyles as styles } from '../theme/localDataStyles';
import { lerUsuario } from '../services/storage/localData';
import { syncData } from '../services/sync';
import { salvarMedicaoPressao } from '../database/helpers/measurementRepository';
import AlertaRiscoModal from '../components/AlertaRiscoModal';
import {
    converterNumeroEntrada,
    normalizarEscalaPressaoMmHg,
    validarLimitesPressao,
} from '../utils/clinicalValidation';

const LIMIAR_CRISE_SISTOLICA_MMHG = 180;
const LIMIAR_CRISE_DIASTOLICA_MMHG = 120;

export default function PressaoScreen() {
    const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
    const [sistolica, setSistolica] = useState('');
    const [diastolica, setDiastolica] = useState('');
    const [idCliente, setIdCliente] = useState('local');
    const [nomePaciente, setNomePaciente] = useState<string | undefined>(undefined);
    const [erro, setErro] = useState('');
    const [carregando, setCarregando] = useState(false);

    const [avisoRisco, setAvisoRisco] = useState({
        visivel: false,
        valorMedicao: '',
        sincronizado: false,
    });

    useFocusEffect(useCallback(() => {
        let ativo = true;
        void lerUsuario().then((usuario) => {
            if (!ativo) return;
            if (usuario?.idCliente != null) {
                setIdCliente(String(usuario.idCliente));
            }
            if (usuario?.nome) {
                setNomePaciente(usuario.nome);
            }
        });
        return () => { ativo = false; };
    }, []));

    async function registrarNoBancoOffline(sys: number, dia: number, isCritico: boolean) {
        if (carregando) return;

        const validacao = validarLimitesPressao(sys, dia);
        if (!validacao.valido) {
            setErro(validacao.mensagemErro);
            return;
        }

        setCarregando(true);

        try {
            await salvarMedicaoPressao(sys, dia, idCliente, isCritico, nomePaciente);

            void syncData()
                .then((ok) => {
                    if (ok && isCritico) {
                        setAvisoRisco((prev) => (prev.visivel ? { ...prev, sincronizado: true } : prev));
                    }
                })
                .catch((err) => {
                    console.log('Sync pendente (pressão):', err);
                });

            setSistolica('');
            setDiastolica('');

            if (isCritico) {
                setAvisoRisco({
                    visivel: true,
                    valorMedicao: `${sys}/${dia} mmHg`,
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

        const sistolicaBruta = converterNumeroEntrada(sistolica);
        const diastolicaBruta = converterNumeroEntrada(diastolica);

        if (!Number.isFinite(sistolicaBruta) || !Number.isFinite(diastolicaBruta)) {
            setErro('Informe valores válidos para as pressões máxima e mínima.');
            return;
        }

        const sistolicaNormalizada = normalizarEscalaPressaoMmHg(sistolicaBruta);
        const diastolicaNormalizada = normalizarEscalaPressaoMmHg(diastolicaBruta);

        const validacao = validarLimitesPressao(sistolicaNormalizada, diastolicaNormalizada);
        if (!validacao.valido) {
            setErro(validacao.mensagemErro);
            return;
        }

        const isCritico =
            sistolicaNormalizada >= LIMIAR_CRISE_SISTOLICA_MMHG ||
            diastolicaNormalizada >= LIMIAR_CRISE_DIASTOLICA_MMHG;

        if (isCritico) {
            Alert.alert(
                'Atenção: Crise Hipertensiva',
                `A medição de ${sistolicaNormalizada}/${diastolicaNormalizada} mmHg apresenta alto risco. Tem certeza que digitou corretamente?`,
                [
                    { text: 'Não, vou corrigir', style: 'cancel' },
                    {
                        text: 'Sim, salvar',
                        style: 'destructive',
                        onPress: () =>
                            void registrarNoBancoOffline(
                                sistolicaNormalizada,
                                diastolicaNormalizada,
                                true,
                            ),
                    },
                ],
            );
            return;
        }

        void registrarNoBancoOffline(sistolicaNormalizada, diastolicaNormalizada, false);
    }

    return (
        <MainScreenLayout>
            <Text style={styles.titulo}>Registrar pressão</Text>
            <Text style={styles.subtitulo}>Quanto deu no aparelho?</Text>

            <PressureReadingFields
                systolic={sistolica}
                diastolic={diastolica}
                onSystolicChange={(valor) => { setSistolica(valor); setErro(''); }}
                onDiastolicChange={(valor) => { setDiastolica(valor); setErro(''); }}
                editable={!carregando}
            />
            <Text style={styles.texto}>Exemplo: 12 por 8.</Text>

            {erro !== '' && <Text style={styles.erro} accessibilityRole="alert">{erro}</Text>}
            <Pressable
                style={[styles.botao, carregando && { opacity: 0.7 }]}
                onPress={processarMedicao}
                disabled={carregando}
                accessibilityRole="button"
            >
                <Text style={styles.textoBotao}>{carregando ? 'Salvando…' : 'Salvar medição'}</Text>
            </Pressable>

            <AlertaRiscoModal
                visivel={avisoRisco.visivel}
                tituloMedicao="Pressão arterial em nível crítico"
                valorMedicao={avisoRisco.valorMedicao}
                motivoRisco="Crise hipertensiva (pressão muito elevada)"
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