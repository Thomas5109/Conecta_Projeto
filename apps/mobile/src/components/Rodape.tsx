import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../types/navigation.types';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { colors } from '../theme/colors';
import { layout } from '../theme/layout';
import { spacing } from '../theme/spacing';

const itens = [
    { tela: 'Inicio', icone: 'inicio', rotulo: 'Início' },
    { tela: 'Historico', icone: 'historico', rotulo: 'Histórico' },
    { tela: 'Alarme', icone: 'alarme', rotulo: 'Lembretes' },
    { tela: 'Configuracoes', icone: 'configuracoes', rotulo: 'Config.' },
] as const;

type TipoIconeRodape = (typeof itens)[number]['icone'];

function IconeRodape({ tipo, cor }: { tipo: TipoIconeRodape; cor: string }) {
    return (
        <Svg
            width={22}
            height={22}
            viewBox="0 0 24 24"
            fill="none"
            stroke={cor}
            strokeWidth={2.1}
            strokeLinecap="round"
            strokeLinejoin="round"
            accessible={false}
        >
            {tipo === 'inicio' && (
                <>
                    <Path d="M3.5 10.5 12 3.8l8.5 6.7" />
                    <Path d="M5.5 9.8V20h13V9.8M9.5 20v-6h5v6" />
                </>
            )}
            {tipo === 'historico' && (
                <>
                    <Line x1="4" y1="20" x2="20" y2="20" />
                    <Line x1="6" y1="18" x2="6" y2="12" />
                    <Line x1="12" y1="18" x2="12" y2="5" />
                    <Line x1="18" y1="18" x2="18" y2="9" />
                </>
            )}
            {tipo === 'alarme' && (
                <>
                    <Path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
                    <Path d="M10 21h4" />
                </>
            )}
            {tipo === 'configuracoes' && (
                <>
                    <Path d="M4 6h5m6 0h5M4 12h9m6 0h1M4 18h2m6 0h8" />
                    <Circle cx="12" cy="6" r="2" />
                    <Circle cx="16" cy="12" r="2" />
                    <Circle cx="9" cy="18" r="2" />
                </>
            )}
        </Svg>
    );
}

export default function Rodape() {
    const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
    const route = useRoute();

    return (
        <View style={styles.rodape}>
            <View style={styles.itens}>
                {itens.map((item) => {
                    const selecionado = route.name === item.tela;
                    return (
                        <Pressable
                            key={item.tela}
                            style={styles.item}
                            onPress={() => navigation.navigate(item.tela)}
                            accessibilityRole="button"
                            accessibilityLabel={item.rotulo}
                            accessibilityState={{ selected: selecionado }}
                        >
                            <View style={[styles.iconeFundo, selecionado && styles.iconeFundoAtivo]}>
                                <IconeRodape tipo={item.icone} cor={selecionado ? colors.white : colors.textSecondary} />
                            </View>
                            <Text
                                style={[styles.rotulo, selecionado && styles.rotuloAtivo]}
                                numberOfLines={2}
                            >
                                {item.rotulo}
                            </Text>
                        </Pressable>
                    );
                })}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    rodape: {
        minHeight: 80,
        justifyContent: 'center',
        paddingTop: spacing.xs,
        paddingBottom: spacing.sm,
        borderTopWidth: 1,
        borderTopColor: colors.primarySoftBorder,
        backgroundColor: colors.surface,
    },
    itens: {
        width: '100%',
        maxWidth: layout.navigationMaxWidth,
        alignSelf: 'center',
        flexDirection: 'row',
        alignItems: 'stretch',
        paddingHorizontal: spacing.xs,
    },
    item: {
        flex: 1,
        minWidth: 0,
        minHeight: 64,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: spacing.xs,
    },
    iconeFundo: {
        width: '76%',
        minWidth: 44,
        maxWidth: 56,
        height: 38,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
    },
    iconeFundoAtivo: {
        backgroundColor: colors.primary,
    },
    rotulo: {
        width: '100%',
        color: colors.textSecondary,
        fontSize: 13,
        fontWeight: '700',
        textAlign: 'center',
        marginTop: 3,
        flexShrink: 1,
    },
    rotuloAtivo: {
        color: colors.primary,
        fontWeight: '900',
    },
});
