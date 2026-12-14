/**
 * Motor puro — LC 224/2025: presunção do IRPJ/CSLL em dois estágios.
 *
 * LC 224/2025, art. 1º, §4º, VII e §5º + IN RFB 2.306/2026 (arts. 14-15):
 * acréscimo de 10% nos percentuais de presunção do IRPJ e da CSLL sobre a
 * parcela da receita bruta que exceder R$ 5.000.000,00 no ano-calendário
 * (limite proporcional de R$ 1.250.000,00 por trimestre).
 * IRPJ a partir do 1º trimestre/2026; CSLL a partir do 2º trimestre/2026.
 *
 * Regra Adri: os campos na UI nascem vazios/zerados — este motor só é aplicado
 * pela página quando há input. Com os campos vazios, o comportamento atual
 * (presunção fixa) permanece exatamente igual.
 * IRPJ = 15% sobre a base total + adicional de 10% sobre a base que exceder
 * R$ 60.000,00 no trimestre (Lei 9.249/95, art. 3º); CSLL = 9% (art. 25).
 */

export interface PresuncaoDoisEstagiosInput {
  /** Receita bruta do trimestre (a DRE do Presumido apura por trimestre) */
  receitaBrutaTrimestral: number
  /** Limite trimestral de receita bruta (R$). Default legal: 1.250.000,00 */
  limiteTrimestral?: number
  /** Acréscimo nos percentuais de presunção (%). Default legal: 10 */
  acrescimoPercent?: number
  /** Presunção normal do IRPJ (%). Default: 8 (comércio/indústria — Lei 9.249/95, art. 15) */
  presuncaoIrpjPercent?: number
  /** Presunção normal da CSLL (%). Default: 12 (Lei 9.249/95, art. 20) */
  presuncaoCsllPercent?: number
}

export interface PresuncaoMemoriaLinha {
  ordem: number
  estagio: 'estagio-1' | 'estagio-2' | 'total'
  descricao: string
  formula: string
  valor: number
  formatacao: 'moeda' | 'percentual'
  fundamentacao: string
}

export interface PresuncaoDoisEstagiosResultado {
  limiteTrimestral: number
  acrescimoPercent: number
  /** IRPJ básico = 15% × base total (Lei 9.249/95, art. 3º) */
  irpjBasico: number
  /** Adicional de IRPJ = 10% × (base total − 60.000), se positiva (Lei 9.249/95, art. 3º) */
  irpjAdicional: number
  /** IRPJ total = básico + adicional */
  irpj: number
  /** CSLL = 9% × base total (Lei 9.249/95, art. 25) */
  csll: number
  receitaAteLimite: number
  receitaExcedente: number
  /** Estágio 1: base de presunção normal do IRPJ (receita até o limite × presunção) */
  baseNormalIrpj: number
  /** Estágio 2: base do excedente com presunção majorada */
  baseExcedenteIrpj: number
  baseTotalIrpj: number
  baseNormalCsll: number
  baseExcedenteCsll: number
  baseTotalCsll: number
  /** Presunção majorada do IRPJ no excedente, em % (ex.: 8% + 10% = 8,8%) */
  presuncaoIrpjExcedentePercent: number
  /** Presunção majorada da CSLL no excedente, em % (ex.: 12% + 10% = 13,2%) */
  presuncaoCsllExcedentePercent: number
  memoria: PresuncaoMemoriaLinha[]
}

/** Limite proporcional trimestral (R$ 5.000.000,00/ano ÷ 4) — LC 224/2025, art. 1º, §5º */
export const LIMITE_TRIMESTRAL_DEFAULT = 1250000
/** Acréscimo legal nos percentuais de presunção — LC 224/2025, art. 1º, §4º, VII */
export const ACRESCIMO_DEFAULT = 10

const r2 = (v: number) => Math.round(v * 100) / 100

export function calcularPresuncaoDoisEstagios(
  input: PresuncaoDoisEstagiosInput,
): PresuncaoDoisEstagiosResultado {
  const receita = Math.max(0, input.receitaBrutaTrimestral || 0)
  const limite =
    typeof input.limiteTrimestral === 'number' && Number.isFinite(input.limiteTrimestral)
      ? input.limiteTrimestral
      : LIMITE_TRIMESTRAL_DEFAULT
  const acrescimo =
    typeof input.acrescimoPercent === 'number' && Number.isFinite(input.acrescimoPercent)
      ? input.acrescimoPercent
      : ACRESCIMO_DEFAULT
  const presIrpj = input.presuncaoIrpjPercent ?? 8
  const presCsll = input.presuncaoCsllPercent ?? 12

  const receitaAteLimite = Math.min(receita, limite)
  const receitaExcedente = Math.max(0, r2(receita - limite))
  const fatorMajoracao = 1 + acrescimo / 100

  const presuncaoIrpjExcedentePercent = r2(presIrpj * fatorMajoracao)
  const presuncaoCsllExcedentePercent = r2(presCsll * fatorMajoracao)

  // Estágio 1 — presunção normal sobre a receita até o limite
  const baseNormalIrpj = r2((receitaAteLimite * presIrpj) / 100)
  const baseNormalCsll = r2((receitaAteLimite * presCsll) / 100)

  // Estágio 2 — presunção majorada sobre o excedente
  const baseExcedenteIrpj = r2(receitaExcedente * (presIrpj / 100) * fatorMajoracao)
  const baseExcedenteCsll = r2(receitaExcedente * (presCsll / 100) * fatorMajoracao)

  // Totais: sem excedente, preserva a fórmula original exata (presunção fixa sobre toda a receita)
  const baseTotalIrpj =
    receitaExcedente > 0
      ? r2(baseNormalIrpj + baseExcedenteIrpj)
      : (receitaAteLimite * presIrpj) / 100
  const baseTotalCsll =
    receitaExcedente > 0
      ? r2(baseNormalCsll + baseExcedenteCsll)
      : (receitaAteLimite * presCsll) / 100

  // IRPJ/CSLL sobre a base total — mesmas alíquotas e adicional do fluxo atual
  const irpjBasico = Math.round(((baseTotalIrpj * 15.0) / 100) * 100) / 100
  const irpjExcessoBase = Math.max(0, baseTotalIrpj - 60000.0)
  const irpjAdicional = Math.round(((irpjExcessoBase * 10.0) / 100) * 100) / 100
  const irpj = Math.round((irpjBasico + irpjAdicional) * 100) / 100
  const csll = Math.round(((baseTotalCsll * 9.0) / 100) * 100) / 100

  const FUND_LC = 'LC 224/2025, art. 1º, §4º, VII e §5º; IN RFB 2.306/2026, arts. 14-15'

  const memoria: PresuncaoMemoriaLinha[] = [
    {
      ordem: 1,
      estagio: 'estagio-1',
      descricao: 'Receita bruta do trimestre — até o limite',
      formula: 'min(Receita bruta · Limite trimestral)',
      valor: r2(receitaAteLimite),
      formatacao: 'moeda',
      fundamentacao: FUND_LC,
    },
    {
      ordem: 2,
      estagio: 'estagio-1',
      descricao: 'Estágio 1 — Base presumida IRPJ (presunção normal)',
      formula: `Receita até o limite × ${presIrpj}%`,
      valor: baseNormalIrpj,
      formatacao: 'moeda',
      fundamentacao: 'Lei 9.249/95, art. 15 (presunção normal)',
    },
    {
      ordem: 3,
      estagio: 'estagio-1',
      descricao: 'Estágio 1 — Base presumida CSLL (presunção normal)',
      formula: `Receita até o limite × ${presCsll}%`,
      valor: baseNormalCsll,
      formatacao: 'moeda',
      fundamentacao: 'Lei 9.249/95, art. 20 (presunção normal)',
    },
    {
      ordem: 4,
      estagio: 'estagio-2',
      descricao: 'Receita bruta excedente ao limite',
      formula: 'max(0 · Receita bruta − Limite trimestral)',
      valor: receitaExcedente,
      formatacao: 'moeda',
      fundamentacao: FUND_LC,
    },
    {
      ordem: 5,
      estagio: 'estagio-2',
      descricao: 'Estágio 2 — Presunção majorada do IRPJ no excedente',
      formula: `${presIrpj}% × (1 + ${acrescimo}%/100) = ${presuncaoIrpjExcedentePercent}%`,
      valor: presuncaoIrpjExcedentePercent,
      formatacao: 'percentual',
      fundamentacao: 'LC 224/2025, art. 1º, §4º, VII (acréscimo nos percentuais de presunção)',
    },
    {
      ordem: 6,
      estagio: 'estagio-2',
      descricao: 'Estágio 2 — Base presumida IRPJ sobre o excedente',
      formula: `Receita excedente × ${presuncaoIrpjExcedentePercent}%`,
      valor: baseExcedenteIrpj,
      formatacao: 'moeda',
      fundamentacao: FUND_LC,
    },
    {
      ordem: 7,
      estagio: 'estagio-2',
      descricao: 'Estágio 2 — Presunção majorada da CSLL no excedente',
      formula: `${presCsll}% × (1 + ${acrescimo}%/100) = ${presuncaoCsllExcedentePercent}%`,
      valor: presuncaoCsllExcedentePercent,
      formatacao: 'percentual',
      fundamentacao: 'LC 224/2025, art. 1º, §4º, VII (acréscimo nos percentuais de presunção)',
    },
    {
      ordem: 8,
      estagio: 'estagio-2',
      descricao: 'Estágio 2 — Base presumida CSLL sobre o excedente',
      formula: `Receita excedente × ${presuncaoCsllExcedentePercent}%`,
      valor: baseExcedenteCsll,
      formatacao: 'moeda',
      fundamentacao: FUND_LC,
    },
    {
      ordem: 9,
      estagio: 'total',
      descricao: 'Base presumida total IRPJ (dois estágios)',
      formula: 'Estágio 1 + Estágio 2',
      valor: baseTotalIrpj,
      formatacao: 'moeda',
      fundamentacao: `${FUND_LC} · IRPJ desde o 1º trimestre/2026`,
    },
    {
      ordem: 10,
      estagio: 'total',
      descricao: 'Base presumida total CSLL (dois estágios)',
      formula: 'Estágio 1 + Estágio 2',
      valor: baseTotalCsll,
      formatacao: 'moeda',
      fundamentacao: `${FUND_LC} · CSLL desde o 2º trimestre/2026`,
    },
    {
      ordem: 11,
      estagio: 'total',
      descricao: 'IRPJ — alíquota básica (15%)',
      formula: `Base total IRPJ × 15% = ${irpjBasico.toFixed(2)}`,
      valor: irpjBasico,
      formatacao: 'moeda',
      fundamentacao: 'Lei 9.249/95, art. 3º',
    },
    {
      ordem: 12,
      estagio: 'total',
      descricao: 'IRPJ — adicional (10% sobre a base que exceder R$ 60.000,00 no trimestre)',
      formula: `max(0 · ${baseTotalIrpj.toFixed(2)} − 60.000,00) × 10% = ${irpjAdicional.toFixed(2)}`,
      valor: irpjAdicional,
      formatacao: 'moeda',
      fundamentacao: 'Lei 9.249/95, art. 3º, §1º',
    },
    {
      ordem: 13,
      estagio: 'total',
      descricao: 'CSLL — alíquota de 9%',
      formula: `Base total CSLL × 9% = ${csll.toFixed(2)}`,
      valor: csll,
      formatacao: 'moeda',
      fundamentacao: 'Lei 9.249/95, art. 25',
    },
  ]

  return {
    limiteTrimestral: limite,
    acrescimoPercent: acrescimo,
    irpjBasico,
    irpjAdicional,
    irpj,
    csll,
    receitaAteLimite: r2(receitaAteLimite),
    receitaExcedente,
    baseNormalIrpj,
    baseExcedenteIrpj,
    baseTotalIrpj,
    baseNormalCsll,
    baseExcedenteCsll,
    baseTotalCsll,
    presuncaoIrpjExcedentePercent,
    presuncaoCsllExcedentePercent,
    memoria,
  }
}

/**
 * Regra Adri: o motor só é aplicado quando há input. Página e comparativo
 * chamam esta função com os valores digitados ('' = campo vazio → null).
 * Ativo quando AO MENOS UM dos dois campos está preenchido; o campo
 * não preenchido assume o default legal (limite 1.250.000 · acréscimo 10%).
 */
export function parseCampoDoisEstagios(bruto: string | number | null | undefined): number | null {
  if (bruto === null || bruto === undefined) return null
  const s = String(bruto).trim()
  if (s === '') return null
  const n = Number(s.replace(/\./g, '').replace(',', '.'))
  if (!Number.isFinite(n) || n < 0) return null
  return n
}
