import { useState } from 'react';
import {
    StyleSheet,
    Text,
    TextInput,
    View,
    useWindowDimensions,
    type LayoutChangeEvent,
    type StyleProp,
    type ViewStyle,
} from 'react-native';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';

interface CampoGlicoseProps {
    value: string;
    onChangeText: (value: string) => void;
    accessibilityLabel: string;
    editable?: boolean;
    style?: StyleProp<ViewStyle>;
}

export default function CampoGlicose({
    value,
    onChangeText,
    accessibilityLabel,
    editable = true,
    style,
}: CampoGlicoseProps) {
    const [largura, setLargura] = useState(0);
    const { fontScale } = useWindowDimensions();

    function medirCampo(event: LayoutChangeEvent) {
        setLargura(event.nativeEvent.layout.width);
    }

    const escalaFonte = Math.max(0.8, fontScale);
    const tamanhoFonte = largura > 0
        ? Math.max(20, Math.min(50, (largura - 118) / (2.4 * escalaFonte)))
        : 36;

    return (
        <View style={[styles.container, style]} onLayout={medirCampo}>
            <TextInput
                style={[styles.entrada, { fontSize: tamanhoFonte }]}
                placeholder="105"
                placeholderTextColor={colors.placeholder}
                value={value}
                onChangeText={onChangeText}
                keyboardType="decimal-pad"
                editable={editable}
                accessibilityLabel={accessibilityLabel}
            />
            <View style={styles.unidadeContainer} pointerEvents="none">
                <Text style={styles.unidade}>mg/dL</Text>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        position: 'relative',
        width: '100%',
    },
    entrada: {
        width: '100%',
        minHeight: 112,
        borderColor: colors.primary,
        borderWidth: 3,
        borderRadius: 20,
        backgroundColor: colors.surface,
        paddingHorizontal: spacing.lg,
        paddingRight: 96,
        fontWeight: '800',
        color: colors.textInput,
    },
    unidadeContainer: {
        position: 'absolute',
        top: 0,
        right: spacing.lg,
        bottom: 0,
        justifyContent: 'center',
    },
    unidade: {
        color: colors.textSecondary,
        fontSize: 16,
        fontWeight: '700',
    },
});
