import { Text, TextInput, View } from 'react-native';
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
    const inputStyle = [
        styles.entrada,
        { minHeight: 112, borderColor: colors.primary, borderWidth: 3, paddingHorizontal: 8, fontSize: 42, fontWeight: '800' as const, textAlign: 'center' as const },
    ];

    return (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 9 }}>
            <View style={{ flex: 1 }}>
                <Text style={styles.rotulo}>Máxima</Text>
                <TextInput
                    style={inputStyle}
                    placeholder="12"
                    placeholderTextColor={colors.placeholder}
                    value={systolic}
                    onChangeText={onSystolicChange}
                    keyboardType="number-pad"
                    editable={editable}
                    accessibilityLabel="Pressão máxima"
                />
            </View>
            <Text style={{ color: colors.textSecondary, fontSize: 17, fontWeight: '800', paddingBottom: 42 }}>por</Text>
            <View style={{ flex: 1 }}>
                <Text style={styles.rotulo}>Mínima</Text>
                <TextInput
                    style={inputStyle}
                    placeholder="8"
                    placeholderTextColor={colors.placeholder}
                    value={diastolic}
                    onChangeText={onDiastolicChange}
                    keyboardType="number-pad"
                    editable={editable}
                    accessibilityLabel="Pressão mínima"
                />
            </View>
            <Text style={{ color: colors.textSecondary, fontSize: 16, paddingBottom: 42 }}>mmHg</Text>
        </View>
    );
}
