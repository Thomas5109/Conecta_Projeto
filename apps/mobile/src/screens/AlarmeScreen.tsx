import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Alert, Keyboard, Modal, Platform, Pressable, Text, TextInput, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import MainScreenLayout from '../components/MainScreenLayout';
import { formatarHorario, horarioParaDate, normalizarHorario } from '../utils/dateTime';
import { listarLembretes, salvarLembretes } from '../services/storage/localData';
import {
    agendarNotificacaoDiaria,
    cancelarNotificacaoAgendada,
    solicitarPermissaoNotificacoes,
} from '../services/notifications/lembreteNotifications';
import { localDataStyles as styles } from '../theme/localDataStyles';
import { colors } from '../theme/colors';
import type { LembreteLocal } from '../types/localData.types';

const LIMITE_HORA = 23;
const LIMITE_MINUTOS = 59;

function normalizarCampoNumerico(valor: string, limite: number): string | null {
    const digitos = valor.replace(/\D/g, '').slice(0, 2);
    if (!digitos) return null;

    const numero = Number(digitos);
    return numero <= limite ? String(numero).padStart(2, '0') : null;
}

export default function AlarmeScreen() {
    const [titulo, setTitulo] = useState('');
    const [hora, setHora] = useState('');
    const [minutos, setMinutos] = useState('');
    const [lembretes, setLembretes] = useState<LembreteLocal[]>([]);
    const [erro, setErro] = useState('');
    const [mensagem, setMensagem] = useState('');
    const [salvando, setSalvando] = useState(false);
    const [relogioAberto, setRelogioAberto] = useState(false);
    const [horarioRelogio, setHorarioRelogio] = useState(new Date());

    const campoMinutosRef = useRef<ComponentRef<typeof TextInput>>(null);

    function abrirRelogio() {
        const horarioAtual = hora && minutos ? horarioParaDate(`${hora}:${minutos}`) : null;
        setHorarioRelogio(horarioAtual ?? new Date());
        setRelogioAberto(true);
    }

    function aplicarHorarioRelogio(data: Date) {
        const [horaFormatada, minutosFormatados] = formatarHorario(data).split(':');
        setHora(horaFormatada);
        setMinutos(minutosFormatados);
        setErro('');
        setRelogioAberto(false);
    }

    function alterarRelogio(_: unknown, dataSelecionada?: Date) {
        if (!dataSelecionada) {
            if (Platform.OS === 'android') setRelogioAberto(false);
            return;
        }
        setHorarioRelogio(dataSelecionada);
        if (Platform.OS === 'android') aplicarHorarioRelogio(dataSelecionada);
    }

    useEffect(() => {
        let ativo = true;

        void solicitarPermissaoNotificacoes();

        void listarLembretes()
            .then((dados) => {
                if (ativo) setLembretes(dados);
            })
            .catch(() => {
                if (ativo) setErro('Não foi possível carregar os lembretes.');
            });

        return () => {
            ativo = false;
        };
    }, []);

    async function adicionarLembrete() {
        if (salvando) return;
        Keyboard.dismiss();
        setErro('');
        setMensagem('');

        const horaNormalizada = normalizarCampoNumerico(hora, LIMITE_HORA);
        const minutosNormalizados = normalizarCampoNumerico(minutos, LIMITE_MINUTOS);
        const horarioNormalizado =
            horaNormalizada && minutosNormalizados
                ? normalizarHorario(`${horaNormalizada}:${minutosNormalizados}`)
                : null;

        const tituloLimpo = titulo.trim();
        if (!tituloLimpo || !horarioNormalizado) {
            setErro('Informe uma descrição e uma hora válida: horas de 00 a 23 e minutos de 00 a 59.');
            return;
        }

        setSalvando(true);
        try {
            const notificationId = await agendarNotificacaoDiaria(tituloLimpo, horarioNormalizado);

            if (!notificationId) {
                setErro('Permissão de notificação negada. Ative as notificações nas configurações do aparelho.');
                return;
            }

            const novoLembrete: LembreteLocal = {
                id: Date.now().toString(),
                titulo: tituloLimpo,
                horario: horarioNormalizado,
                notificationId,
            };

            const lembretesAtualizados = [...lembretes, novoLembrete];
            await salvarLembretes(lembretesAtualizados);

            setLembretes(lembretesAtualizados);
            setTitulo('');
            setHora('');
            setMinutos('');
            setMensagem(`Lembrete salvo e agendado para ${horarioNormalizado}.`);
        } catch {
            setErro('Não foi possível salvar e agendar o lembrete.');
        } finally {
            setSalvando(false);
        }
    }

    async function removerLembrete(lembreteAlvo: LembreteLocal) {
        const lembretesAtualizados = lembretes.filter((item) => item.id !== lembreteAlvo.id);
        try {
            await cancelarNotificacaoAgendada(lembreteAlvo.notificationId);
            await salvarLembretes(lembretesAtualizados);
            setLembretes(lembretesAtualizados);
        } catch {
            Alert.alert('Erro', 'Não foi possível remover o lembrete.');
        }
    }

    return (
        <MainScreenLayout>
            <Text style={styles.titulo}>Lembretes</Text>
            <Text style={styles.subtitulo}>Os lembretes são guardados neste aparelho.</Text>

            <Text style={styles.rotulo}>O que deseja lembrar?</Text>
            <TextInput
                style={styles.entrada}
                placeholder="Ex.: tomar remédio"
                placeholderTextColor={colors.placeholder}
                value={titulo}
                onChangeText={setTitulo}
            />

            <Text style={styles.rotulo}>Horário (24 horas)</Text>
            <View style={[styles.linha, { justifyContent: 'flex-start', alignItems: 'flex-end', gap: 8 }]}>
                <View style={{ flex: 1 }}>
                    <Text style={styles.telefoneSubLabel}>Hora</Text>
                    <TextInput
                        style={[styles.entrada, { fontSize: 22, textAlign: 'center', letterSpacing: 2 }]}
                        value={hora}
                        onChangeText={(valor) => setHora(valor.replace(/\D/g, '').slice(0, 2))}
                        onBlur={() => {
                            const valor = normalizarCampoNumerico(hora, LIMITE_HORA);
                            if (valor) setHora(valor);
                        }}
                        keyboardType="number-pad"
                        maxLength={2}
                        placeholder="HH"
                        placeholderTextColor={colors.placeholder}
                        returnKeyType="next"
                        blurOnSubmit={false}
                        onSubmitEditing={() => campoMinutosRef.current?.focus()}
                        accessibilityLabel="Hora do lembrete, de 00 a 23"
                    />
                </View>

                <View style={{ flex: 1 }}>
                    <Text style={styles.telefoneSubLabel}>Minutos</Text>
                    <TextInput
                    
                        ref={campoMinutosRef}
                        style={[styles.entrada, { fontSize: 22, textAlign: 'center', letterSpacing: 2 }]}
                        value={minutos}
                        onChangeText={(valor) => setMinutos(valor.replace(/\D/g, '').slice(0, 2))}
                        onBlur={() => {
                            const valor = normalizarCampoNumerico(minutos, LIMITE_MINUTOS);
                            if (valor) setMinutos(valor);
                        }}
                        keyboardType="number-pad"
                        maxLength={2}
                        placeholder="MM"
                        placeholderTextColor={colors.placeholder}
                        returnKeyType="done"
                        onSubmitEditing={() => Keyboard.dismiss()}
                        accessibilityLabel="Minutos do lembrete, de 00 a 59"
                    />
                </View>

                <Pressable
                    style={[
                        styles.botaoSecundario,
                        {
                            width: 64,
                            height: 64,
                            minHeight: 64,
                            borderRadius: 20,
                            borderWidth: 2.5,
                            marginTop: 0,
                            paddingHorizontal: 0,
                            alignItems: 'center',
                            justifyContent: 'center',
                        },
                    ]}
                    onPress={abrirRelogio}
                    accessibilityRole="button"
                    accessibilityLabel="Escolher horário usando o relógio"
                >
                    <Text style={{ fontSize: 23 }}>🕒</Text>
                </Pressable>
            </View>

            {relogioAberto && Platform.OS === 'android' && (
                <DateTimePicker
                    mode="time"
                    value={horarioRelogio}
                    display="clock"
                    is24Hour
                    onValueChange={alterarRelogio}
                    onDismiss={() => setRelogioAberto(false)}
                />
            )}

            <Modal
                visible={relogioAberto && Platform.OS === 'ios'}
                transparent
                animationType="fade"
                onRequestClose={() => setRelogioAberto(false)}
            >
                <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#0008' }}>
                    <View style={{ borderRadius: 16, padding: 18, backgroundColor: colors.surface }}>
                        <Text style={styles.tituloCartao}>Escolha o horário</Text>
                        <DateTimePicker
                            mode="time"
                            value={horarioRelogio}
                            display="spinner"
                            locale="pt_BR"
                            is24Hour
                            onValueChange={alterarRelogio}
                        />
                        <View style={styles.linha}>
                            <Pressable style={styles.botaoSecundario} onPress={() => setRelogioAberto(false)} accessibilityRole="button">
                                <Text style={styles.textoBotaoSecundario}>Cancelar</Text>
                            </Pressable>
                            <Pressable style={styles.botao} onPress={() => aplicarHorarioRelogio(horarioRelogio)} accessibilityRole="button">
                                <Text style={styles.textoBotao}>Usar horário</Text>
                            </Pressable>
                        </View>
                    </View>
                </View>
            </Modal>

            {erro !== '' && <Text style={styles.erro} accessibilityRole="alert">{erro}</Text>}
            {mensagem !== '' && <Text style={styles.texto}>{mensagem}</Text>}

            <Pressable
                style={[styles.botao, salvando && { opacity: 0.7 }]}
                onPress={() => void adicionarLembrete()}
                disabled={salvando}
                accessibilityRole="button"
            >
                <Text style={styles.textoBotao}>{salvando ? 'Salvando…' : 'Salvar lembrete'}</Text>
            </Pressable>

            <Text style={styles.tituloSecao}>Seus lembretes</Text>
            {lembretes.length === 0 ? (
                <Text style={styles.textoVazio}>Nenhum lembrete cadastrado.</Text>
            ) : (
                lembretes.map((lembrete) => (
                    <View key={lembrete.id} style={[styles.cartao, styles.linha, { minHeight: 88, borderRadius: 22 }]}>
                        <View style={{ flex: 1 }}>
                            <Text style={[styles.tituloCartao, { fontSize: 19, fontWeight: '900' }]}>{lembrete.titulo}</Text>
                            <Text style={[styles.texto, { marginTop: 3 }]}>Horário</Text>
                        </View>
                        <View style={{ alignItems: 'center', justifyContent: 'center', paddingHorizontal: 13, paddingVertical: 10, borderRadius: 17, backgroundColor: colors.primarySoft }}>
                            <Text style={{ color: colors.primary, fontSize: 19, fontWeight: '900' }}>
                                {normalizarHorario(lembrete.horario) ?? lembrete.horario}
                            </Text>
                        </View>
                        <Pressable onPress={() => void removerLembrete(lembrete)} accessibilityRole="button">
                            <Text style={styles.textoExcluir}>Excluir</Text>
                        </Pressable>
                    </View>
                ))
            )}
        </MainScreenLayout>
    );
}