import { Pressable, Text, View } from 'react-native';
import type { ContextoGlicose } from '../types/glicose.types';
import { localDataStyles as styles } from '../theme/localDataStyles';

const opcoes: { valor: ContextoGlicose; rotulo: string }[] = [
    { valor: 'JEJUM', rotulo: 'Ainda não' },
    { valor: 'UMA_HORA_APOS_REFEICAO', rotulo: 'Já comi' },
];

interface Props {
    valor: ContextoGlicose;
    onChange: (valor: ContextoGlicose) => void;
    disabled?: boolean;
}

export default function ContextoRefeicaoSelector({ valor, onChange, disabled = false }: Props) {
    return (
        <View>
            <Text style={styles.rotulo}>Você já comeu?</Text>
            <View style={{ flexDirection: 'row', gap: 12 }}>
                {opcoes.map((opcao) => {
                    const selecionado = valor === opcao.valor;
                    return (
                        <Pressable
                            key={opcao.valor}
                            style={[styles.chip, { minHeight: 68 }, selecionado && styles.chipSelecionado]}
                            onPress={() => onChange(opcao.valor)}
                            disabled={disabled}
                            accessibilityRole="button"
                            accessibilityState={{ selected: selecionado, disabled }}
                        >
                            <Text style={selecionado ? styles.textoChipSelecionado : styles.textoChip}>
                                {selecionado ? '✓  ' : ''}{opcao.rotulo}
                            </Text>
                        </Pressable>
                    );
                })}
            </View>
        </View>
    );
}
