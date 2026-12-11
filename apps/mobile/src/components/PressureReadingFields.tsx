import { useState } from 'react';
import { Text, TextInput, View, useWindowDimensions } from 'react-native';
import { colors } from '../theme/colors';
import { localDataStyles as styles } from '../theme/localDataStyles';

interface Props {
    systolic: string;
    diastolic: string;
    onSystolicChange: (value: string) => void;
    onDiastolicChange: (value: string) => void;
    editable?: boolean;
}

export default function PressureReadingFields({
    systolic,
    diastolic,
    onSystolicChange,
    onDiastolicChange,
    editable = true,
}: Props) {
    const [larguraCampo, setLarguraCampo] = useState(0);
    const { fontScale } = useWindowDimensions();
    const escalaFonte = Math.max(0.8, fontScale);
    const tamanhoFonte = larguraCampo > 0
        ? Math.max(18, Math.min(42, (larguraCampo - 14) / (1.9 * escalaFonte)))
        : 32;

    const inputStyle = [
        styles.entrada,
        {
            minHeight: 112,
            borderColor: colors.primary,
            borderWidth: 3,
            paddingHorizontal: 4,
            fontSize: tamanhoFonte,
            fontWeight: '800' as const,
            textAlign: 'center' as const,
        },
    ];

    return (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.rotulo}>Máxima</Text>
                <TextInput
                    style={inputStyle}
                    onLayout={(event) => setLarguraCampo(event.nativeEvent.layout.width)}
                    placeholder="12"
                    placeholderTextColor={colors.placeholder}
                    value={systolic}
                    onChangeText={onSystolicChange}
                    keyboardType="number-pad"
                    editable={editable}
                    accessibilityLabel="Pressão máxima"
                />
            </View>
            <Text style={{ color: colors.textSecondary, fontSize: 16, fontWeight: '800', paddingBottom: 42 }}>por</Text>
            <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.rotulo}>Mínima</Text>
                <TextInput
                    style={inputStyle}
                    onLayout={(event) => setLarguraCampo(event.nativeEvent.layout.width)}
                    placeholder="8"
                    placeholderTextColor={colors.placeholder}
                    value={diastolic}
                    onChangeText={onDiastolicChange}
                    keyboardType="number-pad"
                    editable={editable}
                    accessibilityLabel="Pressão mínima"
                />
            </View>
            <Text style={{ color: colors.textSecondary, fontSize: 14, paddingBottom: 42 }}>mmHg</Text>
        </View>
    );
}
