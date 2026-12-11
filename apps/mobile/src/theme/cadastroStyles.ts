import { StyleSheet } from 'react-native';
import { colors } from './colors';
import { spacing } from './spacing';
import { typography } from './typography';
import { layout } from './layout';

export const cadastroStyles = StyleSheet.create({
    container: {
        flexGrow: 1,
        width: '100%',
        maxWidth: layout.formMaxWidth,
        alignSelf: 'center',
        justifyContent: 'flex-start',
        paddingHorizontal: layout.screenHorizontal,
        paddingVertical: 24,
        backgroundColor: colors.background,
    },
    cabecalho: {
        marginBottom: spacing.xl,
    },
    titulo: {
        ...typography.title,
        color: colors.text,
        fontWeight: '900',
        letterSpacing: -0.8,
        marginBottom: spacing.md,
    },
    subtitulo: {
        ...typography.subtitle,
        color: colors.textSecondary,
    },
    label: {
        ...typography.label,
        color: colors.text,
        fontWeight: '900',
        marginBottom: spacing.sm,
        marginTop: spacing.lg,
    },
    textoObrigatorio: {
        color: colors.required,
        fontSize: 13,
        fontWeight: '600',
    },
    input: {
        minHeight: 64,
        borderWidth: 2,
        borderColor: colors.border,
        borderRadius: 20,
        backgroundColor: colors.surface,
        paddingHorizontal: spacing.lg,
        ...typography.input,
        color: colors.textInput,
    },
    telefoneLinha: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        gap: spacing.md,
    },
    telefoneDdd: {
        width: 96,
    },
    telefoneNumero: {
        flex: 1,
    },
    telefoneSubLabel: {
        color: colors.text,
        fontSize: 17,
        fontWeight: '700',
        marginBottom: spacing.sm,
    },
    telefoneInput: {
        minHeight: 64,
        fontSize: 20,
    },
    ajudaTelefone: {
        ...typography.help,
        color: colors.textHelp,
        marginTop: spacing.sm,
    },
    opcoesSexo: {
        flexDirection: 'row',
        gap: spacing.sm,
    },
    opcaoSexo: {
        flex: 1,
        minHeight: 62,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
        borderColor: colors.border,
        borderRadius: 20,
        backgroundColor: colors.surface,
        paddingHorizontal: spacing.xs,
    },
    opcaoSexoSelecionada: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    textoOpcaoSexo: {
        color: colors.primary,
        fontWeight: '800',
        fontSize: 16,
    },
    textoOpcaoSexoSelecionada: {
        color: colors.white,
    },
    erro: {
        marginTop: spacing.lg,
        ...typography.error,
        color: colors.error,
    },
    botao: {
        minHeight: 74,
        marginTop: spacing.xxxl,
        borderRadius: 23,
        backgroundColor: colors.primary,
        alignItems: 'center',
        justifyContent: 'center',
    },
    botaoDesativado: {
        opacity: 0.7,
    },
    textoBotao: {
        ...typography.button,
        color: colors.white,
        fontWeight: '900',
    },
});
