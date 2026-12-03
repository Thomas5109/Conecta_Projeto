import { Text, View } from 'react-native';
import { localDataStyles as styles } from '../theme/localDataStyles';

interface Props {
    pendente: boolean;
}

export default function SyncStatus({ pendente }: Props) {
    return (
        <View
            style={[
                styles.syncBubble,
                {
                    marginTop: 0,
                    paddingHorizontal: 0,
                    paddingVertical: 0,
                    backgroundColor: 'transparent',
                },
            ]}
            accessibilityLabel={pendente ? 'Aguardando sincronização' : 'Sincronizado'}
            accessibilityRole="text"
        >
            <View style={[styles.syncIcon, pendente && { backgroundColor: '#DFE4FA' }]}>
                <Text style={[styles.syncIconText, pendente && { color: '#303FC8' }]}>
                    {pendente ? '↓' : '✓'}
                </Text>
            </View>
            {!pendente && <Text style={styles.syncText}>Sincronizado</Text>}
        </View>
    );
}
