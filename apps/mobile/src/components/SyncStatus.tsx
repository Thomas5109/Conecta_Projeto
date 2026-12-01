import { Text, View } from 'react-native';
import { localDataStyles as styles } from '../theme/localDataStyles';

interface Props {
    pendente: boolean;
}

export default function SyncStatus({ pendente }: Props) {
    return (
        <View style={[styles.syncBubble, pendente && { backgroundColor: '#F0F2FC' }]}>
            <View style={[styles.syncIcon, pendente && { backgroundColor: '#DFE4FA' }]}>
                <Text style={[styles.syncIconText, pendente && { color: '#303FC8' }]}>
                    {pendente ? '↓' : '✓'}
                </Text>
            </View>
            <Text style={[styles.syncText, pendente && styles.syncTextPending]}>
                {pendente ? 'Aguardando sincronização' : 'Sincronizado'}
            </Text>
        </View>
    );
}
