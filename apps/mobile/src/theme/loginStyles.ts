import { StyleSheet } from "react-native";

import { colors } from "./colors";
import { spacing } from "./spacing";
import { typography } from './typography';
import { layout } from './layout';

export const loginStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },

  conteudo: {
    flexGrow: 1,
    width: '100%',
    maxWidth: layout.formMaxWidth,
    alignSelf: 'center',
    paddingHorizontal: layout.screenHorizontal,
    paddingTop: 0,
    paddingBottom: spacing.screenVertical,
  },

  cabecalho: {
    marginHorizontal: -layout.screenHorizontal,
    marginBottom: 28,
    paddingHorizontal: 24,
    paddingTop: 38,
    paddingBottom: 32,
    borderBottomLeftRadius: 34,
    borderBottomRightRadius: 34,
    backgroundColor: colors.primary,
  },

  marca: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginBottom: spacing.xl,
  },

  logo: {
    width: 60,
    height: 60,
    borderRadius: 12,
  },

  nomeMarca: {
    color: colors.white,
    fontSize: 23,
    fontWeight: "900",
  },

  titulo: {
    ...typography.title,
    color: colors.white,
    fontWeight: '900',
    letterSpacing: -0.8,
    marginBottom: spacing.md,
  },

  subtitulo: {
    ...typography.subtitle,
    color: colors.white,
  },

  formulario: {
    width: "100%",
  },

  label: {
    ...typography.label,
    color: colors.text,
    fontWeight: '900',
    marginBottom: spacing.md - 2,
    marginTop: spacing.lg + 2,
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

  botao: {
    minHeight: 74,
    marginTop: spacing.xxxl,
    borderRadius: 23,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },

  botaoDesativado: {
    opacity: 0.7,
  },

  textoBotao: {
    ...typography.button,
    color: colors.white,
    fontWeight: '900',
  },

  erro: {
    marginTop: spacing.lg,
    ...typography.error,
    color: colors.error,
  },

  ajuda: {
    marginTop: spacing.xl,
    ...typography.help,
    textAlign: "center",
    color: colors.textHelp,
  },
  botaoCadastro: {
    minHeight: 64,
    marginTop: spacing.md,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },

  textoBotaoCadastro: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.primary,
  },
});
