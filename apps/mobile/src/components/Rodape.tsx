import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../types/navigation.types';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';

const itens = [
    { tela: 'Inicio', icone: '⌂', rotulo: 'Início' },
    { tela: 'Historico', icone: '▤', rotulo: 'Histórico' },
    { tela: 'Alarme', icone: '◷', rotulo: 'Lembretes' },
    { tela: 'Configuracoes', icone: '⚙', rotulo: 'Config.' },
] as const;

export default function Rodape() {
    const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
    const route = useRoute();

    return (
        <View style={styles.rodape}>
            {itens.map((item) => (
                <Pressable
                    key={item.tela}
                    style={styles.item}
                    onPress={() => navigation.navigate(item.tela)}
                    accessibilityRole="button"
                    accessibilityLabel={item.rotulo}
                    accessibilityState={{ selected: route.name === item.tela }}
                >
                    <View style={[styles.iconeFundo, route.name === item.tela && styles.iconeFundoAtivo]}>
                        <Text style={[styles.icone, route.name === item.tela && styles.iconeAtivo]}>{item.icone}</Text>
                    </View>
                    <Text style={[styles.rotulo, route.name === item.tela && styles.rotuloAtivo]}>{item.rotulo}</Text>
                </Pressable>
            ))}
        </View>
    );
}

const styles = StyleSheet.create({
    rodape: {
        minHeight: 88,
        flexDirection: 'row',
        justifyContent: 'space-around',
        alignItems: 'center',
        paddingHorizontal: spacing.xs,
        paddingVertical: spacing.sm,
        paddingBottom: spacing.md,
        borderTopWidth: 1,
        borderTopColor: colors.primarySoftBorder,
        backgroundColor: colors.surface,
    },
    item: {
        alignItems: 'center',
        justifyContent: 'center',
        flex: 1,
        minHeight: 64,
        minWidth: 62,
    },
    iconeFundo: {
        width: 60,
        height: 38,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
    },
    iconeFundoAtivo: {
        backgroundColor: colors.primary,
    },
    icone: {
        fontSize: 23,
        color: colors.textSecondary,
    },
    iconeAtivo: {
        color: colors.white,
    },
    rotulo: {
        color: colors.textSecondary,
        fontSize: 13,
        fontWeight: '700',
        marginTop: 3,
    },
    rotuloAtivo: {
        color: colors.primary,
        fontWeight: '900',
    },
});




