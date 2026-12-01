import { useNavigation } from '@react-navigation/native';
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

    return (
        <View style={styles.rodape}>
            {itens.map((item) => (
                <Pressable
                    key={item.tela}
                    style={styles.item}
                    onPress={() => navigation.navigate(item.tela)}
                    accessibilityRole="button"
                    accessibilityLabel={item.rotulo}
                >
                    <Text style={styles.icone}>{item.icone}</Text>
                    <Text style={styles.rotulo}>{item.rotulo}</Text>
                </Pressable>
            ))}
        </View>
    );
}

const styles = StyleSheet.create({
    rodape: {
        minHeight: 74,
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
        minWidth: 56,
    },
    icone: {
        fontSize: 22,
        color: colors.primary,
    },
    rotulo: {
        color: colors.primaryDark,
        fontSize: 11,
        fontWeight: '700',
        marginTop: 2,
    },
});




