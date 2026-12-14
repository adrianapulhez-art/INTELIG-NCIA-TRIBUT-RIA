/**
 * Motor de presunção de IRPJ/CSLL em DOIS ESTÁGIOS — Lucro Presumido
 *
 * Base legal (sinalização chancelada pela Adri):
 *   LC 224/2025, art. 1º, §4º, VII e §5º + IN RFB 2.306/2026 (arts. 14-15):
 *   acréscimo de 10 p.p... (na verdade: acréscimo de 10% — i.e. +10% RELATIVO) nos percentuais de
 *   presunção do IRPJ/CSLL sobre a receita bruta que exceder R$ 5.000.000,00/ano
 *   (limite proporcional de R$ 1.250.000,00/trimestre);
 *   IRPJ desde o 1º trim/2026, CSLL desde o 2º trim/2026.
 *
 * Semântica do acréscimo (leitura chancelada): o percentual de presunção sobre a PARCELA
 * EXCEDENTE recebe acréscimo de 10% — ou seja, presunção do excedente = presunção normal × 1,10.
 * Para comércio/indústria (8% / 12%): 8,8% / 13,2% no excedente.
 *
 * PROTEÇÃO DOS OUROS: quando a receita bruta é menor ou igual ao limite trimestral,
 * a presunção é 100% do estágio normal (percentuais sem acréscimo) — resultado idêntico
 * ao apurado antes desta mudança.
 */

export interface PresuncaoDoisEstagiosInput {
  /** Receita bruta do período (trimestre) sobre a qual incide a presunção */
  receitaBruta: number
  /** Percentual de presunção normal do IRPJ (ex.: 8 para comércio/indústria) */
  presuncaoNormalIrpj: number
  /** Percentual de presunção normal da CSLL (ex.: 12 para comércio/indústria) */
  presuncaoNormalCsll: number
  /**
   * Limite trimestral proporcional de receita bruta (R$). Padrão legal: 1.250.000,00.
   * Pode ser undefined/0 — nesse caso o motor trata como LIMITE INFINITO (nenhum excedente),
   * preservando integralmente o comportamento anterior (proteção dos ouros).
   */
  limiteTrimestral?: number | null
  /**
   * Acréscimo percentual (p.p. RELATIVOS, ex.: 10 = +10% relativo) sobre os percentuais de
   * presunção aplicados à parcela excedente. Padrão legal: 10. undefined/0 ⇒ sem acréscimo.
   */
  acrescimoPercentual?: number | null
}

export interface PresuncaoDoisEstagiosResultado {
  /** true quando existe parcela excedente (> limite) */
  temExcedente: boolean
  /** Parcela da receita tributada no estágio normal (min(receita, limite)) */
  receitaEstagioNormal: number
  /** Parcela da receita tributada com acréscimo (max(0, receita - limite)) */
  receitaExcedente: number
  /** Presunção normal (p.p., ex.: 8) */
  presuncaoNormalIrpj: number
  presuncaoNormalCsll: number
  /** Presunção do excedente (p.p., ex.: 8,8 / 13,2) — igual à normal quando não há excedente */
  presuncaoExcedenteIrpj: number
  presuncaoExcedenteCsll: number
  /** Base presumida por estágio */
  baseIrpjNormal: number
  baseIrpjExcedente: number
  baseCsllNormal: number
  baseCsllExcedente: number
  /** Bases presumidas totais (soma dos estágios) */
  totalBaseIrpj: number
  totalBaseCsll: number
}

const r2 = (v: number): number => Math.round(v * 100) / 100

/**
 * Calcula a presunção de IRPJ/CSLL em dois estágios (LC 224/2025, art. 1º, §4º, VII e §5º).
 * Função PURA — sem estado, sem leitura de contexto. Usada pela DRE do Lucro Presumido.
 */
export function calcularPresuncaoDoisEstagios(
  input: PresuncaoDoisEstagiosInput,
): PresuncaoDoisEstagiosResultado {
  const {
    receitaBruta,
    presuncaoNormalIrpj,
    presuncaoNormalCsll,
    limiteTrimestral,
    acrescimoPercentual,
  } = input

  const receita = r2(Math.max(0, receitaBruta || 0))
  const presIrpj = Math.max(0, presuncaoNormalIrpj || 0)
  const presCsll = Math.max(0, presuncaoNormalCsll || 0)

  // Limite só é considerado se for um número positivo finito. Caso contrário ⇒ sem excedente.
  const limiteValido =
    typeof limiteTrimestral === 'number' &&
    Number.isFinite(limiteTrimestral) &&
    limiteTrimestral > 0

  const acrescimoValido =
    typeof acrescimoPercentual === 'number' &&
    Number.isFinite(acrescimoPercentual) &&
    acrescimoPercentual > 0

  // Sem limite válido OU sem acréscimo válido ⇒ presunção normal integral (ouros preservados)
  if (!limiteValido || !acrescimoValido) {
    const baseIrpj = r2((receita * presIrpj) / 100)
    const baseCsll = r2((receita * presCsll) / 100)
    return {
      temExcedente: false,
      receitaEstagioNormal: receita,
      receitaExcedente: 0,
      presuncaoNormalIrpj: presIrpj,
      presuncaoNormalCsll: presCsll,
      presuncaoExcedenteIrpj: presIrpj,
      presuncaoExcedenteCsll: presCsll,
      baseIrpjNormal: baseIrpj,
      baseIrpjExcedente: 0,
      baseCsllNormal: baseCsll,
      baseCsllExcedente: 0,
      totalBaseIrpj: baseIrpj,
      totalBaseCsll: baseCsll,
    }
  }

  const limite = r2(limiteTrimestral as number)
  const receitaNormal = Math.min(receita, limite)
  const receitaExc = Math.max(0, r2(receita - limite))

  // Acréscimo de 10% RELATIVO: presunção do excedente = normal × (1 + acréscimo/100)
  const fator = 1 + (acrescimoPercentual as number) / 100
  const presExcIrpj = r2(presIrpj * fator * 100) / 100
  const presExcCsll = r2(presCsll * fator * 100) / 100

  const baseIrpjNormal = r2((receitaNormal * presIrpj) / 100)
  const baseIrpjExc = r2((receitaExc * presExcIrpj) / 100)
  const baseCsllNormal = r2((receitaNormal * presCsll) / 100)
  const baseCsllExc = r2((receitaExc * presExcCsll) / 100)

  return {
    temExcedente: receitaExc > 0,
    receitaEstagioNormal: receitaNormal,
    receitaExcedente: receitaExc,
    presuncaoNormalIrpj: presIrpj,
    presuncaoNormalCsll: presCsll,
    presuncaoExcedenteIrpj: presExcIrpj,
    presuncaoExcedenteCsll: presExcCsll,
    baseIrpjNormal,
    baseIrpjExcedente: baseIrpjExc,
    baseCsllNormal,
    baseCsllExcedente: baseCsllExc,
    totalBaseIrpj: r2(baseIrpjNormal + baseIrpjExc),
    totalBaseCsll: r2(baseCsllNormal + baseCsllExc),
  }
}
