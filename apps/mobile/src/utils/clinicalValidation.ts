export const GLICOSE_MINIMA_MG_DL = 20;
export const GLICOSE_MAXIMA_MG_DL = 600;

export const LIMIAR_ESCALA_ABREVIADA_MMHG = 30;
export const FATOR_CONVERSAO_ESCALA_MMHG = 10;

export const SISTOLICA_MINIMA_MMHG = 50;
export const SISTOLICA_MAXIMA_MMHG = 300;
export const DIASTOLICA_MINIMA_MMHG = 30;
export const DIASTOLICA_MAXIMA_MMHG = 200;

export type ResultadoValidacaoClinica =
  | { readonly valido: true }
  | { readonly valido: false; readonly mensagemErro: string };

export function converterNumeroEntrada(texto: string): number {
  const textoLimpo = texto.trim().replace(',', '.');
  if (!textoLimpo) return NaN;
  return Number(textoLimpo);
}

export function normalizarEscalaPressaoMmHg(valor: number): number {
  if (valor > 0 && valor < LIMIAR_ESCALA_ABREVIADA_MMHG) {
    return Math.round(valor * FATOR_CONVERSAO_ESCALA_MMHG);
  }
  return Math.round(valor);
}

export function validarLimitesGlicose(valorMgDl: number): ResultadoValidacaoClinica {
  if (!Number.isFinite(valorMgDl) || valorMgDl <= 0) {
    return {
      valido: false,
      mensagemErro: 'Informe um valor de glicose válido.',
    };
  }

  if (valorMgDl < GLICOSE_MINIMA_MG_DL || valorMgDl > GLICOSE_MAXIMA_MG_DL) {
    return {
      valido: false,
      mensagemErro: `Valor de glicemia clinicamente irreal (${valorMgDl} mg/dL). Informe um valor entre ${GLICOSE_MINIMA_MG_DL} e ${GLICOSE_MAXIMA_MG_DL} mg/dL.`,
    };
  }

  return { valido: true };
}

export function validarLimitesPressao(
  sistolicaMmHg: number,
  diastolicaMmHg: number,
): ResultadoValidacaoClinica {
  if (
    !Number.isFinite(sistolicaMmHg) ||
    !Number.isFinite(diastolicaMmHg) ||
    sistolicaMmHg <= 0 ||
    diastolicaMmHg <= 0
  ) {
    return {
      valido: false,
      mensagemErro: 'Informe valores válidos para as pressões máxima e mínima.',
    };
  }

  if (sistolicaMmHg < SISTOLICA_MINIMA_MMHG || sistolicaMmHg > SISTOLICA_MAXIMA_MMHG) {
    return {
      valido: false,
      mensagemErro: `Pressão máxima (sistólica) clinicamente irreal (${sistolicaMmHg} mmHg). Informe um valor entre ${SISTOLICA_MINIMA_MMHG} e ${SISTOLICA_MAXIMA_MMHG} mmHg.`,
    };
  }

  if (diastolicaMmHg < DIASTOLICA_MINIMA_MMHG || diastolicaMmHg > DIASTOLICA_MAXIMA_MMHG) {
    return {
      valido: false,
      mensagemErro: `Pressão mínima (diastólica) clinicamente irreal (${diastolicaMmHg} mmHg). Informe um valor entre ${DIASTOLICA_MINIMA_MMHG} e ${DIASTOLICA_MAXIMA_MMHG} mmHg.`,
    };
  }

  if (sistolicaMmHg <= diastolicaMmHg) {
    return {
      valido: false,
      mensagemErro: 'A pressão máxima (sistólica) deve ser maior que a mínima (diastólica).',
    };
  }

  return { valido: true };
}