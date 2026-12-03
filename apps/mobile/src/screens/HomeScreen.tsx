import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../types/navigation.types';
import { useEffect, useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import MainScreenLayout from '../components/MainScreenLayout';
import AcaoIcone, { type TipoAcaoIcone } from '../components/AcaoIcone';
import { lerUsuario } from '../services/storage/localData';
import { observarTodasMedicoes } from '../database/helpers/measurementRepository';
import { colors } from '../theme/colors';
import { localDataStyles as styles } from '../theme/localDataStyles';
import type { MedicaoLocal, UsuarioLocal } from '../types/localData.types';

const atalhos: { tela: 'Glicose' | 'Pressao' | 'Contatos'; icone: TipoAcaoIcone; titulo: string; descricao: string; urgente?: boolean }[] = [
    { tela: 'Glicose', icone: 'droplet', titulo: 'Medir glicose', descricao: 'Registrar uma nova medição' },
    { tela: 'Pressao', icone: 'heart', titulo: 'Medir pressão', descricao: 'Registrar uma nova medição' },
    { tela: 'Contatos', icone: 'phone', titulo: 'Pedir ajuda', descricao: 'Ver contatos de emergência', urgente: true },
];

export default function HomeScreen() {
    const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
    const [usuario, setUsuario] = useState<UsuarioLocal | null>(null);
    const [medicoes, setMedicoes] = useState<MedicaoLocal[]>([]);

    useEffect(() => {
        let ativo = true;
        void lerUsuario().then((dados) => {
            if (ativo) setUsuario(dados);
        });
        return () => {
            ativo = false;
        };
    }, []);

    useEffect(() => {
        const subscription = observarTodasMedicoes().subscribe(setMedicoes);
        return () => subscription.unsubscribe();
    }, []);

    return (
        <MainScreenLayout>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 20 }}>
                <Image source={require('../../assets/icon.png')} style={{ width: 48, height: 48, borderRadius: 14 }} />
                <Text style={{ color: colors.primaryDark, fontSize: 23, fontWeight: '900' }}>Alerta Saúde</Text>
            </View>
            <Text style={[styles.titulo, { fontSize: 34 }]}>Olá{usuario?.nome ? `, ${usuario.nome}` : ''}!</Text>
            <Text style={styles.subtitulo}>O que deseja registrar hoje?</Text>

            {atalhos.map((atalho) => {
                const tipo = atalho.tela === 'Glicose' ? 'Glicose' : atalho.tela === 'Pressao' ? 'Pressão' : null;
                const ultima = tipo ? medicoes.find((medicao) => medicao.tipo === tipo) : null;
                const horario = ultima?.data.split(' ')[1];
                const descricao = ultima
                    ? `Última: ${ultima.valor}${horario ? ` · ${horario}` : ''}`
                    : atalho.descricao;
                return (
                <Pressable
                    key={atalho.tela}
                    style={[
                        styles.cartao,
                        {
                            minHeight: 158,
                            justifyContent: 'center',
                            paddingHorizontal: 20,
                            marginBottom: 18,
                            backgroundColor: atalho.urgente ? colors.error : colors.primary,
                            borderColor: atalho.urgente ? '#841B14' : colors.primaryDark,
                            borderRadius: 28,
                            borderWidth: 0,
                            shadowColor: atalho.urgente ? '#841B14' : colors.primaryDark,
                            shadowOpacity: 0.95,
                            shadowRadius: 0,
                            shadowOffset: { width: 0, height: 7 },
                            elevation: 5,
                        },
                    ]}
                    onPress={() => navigation.navigate(atalho.tela)}
                    accessibilityRole="button"
                >
                    <View style={[styles.linha, { justifyContent: 'flex-start', gap: 18 }]}>
                        <View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
                            <AcaoIcone tipo={atalho.icone} cor={atalho.urgente ? colors.error : colors.primary} tamanho={44} />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={{ color: '#FFFFFF', fontSize: 26, lineHeight: 30, fontWeight: '900', letterSpacing: -0.4 }}>{atalho.titulo}</Text>
                            <Text style={{ color: '#FFFFFF', fontSize: 16, lineHeight: 21, marginTop: 6 }}>{descricao}</Text>
                        </View>
                    </View>
                </Pressable>
                );
            })}
        </MainScreenLayout>
    );
}


