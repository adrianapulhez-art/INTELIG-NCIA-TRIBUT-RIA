import type { ItemIntegracaoArt12 } from './integracaoComprasArt12'

/**
 * ============================================================================
 * MOTOR ART. 12 — CMV POR EXERCÍCIO CONFORME A LC 214/2025 (v2)
 * Estrutura da proposta da CEO adotada em 23/09/2026 (Opção A).
 * ============================================================================
 * Mudanças v2:
 * 1. PIS/COFINS do fornecedor sobre BASE SEM ICMS (tese do século — STJ RE
 *    1.188.403; STF Tema 1098, RE 1.210.186). Coerente com a Composição dos
 *    Tributos do Markup. Substitui o 3,65%/9,25% sobre bruto do v1.
 * 2. Memória do lado Exercício em 2 BLOCOS titulados:
 *    BLOCO 1 — Formação do preço do fornecedor (até o preço da nota);
 *    BLOCO 2 — Custo da aquisição para o comprador (até o custo unitário).
 * 3. Seletor baseIcmsTransicao: 'fisco' | 'contribuinte' — a lei não define se
 *    CBS/IBS integram a base do ICMS na transição (2026–2032).
 *    Fisco: integram — ICMS por dentro sobre operação + CBS + IBS.
 *    Contribuinte: não integram (PLP 16/25). Cadeia plena fecha igual nas duas
 *    (o crédito lava o destaque); muda a nota e o custo do comprador SN.
 * 4. Erro de R$ 0,36 da proposta original corrigido (base limpa 33.498,97).
 *
 * FUNDAMENTOS (verificados no texto da lei, Planalto/normas.leg.br):
 * - Art. 12, caput: base = valor da operação.
 * - Art. 12, §1º, IV: frete cobrado pelo fornecedor INTEGRA a base.
 * - Art. 12, §2º, I: IBS/CBS não integram a própria base (por fora).
 * - Art. 12, §2º, II: IPI não integra a base (fora em TODOS os exercícios).
 * - Art. 12, §2º, V: ICMS, ISS, PIS e COFINS não integram a base —
 *   vigência EXPRESSA de 01/01/2026 a 31/12/2032 (fundamenta o 2033 pendente).
 * - Art. 47, §2º: crédito do adquirente = débito destacado no documento fiscal.
 * - Art. 344: IBS 2027–2028 = 0,1% (0,05% estadual + 0,05% municipal).
 * - Art. 347: CBS 2027–2028 = alíquota de referência − 0,1 p.p.
 * - ADCT art. 128, I–IV: ICMS/ISS a 9/10 (2029), 8/10 (2030), 7/10 (2031), 6/10 (2032).
 * - ADCT art. 129: ICMS/ISS extintos a partir de 2033.
 * - CF art. 153, §3º + LC 214 art. 454: IPI zerado a partir de 2027,
 *   ressalvados produtos com industrialização incentivada na ZFM (ADCT art. 92-B).
 * - LC 123/2006: fornecedor do Simples Nacional — nota congelada, sem destaque.
 *
 * PACTO DA HONESTIDADE: nenhuma premissa escondida. O que a lei não define
 * está marcado "pendente de definição" (2033; base do ICMS na transição).
 * ============================================================================
 */

export type ExercicioKey = 2026 | 2027 | 2028 | 2029 | 2030 | 2031 | 2032 | 2033
export type RegimeId = 'presumido' | 'real' | 'simples' | 'simples_hibrido'
export type PerfilId = 'comercio' | 'industria'
export type RepasseMode = 'integral' | 'parcial' | 'nenhum'
export type Semaforo = 'verde' | 'ambar' | 'vermelho'
export type BaseIcmsTransicao = 'fisco' | 'contribuinte'
/** Validade da exclusão/efeito da linha: integral = expresso na lei; condicionada = depende de fato/prática; pendente = sem definição legal. */
export type Validade = 'integral' | 'condicionada' | 'nao_aplicavel' | 'pendente'

export interface Fundamento {
  dispositivo: string
  efeito: string
  validade: Validade
  nota?: string
}

export interface ScheduleRowArt {
  exercicio: ExercicioKey
  cbsRate: number // % CBS no exercício
  ibsRate: number // % IBS no exercício
  icmsPct: number // fração da alíquota de ICMS/ISS vigente (100 = integral)
  ipiZero: boolean // IPI zerado a partir de 2027 (ressalva ZFM tratada à parte)
  habilitado: boolean
  pendente?: string
}

/** Fração do IBS na transição = complementar à fração do ICMS (ADCT art. 128): 2029 → 1/10 de 17,7% etc. */
export const IBS_PLENO = 17.7

/** CBS editável (decisão da CEO, 04/10): o contador simula outra projeção ANTES da
 *  publicação e digita a alíquota REAL depois que o Senado fixar (art. 349). Escopo
 *  da rodada: SÓ 2027 e 2028 (mesma regra do art. 347).
 *  FONTE (chancelada pela Adri, 09/12/2026): o Senado Federal fixou a CBS de referência
 *  de 2027 em 10,5% — Resolução do Senado PRS 76/2026 (parecer Eduardo Braga ao AVS 1/2026),
 *  nos termos do art. 349, §14, da LC 214/2025. A resolução reduz 0,1 p.p. da referência para
 *  compensar o IBS de 0,1% em 2027–2028: alíquota-PADRÃO (a que incide) = 10,4% em 2027 e 2028.
 *  Redutor de compras públicas: 39,7% (o TCU havia proposto 44,2%).
 *  2026 é cravado em lei (art. 342, 0,9%) e NÃO é editável.
 *  IBS 2027-28 = 0,1% cravado (art. 344). */
export const CBS_EDITAVEL_EXERCICIOS: ExercicioKey[] = [2027, 2028]
export const CBS_DEFAULT = 10.4

/** Aplica o override de CBS do usuário (quando houver) na linha do cronograma.
 *  Fora de 2027/2028 (ou sem override) devolve a linha ORIGINAL — nada muda. */
export function aplicarOverrideCbsArt12(row: ScheduleRowArt, cbsOverride?: number): ScheduleRowArt {
  if (cbsOverride === undefined || !CBS_EDITAVEL_EXERCICIOS.includes(row.exercicio)) return row
  const v = r2(cbsOverride)
  if (v <= 0) return row
  return { ...row, cbsRate: v }
}

export const CRONOGRAMA_ART12: ScheduleRowArt[] = [
  { exercicio: 2026, cbsRate: 0.9, ibsRate: 0.1, icmsPct: 100, ipiZero: false, habilitado: true },
  // 2027/2028: CBS padrão 10,4% (referência 10,5% do Senado − 0,1 p.p. que compensa o IBS
  // de 0,1%) — PRS 76/2026. Anos seguintes PRESERVADOS (a fonte não citou novos percentuais).
  { exercicio: 2027, cbsRate: 10.4, ibsRate: 0.1, icmsPct: 100, ipiZero: true, habilitado: true },
  { exercicio: 2028, cbsRate: 10.4, ibsRate: 0.1, icmsPct: 100, ipiZero: true, habilitado: true },
  { exercicio: 2029, cbsRate: 11.3, ibsRate: 1.77, icmsPct: 90, ipiZero: true, habilitado: true },
  { exercicio: 2030, cbsRate: 11.3, ibsRate: 3.54, icmsPct: 80, ipiZero: true, habilitado: true },
  { exercicio: 2031, cbsRate: 11.3, ibsRate: 5.31, icmsPct: 70, ipiZero: true, habilitado: true },
  { exercicio: 2032, cbsRate: 11.3, ibsRate: 7.08, icmsPct: 60, ipiZero: true, habilitado: true },
  {
    exercicio: 2033,
    cbsRate: 11.3,
    ibsRate: IBS_PLENO,
    icmsPct: 0,
    ipiZero: true,
    habilitado: false,
    pendente:
      'Pendente de definição: a exclusão do §2º, V (ICMS/ISS/PIS/COFINS fora da base) vigora expressamente só até 31/12/2032. A partir de 2033 a lei não define o tratamento da base na aquisição (ICMS extinto pelo ADCT art. 129) — sem cálculo até definição regulamentar.',
  },
]

export interface CmvArt12Input {
  quantity: number
  unitPrice: number
  freightValue: number
  icmsRate: number // % ICMS na mercadoria
  icmsFreightRate: number // % ICMS no frete
  ipiRate: number // % IPI (só indústria; ZFM mantém)
  // CLASSIFICAÇÃO FISCAL NCM/SH — LC 214/2025 (Fase 3 — Adriana)
  ncm?: string
  ncmPercentualReducao?: number
  ncmAnexo?: string
  ncmArtigoOrigem?: string
  ncmDescricaoReducao?: string
  ncmFonte?: string
  cClassTribCodigo?: string
}

/** Caso canônico: 30 un. × R$ 1.400,00 + frete R$ 400,00; ICMS 18%; IPI 10% (só indústria). */
export const CASO_CANONICO_ART12: CmvArt12Input = {
  quantity: 30,
  unitPrice: 1400,
  freightValue: 400,
  icmsRate: 18,
  icmsFreightRate: 18,
  ipiRate: 10,
}

export interface CellConfigArt {
  fornecedorRegime: RegimeId
  fornecedorPerfil: PerfilId
  compradorRegime: RegimeId
  compradorPerfil: PerfilId
  zfm: boolean
  repasse: RepasseMode
  repassePct: number // % quando repasse = 'parcial'
  /** Tese sobre a base do ICMS na transição (2026–2032): 'fisco' (padrão) ou 'contribuinte' (PLP 16/25). */
  baseIcmsTransicao: BaseIcmsTransicao
  /** PERFIL DO FORNECEDOR SN (apresentação da memória — NÃO altera custos): anexo, faixa,
   *  alíquota efetiva do RBT12 e partilha interna do DAS (LC 123/2006, art. 3º, §12º +
   *  Anexo XX, redação LC 214/2025). Padrão: Anexo I (comércio), 1ª faixa, 4,00%. */
  perfilFornecedorSN?: {
    anexo: string
    faixa: string
    efetivaPct: number
    icmsFracPct: number // fração da alíquota efetiva destinada ao ICMS no anexo
    tipo?: 'puro' | 'hibrido'
  }
}
export const PERFIL_SN_PADRAO = {
  anexo: 'Anexo I (comércio)',
  faixa: '1ª faixa (RBT12 até R$ 180.000,00)',
  efetivaPct: 4.0,
  icmsFracPct: 34.0,
  tipo: 'puro' as const,
}

export const CONFIG_PADRAO_ART12: CellConfigArt = {
  fornecedorRegime: 'presumido',
  fornecedorPerfil: 'comercio',
  compradorRegime: 'presumido',
  compradorPerfil: 'comercio',
  zfm: false,
  repasse: 'integral',
  repassePct: 50,
  baseIcmsTransicao: 'fisco',
}

export interface MemoryLineArt {
  key: string
  label: string
  formula: string
  value: number // positivo = soma ao bruto; negativo = dedução/crédito
  kind: 'bruto' | 'credito' | 'debito' | 'nota'
  fundamento: Fundamento
  /** BLOCO da memória (estrutura da proposta): 1 = formação do preço do fornecedor; 2 = custo da aquisição do comprador. */
  bloco: 1 | 2
  /** Subtotal do bloco: 'preco_nota' (fim do bloco 1), 'custo_unitario' (fim do bloco 2) ou marcadores de subtotais intermediários/SN. */
  subtotal?:
    | 'preco_nota'
    | 'custo_unitario'
    | 'compras_liquidas_hoje'
    | 'custo_unitario_hoje'
    | 'preco_nota_sn'
  /** Camada de auditoria (Fase A): derivação passo a passo, 6 casas, sem arredondamento intermediário. */
  passos?: DerivaPasso[]
}

/** Um passo de derivação: conta explícita com precisão de 6 casas e origem legal/técnica. */
export interface DerivaPasso {
  ordem: number
  descricao: string
  expressao: string
  /** Resultado do passo em 6 casas (string pt-BR) — nunca truncado. */
  resultado: string
  /** Origem da constante ou dispositivo legal do passo. */
  fundamento?: string
}

export interface SideResultArt {
  lines: MemoryLineArt[]
  bruto: number
  creditos: number
  debitos: number // CBS+IBS destacados na nota (custo quando não creditáveis)
  baseLimpa: number | null
  liquido: number
  unitario: number
}

export interface CellResultArt {
  hoje: SideResultArt
  exercicio: SideResultArt
  deltaPct: number
  semaforo: Semaforo
  porque: string
}

export const r2 = (x: number): number => Math.floor(x * 100 + 0.5) / 100

const fmt = (v: number): string =>
  v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Quantidade SEMPRE inteira na exibição (regra da CEO, 25/09): "60 unid.", nunca "60,00 unid.". */
const fmtQtd = (v: number): string => {
  const n = Math.round(Number.isFinite(v) ? v : 0)
  return n.toLocaleString('pt-BR')
}

/** Exibição de grandeza não-monetária com EXATAMENTE 6 casas (auditabilidade — nunca truncar). */
const fmt6 = (v: number): string =>
  v.toLocaleString('pt-BR', { minimumFractionDigits: 6, maximumFractionDigits: 6 })

/** Exibição de valor monetário intermediário: 6 casas + versão comercial entre parênteses. */
const fmtMoney6 = (v: number): string => `${fmt6(v)} (R$ ${fmt(v)})`

/** PIS/COFINS embutido no preço do fornecedor — ALÍQUOTA sobre BASE SEM ICMS (tese do século). */
const EMBUTIDO: Record<RegimeId, number> = {
  presumido: 0.0365,
  real: 0.0925,
  simples: 0,
  simples_hibrido: 0,
}
export const EMBUTIDO_LABEL: Record<RegimeId, string> = {
  presumido: '3,65% (cumulativo — LP)',
  real: '9,25% (não cumulativo — LR)',
  simples: '— (SN)',
  simples_hibrido: '— (SN híbrido — IBS/CBS por fora)',
}

/**
 * FATOR DE REPASSE (v2 — tese do século na base do PIS/COFINS).
 *
 * O fornecedor hoje cobra o bruto B que contém, embutidos "por dentro", o ICMS
 * (alíquota t) e o PIS/COFINS (e) incidentes sobre a BASE SEM ICMS — tese do
 * século (STJ RE 1.188.403; STF Tema 1098). Receita líquida dele HOJE:
 *
 *   B − t·B − e·(B − t·B) = B·(1 − t)·(1 − e)
 *
 * No exercício (≥ 2027) PIS/COFINS estão extintos (EC 132, art. 22, I) e a CBS
 * entra por fora (art. 12, §2º, I). Preservando a receita líquida:
 *
 *   B·f·(1 − t_ex) = B·(1 − t)·(1 − e)
 *   f = (1 − t)·(1 − e) / (1 − t_ex)
 *
 * onde t_ex = t × fração do exercício (ADCT art. 128). Em 2026 não há mudança
 * de tributos do fornecedor: f = 1. Fornecedor SN: nota congelada: f = 1.
 *
 * A tese do FISCO (CBS/IBS dentro da base do ICMS) atua no DESEMBUTE da nota
 * (preço da nota = (base+CBS+IBS)÷(1−t_ex)), não no fator — a receita líquida
 * alvo do fornecedor é a mesma nas duas teses.
 */
export function fatorRepasseArt12(
  config: CellConfigArt,
  input: CmvArt12Input,
  row: ScheduleRowArt,
): number {
  if (config.fornecedorRegime === 'simples' || config.fornecedorRegime === 'simples_hibrido')
    return 1
  if (row.exercicio === 2026) return 1
  const t = input.icmsRate / 100
  const e = EMBUTIDO[config.fornecedorRegime]
  const tEx = t * (row.icmsPct / 100)
  const fIntegral = ((1 - t) * (1 - e)) / (1 - tEx)
  if (config.repasse === 'integral') return fIntegral
  if (config.repasse === 'nenhum') return 1
  return 1 + (config.repassePct / 100) * (fIntegral - 1)
}

/** Lado HOJE (régua): sem Art. 12 — direito atual. Custo canônico R$ 1.158,93/un no caso LP×LP comércio. */
export function computeHojeArt12(input: CmvArt12Input, config: CellConfigArt): SideResultArt {
  const semFund: Fundamento = {
    dispositivo: '—',
    efeito: 'regra atual (baseline)',
    validade: 'nao_aplicavel',
  }
  const merc = r2(input.quantity * input.unitPrice)
  const frete = r2(input.freightValue)
  const temIpi = config.fornecedorPerfil === 'industria' && input.ipiRate > 0
  const ipiValor = temIpi ? r2(merc * (input.ipiRate / 100)) : 0
  const bruto = r2(merc + frete + ipiValor)

  const lines: MemoryLineArt[] = [
    {
      key: 'mercadoria',
      label: 'Mercadoria',
      formula: `${fmtQtd(input.quantity)} un. × ${fmt(input.unitPrice)}`,
      value: merc,
      kind: 'bruto',
      bloco: 1,
      fundamento: semFund,
    },
    {
      key: 'frete',
      label: 'Frete',
      formula: 'valor da nota',
      value: frete,
      kind: 'bruto',
      bloco: 1,
      fundamento: semFund,
    },
  ]
  if (temIpi) {
    lines.push({
      key: 'ipi',
      label: 'IPI destacado',
      formula: `${fmt(merc)} × ${fmt(input.ipiRate)}%`,
      value: ipiValor,
      kind: 'bruto',
      bloco: 1,
      fundamento: semFund,
    })
  }

  const icmsMerc = r2(merc * (input.icmsRate / 100))
  const icmsFrete = r2(frete * (input.icmsFreightRate / 100))
  // Adquirente pleno (LP/LR) comprando de SN HÍBRIDO — a nota de HOJE do
  // híbrido traz ICMS destacado à alíquota cheia, com crédito integral do adquirente.
  // SN puro permanece sem destaque (LC 123, art. 23, §2º). Comprador SN/SNH segue sem crédito.
  // Híbrido SOMENTE quando explicitamente 'hibrido'; sem perfil explícito/undefined = 'puro'.
  const isFornecedorHibridoHoje =
    config.fornecedorRegime === 'simples_hibrido' || config.perfilFornecedorSN?.tipo === 'hibrido'
  const isFornecedorSN =
    config.fornecedorRegime === 'simples' ||
    config.fornecedorRegime === 'simples_hibrido' ||
    config.perfilFornecedorSN?.tipo === 'puro' ||
    config.perfilFornecedorSN?.tipo === 'hibrido'
  const fornecedorEmite = isFornecedorHibridoHoje || !isFornecedorSN
  const pleno =
    config.compradorRegime !== 'simples' &&
    config.compradorRegime !== 'simples_hibrido' &&
    fornecedorEmite
  // ICMS FRAGMENTADO (padrão Markup — pedido da CEO, 27/09): mercadorias e fretes em
  // linhas separadas, cada uma com a própria conta — nunca consolidado.
  const creditoIcms = pleno ? r2(icmsMerc + icmsFrete) : 0
  lines.push({
    key: 'icms',
    label: '(−) ICMS sobre mercadorias',
    formula: pleno
      ? `${fmt(input.icmsRate)}% × ${fmt(merc)} = ${fmt(icmsMerc)}`
      : config.compradorRegime === 'simples'
        ? 'Comprador SN — sem crédito'
        : 'NF de fornecedor SN — sem destaque',
    value: pleno ? -icmsMerc : 0,
    kind: 'credito',
    bloco: 2,
    fundamento: semFund,
  })
  lines.push({
    key: 'icms_frete',
    label: '(−) ICMS sobre fretes',
    formula: pleno
      ? `${fmt(input.icmsFreightRate)}% × ${fmt(frete)} = ${fmt(icmsFrete)}`
      : 'sem crédito (mesma regra do ICMS sobre mercadorias)',
    value: pleno ? -icmsFrete : 0,
    kind: 'credito',
    bloco: 2,
    fundamento: semFund,
  })

  const basePis = r2(merc - icmsMerc + (frete - icmsFrete))
  // Crédito PIS/COFINS: adquirente Lucro Real no regime não-cumulativo credita PIS 1,65% e COFINS 7,6%
  // inclusive comprando de Lucro Presumido, com ICMS deduzido da base (tese do século, STF RE 574.706).
  // Arredondamento chancelado: meio a meio para cima em cada parcela separadamente.
  const compradorLR = config.compradorRegime === 'real'
  const tomaCreditoLR =
    compradorLR &&
    pleno &&
    (config.fornecedorRegime === 'real' || config.fornecedorRegime === 'presumido')

  const creditoPisParcela = tomaCreditoLR ? r2(basePis * 0.0165) : 0
  const creditoCofinsParcela = tomaCreditoLR ? r2(basePis * 0.076) : 0
  const creditoPis = r2(creditoPisParcela + creditoCofinsParcela)

  lines.push({
    key: 'piscofins',
    label: '(−) Crédito PIS/COFINS (1,65% + 7,6%)',
    formula: tomaCreditoLR
      ? `${fmt(basePis)} × (1,65% + 7,6% = ${fmt(creditoPisParcela)} + ${fmt(creditoCofinsParcela)}) (base sem ICMS — tese do século · ADI SRF 15/2007 + SC COSIT 297/2019)`
      : config.compradorRegime === 'simples' || config.compradorRegime === 'simples_hibrido'
        ? 'Comprador SN — sem crédito'
        : config.compradorRegime === 'presumido'
          ? 'Comprador LP — sem crédito de PIS/COFINS (só ICMS)'
          : 'fornecedor SN — sem destaque',
    value: -creditoPis,
    kind: 'credito',
    bloco: 2,
    fundamento: tomaCreditoLR
      ? {
          dispositivo: 'ADI SRF 15/2007 + SC COSIT 297/2019',
          efeito: 'crédito não-cumulativo PIS 1,65% e COFINS 7,60% sobre aquisição de PJ',
          validade: 'integral',
          nota: 'Base desonerada de ICMS (tese do século, STF RE 574.706).',
        }
      : semFund,
  })

  const tomaIpi = temIpi && config.compradorPerfil === 'industria'
  lines.push({
    key: 'creditoipi',
    label: '(−) Crédito IPI',
    formula: tomaIpi
      ? `${fmt(ipiValor)} (industrial — crédito integral)`
      : temIpi
        ? 'revendedor não credita IPI'
        : 'operação sem IPI',
    value: -(tomaIpi ? ipiValor : 0),
    kind: 'credito',
    bloco: 2,
    fundamento: semFund,
  })

  const creditos = r2(creditoIcms + creditoPis + (tomaIpi ? ipiValor : 0))
  const liquido = r2(bruto - creditos)
  // COMPLETO COMO A MEMÓRIA DO MARKUP (pedido da CEO, 27/09): a aquisição de HOJE
  // começa em Mercadorias/Frete (bloco 1) e fecha em Compras Líquidas + custo unitário.
  lines.push({
    key: 'comprasliquidas_hoje',
    label: '(=) Compras Líquidas',
    formula: `${fmt(bruto)} − ${fmt(creditos)} (créditos do adquirente)`,
    value: liquido,
    kind: 'nota',
    bloco: 2,
    subtotal: 'compras_liquidas_hoje',
    fundamento: semFund,
  })
  const unitarioHoje = r2(liquido / Math.max(1, input.quantity))
  lines.push({
    key: 'custounitario_hoje',
    label: '(÷) Custo Unitário Líquido',
    formula: `${fmt(liquido)} ÷ ${fmtQtd(input.quantity)} un.`,
    value: unitarioHoje,
    kind: 'nota',
    bloco: 2,
    subtotal: 'custo_unitario_hoje',
    fundamento: semFund,
  })
  return {
    lines,
    bruto,
    creditos,
    debitos: 0,
    baseLimpa: null,
    liquido,
    unitario: unitarioHoje,
  }
}

/** Lado EXERCÍCIO — memória Art. 12 em 2 BLOCOS (estrutura da proposta da CEO). */
export function computeExercicioArt12(
  input: CmvArt12Input,
  config: CellConfigArt,
  row: ScheduleRowArt,
): SideResultArt {
  const f = fatorRepasseArt12(config, input, row)
  const merc = r2(input.quantity * input.unitPrice * f)
  const frete = r2(input.freightValue * f)

  // Híbrido SOMENTE quando explicitamente 'hibrido'. Sem perfil explícito/undefined = 'puro'.
  const fornecedorSNHib =
    config.fornecedorRegime === 'simples_hibrido' || config.perfilFornecedorSN?.tipo === 'hibrido'
  const fornecedorSN =
    !fornecedorSNHib &&
    (config.fornecedorRegime === 'simples' || config.perfilFornecedorSN?.tipo === 'puro')
  const compradorSN = config.compradorRegime === 'simples'
  const compradorSNHib = config.compradorRegime === 'simples_hibrido'
  const pleno = !fornecedorSN && !fornecedorSNHib && !compradorSN && !compradorSNHib
  const leituraFisco = config.baseIcmsTransicao === 'fisco'

  // IPI: fora da base em todos (§2º, II); zerado 2027+ (CF 153 §3º + art. 454); ZFM mantém (ADCT 92-B)
  const ipiEfetivo =
    config.fornecedorPerfil === 'industria'
      ? row.ipiZero
        ? config.zfm
          ? input.ipiRate
          : 0
        : input.ipiRate
      : 0
  const temIpi = ipiEfetivo > 0
  const ipiValor = temIpi ? r2(merc * (ipiEfetivo / 100)) : 0
  const bruto = r2(merc + frete + ipiValor)

  const lines: MemoryLineArt[] = []

  // ==================== BLOCO 1 — FORMAÇÃO DO PREÇO DO FORNECEDOR ====================
  // 1) Mercadorias — ELEMENTO REAL (qtd × preço unitário), sem fator na exibição
  const mercReal = r2(input.quantity * input.unitPrice)
  const freteReal = r2(input.freightValue)
  lines.push({
    key: 'mercadoria',
    label: '(+) Mercadorias',
    formula: `${fmtQtd(input.quantity)} un. × ${fmt(input.unitPrice)}`,
    value: mercReal,
    kind: 'bruto',
    bloco: 1,
    passos: [
      {
        ordem: 1,
        descricao: 'Quantidade × preço unitário (elemento da operação — sem fator)',
        expressao: `${fmtQtd(input.quantity)} un. × ${fmt(input.unitPrice)}`,
        resultado: fmt(mercReal),
        fundamento: 'LC 214/2025, art. 12, caput: valor da operação.',
      },
    ],
    fundamento: {
      dispositivo: 'LC 214/2025, art. 12, caput',
      efeito: 'valor da operação compõe a base',
      validade: 'integral',
      nota:
        f === 1
          ? 'Bruto congelado neste exercício (sem reprecificação).'
          : 'Elemento da operação de hoje — a reprecificação do exercício entra no desembute do ICMS e no repasse (linhas seguintes).',
    },
  })

  // 2) Frete — INTEGRA a base (§1º, IV) — ELEMENTO REAL
  lines.push({
    key: 'frete',
    label: '(+) Frete sobre compras',
    formula: 'valor da nota',
    value: freteReal,
    kind: 'bruto',
    bloco: 1,
    passos: [
      {
        ordem: 1,
        descricao: 'Frete da aquisição (integra a base do IBS/CBS)',
        expressao: 'valor da nota',
        resultado: fmt(freteReal),
        fundamento:
          'LC 214/2025, art. 12, §1º, IV: transporte cobrado pelo fornecedor INTEGRA a base.',
      },
    ],
    fundamento: {
      dispositivo: 'LC 214/2025, art. 12, §1º, IV',
      efeito: 'transporte cobrado pelo fornecedor INTEGRA a base',
      validade: 'integral',
    },
  })

  // 3) IPI destacado (indústria) / zerado / ZFM
  if (config.fornecedorPerfil === 'industria') {
    if (temIpi && !row.ipiZero) {
      lines.push({
        key: 'ipi',
        label: 'IPI destacado',
        formula: `${fmt(merc)} × ${fmt(ipiEfetivo)}%`,
        value: ipiValor,
        kind: 'bruto',
        bloco: 1,
        fundamento: {
          dispositivo: 'CF, art. 153, §3º (EC 132/2023)',
          efeito: 'IPI vigente em 2026 — fora da base do IBS/CBS',
          validade: 'integral',
          nota: 'Exclusão expressa: LC 214/2025, art. 12, §2º, II (vale em todos os exercícios).',
        },
      })
    } else if (temIpi && config.zfm) {
      lines.push({
        key: 'ipi',
        label: 'IPI destacado (ZFM mantém)',
        formula: `${fmt(merc)} × ${fmt(ipiEfetivo)}%`,
        value: ipiValor,
        kind: 'bruto',
        bloco: 1,
        fundamento: {
          dispositivo: 'ADCT, art. 92-B (EC 132/2023)',
          efeito: 'diferencial competitivo da ZFM preservado — IPI mantido',
          validade: 'condicionada',
          nota: 'Ressalva à zerada geral de 2027 (CF, art. 153, §3º; LC 214/2025, art. 454).',
        },
      })
    } else {
      lines.push({
        key: 'ipi',
        label: 'IPI — zerado neste exercício',
        formula: 'sem destaque na nota',
        value: 0,
        kind: 'nota',
        bloco: 1,
        fundamento: {
          dispositivo: 'CF, art. 153, §3º + LC 214/2025, art. 454',
          efeito: 'alíquotas do IPI reduzidas a zero a partir de 2027',
          validade: 'integral',
          nota: 'Fora da base em qualquer hipótese: art. 12, §2º, II. Crédito só ao industrial.',
        },
      })
    }
  }

  // 4) ICMS sobre mercadorias / fretes — ALÍQUOTA CHEIA sobre o elemento real
  //    (estrutura de hoje — a fração do exercício entra no desembute e no crédito do bloco 2)
  //    CRITÉRIO IT v2 (chancela CEO, 01/10): fornecedor SN (puro OU híbrido) NÃO exibe
  //    ICMS à alíquota cheia — o ICMS incidente na operação dele é a FRAÇÃO DO DAS
  //    (art. 12, §2º, V + art. 23, §2º), emitida dentro do ramo SN abaixo.
  const icmsMercRef = r2(mercReal * (input.icmsRate / 100))
  const icmsFreteRef = r2(freteReal * (input.icmsFreightRate / 100))
  // ICMS à fração do exercício (caminho EXATO do motor v2 chancelado — base reprecificada)
  const icmsDest = r2((merc + frete) * (input.icmsRate / 100) * (row.icmsPct / 100))
  if (!fornecedorSN && !fornecedorSNHib) {
    lines.push({
      key: 'icms_merc',
      label: '(−) ICMS sobre mercadorias',
      formula: `${fmt(input.icmsRate)}% × ${fmt(mercReal)} = ${fmt(icmsMercRef)}`,
      value: -icmsMercRef,
      kind: 'nota',
      bloco: 1,
      fundamento: {
        dispositivo: 'LC 214/2025, art. 12, §2º, V + ADCT, art. 128, I–IV',
        efeito: 'ICMS fora da base do IBS/CBS — alíquota cheia da estrutura de hoje',
        validade: 'integral',
        nota:
          row.icmsPct === 100
            ? 'ICMS integral até 2028 — frações começam em 2029 (9/10): ver desembute e crédito.'
            : `ICMS cede ${fmt(100 - row.icmsPct)}% da alíquota ao IBS neste exercício — fração no desembute (÷) e no crédito do bloco 2.`,
      },
    })
    lines.push({
      key: 'icms_frete',
      label: '(−) ICMS sobre fretes',
      formula: `${fmt(input.icmsFreightRate)}% × ${fmt(freteReal)} = ${fmt(icmsFreteRef)}`,
      value: -icmsFreteRef,
      kind: 'nota',
      bloco: 1,
      fundamento: {
        dispositivo: 'LC 214/2025, art. 12, §2º, V + §1º, IV',
        efeito: 'ICMS sobre o frete (que integra a base) — fora da base do IBS/CBS',
        validade: 'integral',
      },
    })
  }

  // 5) PIS e COFINS embutidos no preço de hoje — separados, sobre BASE SEM ICMS (tese do século)
  const PIS_RATE: Record<RegimeId, number> = {
    presumido: 0.0065,
    real: 0.0165,
    simples: 0,
    simples_hibrido: 0,
  }
  const COFINS_RATE: Record<RegimeId, number> = {
    presumido: 0.03,
    real: 0.076,
    simples: 0,
    simples_hibrido: 0,
  }
  const baseSemIcmsRef = r2(mercReal + freteReal - icmsMercRef - icmsFreteRef)
  const pisRef = r2(baseSemIcmsRef * PIS_RATE[config.fornecedorRegime])
  const cofinsRef = r2(baseSemIcmsRef * COFINS_RATE[config.fornecedorRegime])
  const mostraPisCofins = !fornecedorSN && !fornecedorSNHib
  if (mostraPisCofins) {
    const rotuloExercicio =
      row.exercicio === 2026
        ? 'embutido no preço'
        : 'embutido no preço de hoje — extinto no exercício (referência da base)'
    lines.push({
      key: 'pis',
      label: `(−) PIS ${rotuloExercicio}`,
      formula: `${fmt(PIS_RATE[config.fornecedorRegime] * 100)}% × ${fmt(baseSemIcmsRef)} = ${fmt(pisRef)}`,
      value: -pisRef,
      kind: 'nota',
      bloco: 1,
      fundamento: {
        dispositivo: 'LC 214/2025, art. 12, §2º, V + STJ RE 1.188.403 (Tema 1098 STF)',
        efeito: 'PIS embutido no preço NÃO integra a base do IBS/CBS',
        validade: 'integral',
        nota:
          row.exercicio === 2026
            ? 'Base sem ICMS: tese do século, sedimentada no sistema.'
            : 'Extinto a partir de 2027 (EC 132/2023, art. 22, I) — a reprecificação preserva a base líquida de referência.',
      },
    })
    lines.push({
      key: 'cofins',
      label: `(−) COFINS ${rotuloExercicio}`,
      formula: `${fmt(COFINS_RATE[config.fornecedorRegime] * 100)}% × ${fmt(baseSemIcmsRef)} = ${fmt(cofinsRef)}`,
      value: -cofinsRef,
      kind: 'nota',
      bloco: 1,
      fundamento: {
        dispositivo: 'LC 214/2025, art. 12, §2º, V + STJ RE 1.188.403 (Tema 1098 STF)',
        efeito: 'COFINS embutida no preço NÃO integra a base do IBS/CBS',
        validade: 'integral',
        nota:
          row.exercicio === 2026
            ? 'Base sem ICMS: tese do século, sedimentada no sistema.'
            : 'Extinta a partir de 2027 (EC 132/2023, art. 22, I) — a reprecificação preserva a base líquida de referência.',
      },
    })
  }

  // 5c) Base limpa do fornecedor (alvo do IBS/CBS) — caminho EXATO do motor v2 chancelado:
  //     bruto reprecificado − ICMS à fração − IPI − PIS/COFINS (invariante da cadeia plena).
  //     A exibição é por ELEMENTOS (linhas acima); o fator f permanece internamente no cálculo.
  const exclusoesPisCofins = r2(
    lines
      .filter(
        (l) => (l.key === 'pis' || l.key === 'cofins') && l.value < 0 && row.exercicio === 2026,
      )
      .reduce((acc, l) => acc + -l.value, 0),
  )
  const baseLimpa = r2(bruto - icmsDest - ipiValor - exclusoesPisCofins)

  // 5b) Repasse — a diferença entre a referência de hoje e a base do exercício, explicada como ELEMENTO
  //     (f continua no motor para o cálculo; aqui só a leitura por elementos)
  const baseReferencia = r2(baseSemIcmsRef - pisRef - cofinsRef)
  const ganhoNaoRepassado = row.exercicio >= 2027 ? r2(baseLimpa - baseReferencia) : 0
  if (ganhoNaoRepassado > 0) {
    lines.push({
      key: 'ganho',
      label:
        config.repasse === 'nenhum'
          ? '(+) Sem repasse: ganho do fornecedor fica no preço (ICMS à fração + PIS/COFINS extintos)'
          : `(+) Repasse parcial (${fmt(config.repassePct)}%): parte do ganho fica no preço`,
      formula: `${fmt(baseLimpa)} (base do exercício) − ${fmt(baseReferencia)} (referência de hoje)`,
      value: ganhoNaoRepassado,
      kind: 'debito',
      bloco: 1,
      fundamento: {
        dispositivo: 'Repasse: prática de mercado (sem obrigação na LC 214/2025)',
        efeito:
          config.repasse === 'nenhum'
            ? 'fornecedor não reprecifica: a extinção de PIS/COFINS e a fração do ICMS elevam a base dele — quem absorve é o COMPRADOR'
            : 'reprecificação parcial: o ganho se divide entre margem do fornecedor e custo do comprador',
        validade: 'condicionada',
        nota: 'Depende da negociação — validade condicionada à prática de mercado.',
      },
    })
  }

  // Base limpa do fornecedor (alvo do IBS/CBS) — soma dos elementos exibidos
  // CRITÉRIO IT v2: no ramo SN (puro/híbrido) esta linha NÃO é emitida — a base do
  // IBS/CBS do optante é a baseIbsCbsRef (sem o ICMS do DAS), emitida no ramo SN.
  if (!fornecedorSN && !fornecedorSNHib) {
    lines.push({
      key: 'baselimpa',
      label:
        ganhoNaoRepassado > 0
          ? '(=) Base limpa do fornecedor no exercício'
          : '(=) Base limpa de referência',
      formula: `${fmt(mercReal)} + ${fmt(freteReal)} − ICMS ${fmt(r2(icmsMercRef + icmsFreteRef))}${mostraPisCofins ? ` − PIS/COFINS ${fmt(r2(pisRef + cofinsRef))}` : ''}${ganhoNaoRepassado > 0 ? ` + ganho ${fmt(ganhoNaoRepassado)}` : ''}`,
      value: baseLimpa,
      kind: 'nota',
      bloco: 1,
      passos: [
        {
          ordem: 1,
          descricao: 'Elementos da operação (reais)',
          expressao: `${fmt(mercReal)} + ${fmt(freteReal)}`,
          resultado: fmt(r2(mercReal + freteReal)),
          fundamento: 'LC 214/2025, art. 12, caput + §1º, IV.',
        },
        {
          ordem: 2,
          descricao: 'Exclusão: ICMS (alíquota cheia — estrutura de hoje)',
          expressao: `${fmt(icmsMercRef)} + ${fmt(icmsFreteRef)}`,
          resultado: fmtMoney6(r2(icmsMercRef + icmsFreteRef)),
          fundamento:
            'Art. 12, §2º, V. Fração do exercício: ADCT, art. 128 — entra no desembute (÷) e no crédito (bloco 2).',
        },
        ...(mostraPisCofins
          ? [
              {
                ordem: 3,
                descricao: 'Exclusão: PIS/COFINS embutidos — sobre base sem ICMS (tese do século)',
                expressao: `${fmt(baseSemIcmsRef)} × ${fmt(EMBUTIDO[config.fornecedorRegime] * 100)}%`,
                resultado: fmtMoney6(r2(pisRef + cofinsRef)),
                fundamento: 'Art. 12, §2º, V + STJ RE 1.188.403. Vigência 2026–2032.',
              },
            ]
          : []),
        ...(ganhoNaoRepassado > 0
          ? [
              {
                ordem: 4,
                descricao:
                  config.repasse === 'nenhum'
                    ? 'Sem repasse: ganho do fornecedor (ICMS à fração + PIS/COFINS extintos) permanece no preço'
                    : `Repasse parcial (${fmt(config.repassePct)}%): parte do ganho permanece no preço`,
                expressao: `${fmt(baseLimpa)} − ${fmt(baseReferencia)}`,
                resultado: fmtMoney6(ganhoNaoRepassado),
                fundamento: 'Repasse é prática de mercado — sem obrigação na lei.',
              },
            ]
          : []),
        {
          ordem: 9,
          descricao: 'Base limpa (resultado final — arredondado a 2 casas, half-up)',
          expressao: 'elementos − ICMS − PIS/COFINS + ganho (se houver)',
          resultado: fmt(baseLimpa),
          fundamento: 'Base do IBS/CBS: caput + §2º, I, II e V.',
        },
      ],
      fundamento: {
        dispositivo: 'LC 214/2025, art. 12, caput + §2º, I, II e V',
        efeito: 'base = valor da operação SEM IBS/CBS, IPI, ICMS/ISS e PIS/COFINS',
        validade: row.exercicio <= 2032 ? 'integral' : 'pendente',
        nota:
          row.exercicio <= 2032
            ? '§2º, V com vigência expressa: 01/01/2026 a 31/12/2032.'
            : '§2º, V expira em 31/12/2032 — base de 2033 sem definição.',
      },
    })
  }

  // Botão único "Memória + base legal" — renderizado APÓS a base limpa (marcador de posição).
  // CRITÉRIO IT v2: só no fluxo PLENO — o ramo SN tem memória própria (sem marcador).
  if (!fornecedorSN && !fornecedorSNHib) {
    lines.push({
      key: 'memoria_bloco1',
      label: 'MEMORIA_BLOCO1',
      formula: '',
      value: 0,
      kind: 'nota',
      bloco: 1,
      fundamento: {
        dispositivo: '—',
        efeito: 'marcador de posição para botão de memória do bloco',
        validade: 'nao_aplicavel',
      },
    })
  }

  // 6) CBS e IBS — por fora (destacadas); sobre a base limpa
  // CLASSIFICAÇÃO FISCAL NCM/SH (LC 214/2025 - Fase 3 - Adriana):
  // Redução da alíquota devida conforme enquadramento do item (Anexos I a IX).
  // Arredondamento chancelado: CBS/IBS sempre meio a meio para cima (r2).
  const reducaoItemPct = Math.max(0, Math.min(100, input.ncmPercentualReducao ?? 0))
  const fatorAliquotaDevida = (100 - reducaoItemPct) / 100
  const aliquotaCbsEfetiva = r2(row.cbsRate * fatorAliquotaDevida)
  const aliquotaIbsEfetiva = r2(row.ibsRate * fatorAliquotaDevida)

  const cbsV = r2(baseLimpa * (aliquotaCbsEfetiva / 100))
  const ibsV = r2(baseLimpa * (aliquotaIbsEfetiva / 100))
  if (fornecedorSN || fornecedorSNHib) {
    // ---- FORNECEDOR SN (padrão OU híbrido) — CRITÉRIO IT v2 (chancela CEO, 01/10) ----
    // Base do IBS/CBS (LC 214/2025, art. 12, §2º, V): exclui o montante do ICMS
    // INCIDENTE NA OPERAÇÃO — para o optante, a fração do DAS (alíquota efetiva ×
    // fração do anexo; art. 23, §2º: percentual informado no documento fiscal), NÃO a
    // alíquota cheia do regime regular. O ICMS do optante não deixa de existir no
    // híbrido — só IBS/CBS saem do DAS (art. 41, §3º). Crédito do adquirente pleno
    // (art. 23, §1º, redação LC 214/25 art. 517): montante equivalente ao cobrado no
    // regime único = ICMS do DAS + destaque integral de CBS/IBS (art. 47, §2º).
    const pSN = config.perfilFornecedorSN ?? PERFIL_SN_PADRAO
    const icmsDasRef = r2(bruto * (pSN.efetivaPct / 100) * (pSN.icmsFracPct / 100))
    const baseIbsCbsRef = r2(bruto - icmsDasRef)
    const cbsSNHib = fornecedorSNHib ? r2(baseIbsCbsRef * (aliquotaCbsEfetiva / 100)) : 0
    const ibsSNHib = fornecedorSNHib ? r2(baseIbsCbsRef * (aliquotaIbsEfetiva / 100)) : 0
    if (fornecedorSN) {
      // ---- LÓGICA DO SN PURO (apresentação da memória — NÃO altera custos) ----
      // A nota do optante é preço de tabela com tributos POR DENTRO (DAS sobre a receita
      // bruta — LC 123/2006, art. 3º, §12º + Anexo XX na redação da LC 214/2025).
      const cbsFracPct = r2(100 - pSN.icmsFracPct)
      const dasEfetivo = r2(bruto * (pSN.efetivaPct / 100))
      const dasIcms = r2(dasEfetivo * (pSN.icmsFracPct / 100))
      const dasCbs = r2(dasEfetivo * (cbsFracPct / 100))
      lines.push({
        key: 'sn_receitabruta',
        label: '(=) Receita bruta da operação',
        formula: `${fmt(mercReal)} + ${fmt(freteReal)} — base do DAS (LC 123/2006, art. 3º, §12º)`,
        value: bruto,
        kind: 'nota',
        bloco: 1,
        fundamento: {
          dispositivo: 'LC 123/2006, art. 3º, §12º',
          efeito: 'alíquota efetiva incide sobre a receita bruta (tributos por dentro)',
          validade: 'integral',
        },
      })
      lines.push({
        key: 'sn_efetiva',
        label: `(i) Alíquota efetiva do RBT12 — ${pSN.anexo}, ${pSN.faixa}`,
        formula: `nominal − dedução = ${fmt(pSN.efetivaPct)}% (parâmetro do perfil do fornecedor)`,
        value: pSN.efetivaPct,
        kind: 'nota',
        bloco: 1,
        fundamento: {
          dispositivo: 'LC 123/2006, art. 3º, §12º',
          efeito: 'RBT12 × percentual da faixa — informada no documento fiscal (art. 23, §2º)',
          validade: 'integral',
        },
      })
      lines.push({
        key: 'sn_partilha',
        label: `(i) Partilha interna do DAS 2027–2028 — ICMS ${fmt(pSN.icmsFracPct)}% · CBS ${fmt(cbsFracPct)}%`,
        formula: `Anexo XX da LC 123 (redação LC 214/2025, art. 139): PIS/COFINS extintos em 2027, CBS entra no lugar — carga inalterada`,
        value: 0,
        kind: 'nota',
        bloco: 1,
        fundamento: {
          dispositivo: 'LC 123/2006, Anexo XX + LC 214/2025, art. 139',
          efeito: 'fração da alíquota efetiva destinada a cada tributo (destino do dinheiro)',
          validade: 'condicionada',
          nota: 'Percentuais de PARTILHA da faixa — a alíquota efetiva do contribuinte não muda.',
        },
      })
      lines.push({
        key: 'sn_das',
        label: '(−) DAS efetivo — por dentro, NÃO destacado na nota',
        formula: `${fmt(pSN.efetivaPct)}% × ${fmt(bruto)} = ${fmt(dasEfetivo)} → ICMS ${fmt(dasIcms)} + CBS ${fmt(dasCbs)}`,
        value: -dasEfetivo,
        kind: 'debito',
        bloco: 1,
        fundamento: {
          dispositivo: 'LC 123/2006, art. 3º, §12º + Anexo XX',
          efeito: 'recolhimento unificado sobre a receita bruta — sem destaque na nota',
          validade: 'integral',
        },
      })
      lines.push({
        key: 'sn_preconota',
        label: '(=) PREÇO DA NOTA DO FORNECEDOR SN',
        formula: `sem destaque de ICMS/CBS/IBS — tributos por dentro do preço`,
        value: bruto,
        kind: 'nota',
        bloco: 1,
        subtotal: 'preco_nota_sn',
        fundamento: {
          dispositivo: 'LC 123/2006 (regime próprio do SN)',
          efeito:
            'nota congelada na transição — repasse não se aplica (fornecedor não reprecifica por destaque)',
          validade: 'condicionada',
          nota: 'Hipótese da cadeia SN — validar na prática de mercado.',
        },
      })
    }
    if (fornecedorSNHib) {
      // ORDEM DA APURAÇÃO (CEO, 01/10): 1º retira o ICMS da base → 2º apresenta a base
      // limpa → 3º calcula CBS → 4º calcula IBS → 5º preço da nota. CBS/IBS em linhas
      // separadas (nunca unificadas) e DEPOIS da base.
      lines.push({
        key: 'snhib_icms_das',
        label: '(−) ICMS incidente na operação (fração do DAS — segue no regime único)',
        formula: `${fmt(bruto)} × ${fmt(pSN.efetivaPct)}% × ${fmt(pSN.icmsFracPct)}% = ${fmt(icmsDasRef)} — alíquota efetiva × fração do anexo (art. 23, §2º: informada no documento fiscal)`,
        value: -icmsDasRef,
        kind: 'debito',
        bloco: 1,
        fundamento: {
          dispositivo: 'LC 214/2025, art. 12, §2º, V + LC 123/2006, art. 23, §2º',
          efeito:
            'o ICMS incidente na operação do optante é a fração do DAS — o híbrido não usa a alíquota cheia do regime regular para o ICMS (art. 41, §3º: a opção alcança só IBS/CBS)',
          validade: 'condicionada',
          nota: 'O ICMS do optante não deixa de existir no híbrido — segue no DAS, por dentro.',
        },
      })
      lines.push({
        key: 'snhib_base_it',
        label: '(=) Base do IBS/CBS — sem o ICMS incidente',
        formula: `${fmt(bruto)} − ICMS do DAS ${fmt(icmsDasRef)} = ${fmt(baseIbsCbsRef)} — CRITÉRIO IT v2 (chancelado pela CEO, 01/10)`,
        value: baseIbsCbsRef,
        kind: 'nota',
        bloco: 1,
        fundamento: {
          dispositivo: 'LC 214/2025, art. 12, §2º, V (montante INCIDENTE na operação fora da base)',
          efeito: 'base do destaque por fora do fornecedor SN híbrido',
          validade: 'condicionada',
        },
      })
      lines.push({
        key: 'cbs_snhib',
        label:
          reducaoItemPct > 0
            ? `(+) CBS ${fmt(aliquotaCbsEfetiva)}% destacada (redução ${reducaoItemPct}% ${input.ncmAnexo || 'LC 214/25'})`
            : '(+) CBS destacada por fora (fornecedor SN híbrido)',
        formula:
          reducaoItemPct > 0
            ? `${fmt(row.cbsRate)}% × (1 − ${reducaoItemPct}%) = ${fmt(aliquotaCbsEfetiva)}% × ${fmt(baseIbsCbsRef)} = ${fmt(cbsSNHib)} (${input.ncmAnexo || 'LC 214/2025'} · ${input.ncmArtigoOrigem || 'art. 125+'})`
            : `${fmt(row.cbsRate)}% × ${fmt(baseIbsCbsRef)} = ${fmt(cbsSNHib)} — sobre a base limpa`,
        value: cbsSNHib,
        kind: 'debito',
        bloco: 1,
        fundamento: {
          dispositivo: input.ncmArtigoOrigem
            ? `${input.ncmArtigoOrigem} (redução ${reducaoItemPct}%) c/c LC 214/2025, art. 41`
            : 'LC 214/2025, art. 41, §3º + art. 12, §2º, V',
          efeito:
            reducaoItemPct > 0
              ? `alíquota reduzida em ${reducaoItemPct}% conforme ${input.ncmAnexo || 'anexo legal'} da LC 214/2025`
              : 'regime regular de IBS/CBS no Simples: CBS destacada por fora na nota (art. 41)',
          validade: 'condicionada',
        },
      })
      lines.push({
        key: 'ibs_snhib',
        label:
          reducaoItemPct > 0
            ? `(+) IBS ${fmt(aliquotaIbsEfetiva)}% destacado (redução ${reducaoItemPct}% ${input.ncmAnexo || 'LC 214/25'})`
            : '(+) IBS destacado por fora (fornecedor SN híbrido)',
        formula:
          reducaoItemPct > 0
            ? `${fmt(row.ibsRate)}% × (1 − ${reducaoItemPct}%) = ${fmt(aliquotaIbsEfetiva)}% × ${fmt(baseIbsCbsRef)} = ${fmt(ibsSNHib)} (${input.ncmAnexo || 'LC 214/2025'} · ${input.ncmArtigoOrigem || 'art. 125+'})`
            : `${fmt(row.ibsRate)}% × ${fmt(baseIbsCbsRef)} = ${fmt(ibsSNHib)} — sobre a base limpa`,
        value: ibsSNHib,
        kind: 'debito',
        bloco: 1,
        fundamento: {
          dispositivo: input.ncmArtigoOrigem
            ? `${input.ncmArtigoOrigem} (redução ${reducaoItemPct}%) c/c LC 214/2025, art. 41`
            : 'LC 214/2025, art. 41, §3º + art. 12, §2º, V',
          efeito:
            reducaoItemPct > 0
              ? `IBS com redução de ${reducaoItemPct}% conforme ${input.ncmAnexo || 'anexo legal'} da LC 214/2025`
              : 'IBS destacado por fora na nota — partilha estadual/municipal',
          validade: 'condicionada',
        },
      })
    } else {
      lines.push({
        key: 'cbsibs',
        label: 'CBS/IBS — sem destaque (fornecedor SN)',
        formula: 'nota do Simples Nacional não destaca CBS/IBS',
        value: 0,
        kind: 'nota',
        bloco: 1,
        fundamento: {
          dispositivo: 'LC 123/2006 (regime próprio do SN)',
          efeito: 'sem destaque → sem crédito e sem acréscimo ao custo',
          validade: 'condicionada',
          nota: 'Congelamento da nota: hipótese da cadeia SN — validar na prática de mercado.',
        },
      })
    }
    if (fornecedorSNHib) {
      lines.push({
        key: 'preconota_snhib',
        label: '(=) Preço da nota do fornecedor SN híbrido',
        formula: `${fmt(bruto)} + CBS/IBS ${fmt(r2(cbsSNHib + ibsSNHib))}`,
        value: r2(bruto + cbsSNHib + ibsSNHib),
        kind: 'nota',
        bloco: 1,
        subtotal: 'preco_nota',
        fundamento: {
          dispositivo: 'LC 214/2025, art. 41 + LC 123/2006',
          efeito: 'nota congelada + IBS/CBS por fora (regime regular no Simples)',
          validade: 'condicionada',
          nota: 'CRITÉRIO IT: base do IBS/CBS sem ICMS embutido.',
        },
      })
    }
    // ==================== BLOCO 2 — CUSTO DA AQUISIÇÃO (CRITÉRIO IT v2) ====================
    // Fornecedor SN: nota congelada (+ CBS/IBS por fora no híbrido). Créditos do
    // adquirente: destaque integral de CBS/IBS (art. 47, §2º) para quem apura no regime
    // regular (pleno ou SN híbrido) + ICMS PROPORCIONAL do art. 23, §1º (montante
    // equivalente ao cobrado no regime único) para adquirente NÃO optante. SN puro não
    // credita nada (art. 47, §9º, I + art. 23: benefício do não optante).
    const notaSN = r2(bruto + cbsSNHib + ibsSNHib)
    lines.push({
      key: 'bruto_nota',
      label: 'Valor bruto da nota',
      formula: fornecedorSNHib
        ? `${fmt(bruto)} (congelada) + CBS/IBS ${fmt(r2(cbsSNHib + ibsSNHib))} (por fora)`
        : `${fmt(bruto)} — nota congelada, sem destaque`,
      value: notaSN,
      kind: 'bruto',
      bloco: 2,
      fundamento: {
        dispositivo: 'LC 214/2025, art. 12, caput + art. 41',
        efeito: 'valor da operação pago pelo comprador',
        validade: 'integral',
      },
    })
    let creditosSN = 0
    if (fornecedorSNHib && !compradorSN) {
      lines.push({
        key: 'creditocbs',
        label: '(−) Crédito CBS do adquirente',
        formula: `${fmt(cbsSNHib)} (débito destacado na nota do fornecedor)`,
        value: -cbsSNHib,
        kind: 'credito',
        bloco: 2,
        fundamento: {
          dispositivo: 'LC 214/2025, art. 47, §2º',
          efeito: 'crédito do adquirente = débito destacado no documento fiscal',
          validade: 'integral',
        },
      })
      lines.push({
        key: 'creditoibs',
        label: '(−) Crédito IBS do adquirente',
        formula: `${fmt(ibsSNHib)} (débito destacado na nota do fornecedor)`,
        value: -ibsSNHib,
        kind: 'credito',
        bloco: 2,
        fundamento: {
          dispositivo: 'LC 214/2025, art. 47, §2º',
          efeito: 'crédito do adquirente = débito destacado no documento fiscal',
          validade: 'integral',
        },
      })
      creditosSN = r2(cbsSNHib + ibsSNHib)
    }
    if (fornecedorSNHib && !compradorSN && !compradorSNHib) {
      // Adquirente PLENO comprando do híbrido: art. 23, §1º — crédito proporcional do ICMS
      lines.push({
        key: 'creditoicms_snhib',
        label: '(−) Crédito ICMS proporcional (art. 23 — montante cobrado no regime único)',
        formula: `${fmt(bruto)} × ${fmt(pSN.efetivaPct)}% × ${fmt(pSN.icmsFracPct)}% = ${fmt(icmsDasRef)}`,
        value: -icmsDasRef,
        kind: 'credito',
        bloco: 2,
        fundamento: {
          dispositivo: 'LC 123/2006, art. 23, §1º (redação LC 214/2025, art. 517)',
          efeito: 'crédito em montante equivalente ao cobrado por meio do regime único',
          validade: 'integral',
        },
      })
      creditosSN = r2(creditosSN + icmsDasRef)
    }
    if (compradorSN) {
      lines.push({
        key: 'semcredito_sn',
        label: 'Créditos — sem direito (comprador SN)',
        formula:
          'optante não apropria crédito (art. 47, §9º, I + art. 23: benefício do não optante)',
        value: 0,
        kind: 'nota',
        bloco: 2,
        fundamento: {
          dispositivo: 'LC 214/2025, art. 47, §9º, I + LC 123/2006, art. 23',
          efeito: 'absorve integralmente o valor da nota',
          validade: 'integral',
        },
      })
    }
    const liquidoSN = r2(notaSN - creditosSN)
    lines.push({
      key: 'comprasliquidas',
      label: '(=) Compras líquidas',
      formula: `${fmt(notaSN)} − créditos ${fmt(creditosSN)}`,
      value: liquidoSN,
      kind: 'nota',
      bloco: 2,
      subtotal: 'custo_unitario',
      fundamento: {
        dispositivo: 'LC 214/2025, art. 47',
        efeito: 'custo da aquisição = nota − créditos do adquirente',
        validade: 'integral',
      },
    })
    lines.push({
      key: 'custounitario',
      label: '(÷) Custo unitário',
      formula: `${fmt(liquidoSN)} ÷ ${fmtQtd(input.quantity)} un.`,
      value: r2(liquidoSN / Math.max(1, input.quantity)),
      kind: 'nota',
      bloco: 2,
      subtotal: 'custo_unitario',
      fundamento: {
        dispositivo: '—',
        efeito: 'custo unitário do CMV no exercício',
        validade: 'nao_aplicavel',
      },
    })
    return {
      lines,
      bruto: notaSN,
      creditos: creditosSN,
      debitos: 0,
      baseLimpa: null,
      liquido: liquidoSN,
      unitario: r2(liquidoSN / Math.max(1, input.quantity)),
    }
  }

  const cbsLabel =
    reducaoItemPct > 0
      ? `(+) CBS ${fmt(aliquotaCbsEfetiva)}% destacada (redução ${reducaoItemPct}% ${input.ncmAnexo || 'LC 214/25'})`
      : `(+) CBS ${fmt(row.cbsRate)}% destacada (por fora)`
  const cbsFormula =
    reducaoItemPct > 0
      ? `${fmt(row.cbsRate)}% × (1 − ${reducaoItemPct}%) = ${fmt(aliquotaCbsEfetiva)}% × ${fmt(baseLimpa)} = ${fmt(cbsV)} (${input.ncmAnexo || 'LC 214/2025'} · ${input.ncmArtigoOrigem || 'art. 125+'})`
      : `${fmt(row.cbsRate)}% × ${fmt(baseLimpa)} = ${fmt(cbsV)}`

  lines.push({
    key: 'cbs',
    label: cbsLabel,
    formula: cbsFormula,
    value: cbsV,
    kind: 'debito',
    bloco: 1,
    passos: [
      {
        ordem: 1,
        descricao: 'Depende de: Base limpa do fornecedor',
        expressao: 'bruto − ICMS − IPI − PIS/COFINS',
        resultado: fmtMoney6(baseLimpa),
        fundamento: 'A CBS nasce da base limpa — ver memória da linha de origem.',
      },
      {
        ordem: 2,
        descricao:
          reducaoItemPct > 0
            ? `CBS por fora com redução de ${reducaoItemPct}% (${input.ncmAnexo || 'LC 214/2025'})`
            : 'CBS por fora (destacada na nota)',
        expressao: `${fmt6(baseLimpa)} × ${fmt6(aliquotaCbsEfetiva / 100)}`,
        resultado: fmtMoney6(cbsV),
        fundamento:
          reducaoItemPct > 0
            ? `Art. 12, §2º, I c/c ${input.ncmArtigoOrigem || 'LC 214/2025'} (redução de ${reducaoItemPct}%).`
            : 'Art. 12, §2º, I: CBS não integra a própria base.',
      },
      {
        ordem: 3,
        descricao: 'Resultado final (arredondado a 2 casas, half-up)',
        expressao: '—',
        resultado: fmt(cbsV),
        fundamento:
          row.cbsRate === 0.9
            ? 'Alíquota-teste 2026 (art. 343).'
            : 'CBS 2027–2028 = referência − 0,1 p.p. (art. 347).',
      },
    ],
    fundamento: {
      dispositivo: input.ncmArtigoOrigem
        ? `${input.ncmArtigoOrigem} c/c art. 12, §2º, I`
        : 'LC 214/2025, art. 12, §2º, I',
      efeito:
        reducaoItemPct > 0
          ? `CBS com redução de ${reducaoItemPct}% (${input.ncmAnexo || 'anexo'}) — incidência por fora`
          : 'CBS não integra a própria base — incidência por fora',
      validade: 'integral',
      nota:
        row.cbsRate === 0.9
          ? 'Alíquota-teste 2026 (LC 214/2025, art. 343).'
          : 'CBS 2027–2028 = referência − 0,1 p.p. (art. 347).',
    },
  })

  const ibsLabel =
    reducaoItemPct > 0
      ? `(+) IBS ${fmt(aliquotaIbsEfetiva)}% destacado (redução ${reducaoItemPct}% ${input.ncmAnexo || 'LC 214/25'})`
      : `(+) IBS ${fmt(row.ibsRate)}% destacado (por fora)`
  const ibsFormula =
    reducaoItemPct > 0
      ? `${fmt(row.ibsRate)}% × (1 − ${reducaoItemPct}%) = ${fmt(aliquotaIbsEfetiva)}% × ${fmt(baseLimpa)} = ${fmt(ibsV)} (${input.ncmAnexo || 'LC 214/2025'} · ${input.ncmArtigoOrigem || 'art. 125+'})`
      : `${fmt(row.ibsRate)}% × ${fmt(baseLimpa)} = ${fmt(ibsV)}`

  lines.push({
    key: 'ibs',
    label: ibsLabel,
    formula: ibsFormula,
    value: ibsV,
    kind: 'debito',
    bloco: 1,
    passos: [
      {
        ordem: 1,
        descricao: 'Depende de: Base limpa do fornecedor',
        expressao: 'bruto − ICMS − IPI − PIS/COFINS',
        resultado: fmtMoney6(baseLimpa),
        fundamento: 'O IBS nasce da base limpa — ver memória da linha de origem.',
      },
      {
        ordem: 2,
        descricao:
          reducaoItemPct > 0
            ? `IBS por fora com redução de ${reducaoItemPct}% (${input.ncmAnexo || 'LC 214/2025'})`
            : 'IBS por fora (destacado na nota)',
        expressao: `${fmt6(baseLimpa)} × ${fmt6(aliquotaIbsEfetiva / 100)}`,
        resultado: fmtMoney6(ibsV),
        fundamento:
          reducaoItemPct > 0
            ? `Art. 12, §2º, I c/c ${input.ncmArtigoOrigem || 'LC 214/2025'} (redução de ${reducaoItemPct}%).`
            : 'Art. 12, §2º, I: IBS não integra a própria base.',
      },
      {
        ordem: 3,
        descricao: 'Resultado final (arredondado a 2 casas, half-up)',
        expressao: '—',
        resultado: fmt(ibsV),
        fundamento:
          row.exercicio === 2026
            ? 'Alíquota-teste 2026 (art. 343).'
            : 'ADCT art. 128 (escalonamento gradual).',
      },
    ],
    fundamento: {
      dispositivo: input.ncmArtigoOrigem
        ? `${input.ncmArtigoOrigem} c/c art. 12, §2º, I`
        : 'LC 214/2025, art. 12, §2º, I',
      efeito:
        reducaoItemPct > 0
          ? `IBS com redução de ${reducaoItemPct}% (${input.ncmAnexo || 'anexo'}) — incidência por fora`
          : 'IBS não integra a própria base — incidência por fora',
      validade: 'integral',
      nota:
        row.exercicio === 2026
          ? 'Alíquota-teste 2026 (LC 214/2025, art. 343).'
          : 'ADCT art. 128 (escalonamento gradual).',
    },
  })
  // 7) PENDÊNCIA — base do ICMS na transição: preço da nota do fornecedor
  // Tese do Fisco: ICMS por dentro sobre operação + CBS + IBS → nota = (base+CBS+IBS)/(1−t_ex)
  // Tese do Contribuinte: ICMS sobre a operação sem CBS/IBS → nota = base/(1−t_ex) + CBS + IBS
  let precoNota: number
  let icmsNota: number
  if (row.exercicio === 2026) {
    // 2026: tributos do fornecedor inalterados — SEM reprecificação (f=1).
    // A nota é a de hoje + CBS/IBS-teste destacadas por fora (compensáveis — art. 343/344).
    precoNota = r2(merc + frete + cbsV + ibsV)
    icmsNota = r2((merc + frete) * (input.icmsRate / 100) * (row.icmsPct / 100))
  } else if (leituraFisco) {
    const baseRecomposta = r2(baseLimpa + cbsV + ibsV)
    precoNota = r2(baseRecomposta / (1 - (input.icmsRate / 100) * (row.icmsPct / 100)))
    icmsNota = r2(precoNota * (input.icmsRate / 100) * (row.icmsPct / 100))
  } else {
    const valorOperacao = r2(baseLimpa / (1 - (input.icmsRate / 100) * (row.icmsPct / 100)))
    precoNota = r2(valorOperacao + cbsV + ibsV)
    icmsNota = r2(valorOperacao * (input.icmsRate / 100) * (row.icmsPct / 100))
  }
  lines.push({
    key: 'preconota',
    label:
      row.exercicio === 2026
        ? '(=) Preço da nota do fornecedor (2026: sem reprecificação)'
        : `(=) Preço da nota do fornecedor — tese do ${leituraFisco ? 'FISCO' : 'CONTRIBUINTE'}`,
    formula:
      row.exercicio === 2026
        ? `${fmt(r2(merc + frete))} + CBS ${fmt(cbsV)} + IBS ${fmt(ibsV)} — tributos do fornecedor inalterados, CBS/IBS-teste por fora`
        : leituraFisco
          ? `(${fmt(baseLimpa)} + ${fmt(cbsV)} + ${fmt(ibsV)}) ÷ (1 − ${fmt(input.icmsRate)}% × ${fmt(row.icmsPct)}%) — ICMS por dentro sobre operação + CBS + IBS`
          : `${fmt(baseLimpa)} ÷ (1 − ${fmt(input.icmsRate)}% × ${fmt(row.icmsPct)}%) + ${fmt(cbsV)} + ${fmt(ibsV)} — ICMS sobre a operação sem CBS/IBS`,
    value: precoNota,
    kind: 'nota',
    bloco: 1,
    subtotal: 'preco_nota',
    passos:
      row.exercicio === 2026
        ? [
            {
              ordem: 1,
              descricao: 'Nota de hoje (sem reprecificação — f = 1)',
              expressao: `${fmt(r2(merc + frete))}`,
              resultado: fmtMoney6(r2(merc + frete)),
              fundamento: '2026: tributos do fornecedor inalterados.',
            },
            {
              ordem: 2,
              descricao: 'CBS/IBS-teste destacadas por fora (compensáveis)',
              expressao: `${fmt(cbsV)} + ${fmt(ibsV)}`,
              resultado: fmtMoney6(r2(cbsV + ibsV)),
              fundamento: 'LC 214/2025, arts. 343 e 344: alíquotas-teste de 2026.',
            },
            {
              ordem: 3,
              descricao: 'Preço da nota do fornecedor (subtotal do bloco 1)',
              expressao: '—',
              resultado: fmt(precoNota),
              fundamento: 'Valor que chega ao comprador na nota fiscal.',
            },
          ]
        : [
            {
              ordem: 1,
              descricao: 'Depende de: Base limpa + CBS + IBS',
              expressao: `${fmt(baseLimpa)} + ${fmt(cbsV)} + ${fmt(ibsV)}`,
              resultado: fmtMoney6(r2(baseLimpa + cbsV + ibsV)),
              fundamento: 'Base recomposta do fornecedor.',
            },
            {
              ordem: 2,
              descricao: leituraFisco
                ? 'Desembute do ICMS por dentro (tese do Fisco: base inclui CBS+IBS)'
                : 'Desembute do ICMS (tese do Contribuinte: base sem CBS/IBS)',
              expressao: `÷ (1 − ${fmt6((input.icmsRate / 100) * (row.icmsPct / 100))})`,
              resultado: fmtMoney6(
                leituraFisco
                  ? precoNota
                  : r2(baseLimpa / (1 - (input.icmsRate / 100) * (row.icmsPct / 100))),
              ),
              fundamento: leituraFisco
                ? 'Tese do Fisco: CBS/IBS integram a base do ICMS na transição (lacuna normativa — pendência).'
                : 'Tese do Contribuinte: CBS/IBS fora da base do ICMS (PLP 16/25 — pendência).',
            },
            ...(leituraFisco
              ? []
              : [
                  {
                    ordem: 3,
                    descricao: 'Soma das parcelas por fora (CBS + IBS)',
                    expressao: `${fmt(r2(baseLimpa / (1 - (input.icmsRate / 100) * (row.icmsPct / 100))))} + ${fmt(cbsV)} + ${fmt(ibsV)}`,
                    resultado: fmtMoney6(precoNota),
                    fundamento: 'CBS/IBS destacadas por fora da operação.',
                  },
                ]),
            {
              ordem: leituraFisco ? 3 : 4,
              descricao: 'Preço da nota do fornecedor (subtotal do bloco 1)',
              expressao: '—',
              resultado: fmt(precoNota),
              fundamento: 'Valor que chega ao comprador na nota fiscal.',
            },
          ],
    fundamento: {
      dispositivo:
        row.exercicio === 2026
          ? 'LC 214/2025, arts. 343 e 344 (alíquotas-teste 2026)'
          : 'LC 214/2025, art. 12, caput + §2º, I (pendência: base do ICMS na transição)',
      efeito:
        row.exercicio === 2026
          ? 'CBS/IBS-teste destacadas por fora — compensáveis, sem reprecificação'
          : leituraFisco
            ? 'Tese do Fisco: CBS/IBS integram a base do ICMS — ICMS por dentro sobre operação + CBS + IBS'
            : 'Tese do Contribuinte: CBS/IBS por fora da base do ICMS (PLP 16/25)',
      validade: row.exercicio === 2026 ? 'integral' : 'pendente',
      nota:
        row.exercicio === 2026
          ? 'Alíquotas-teste: CBS 0,9% (art. 343) e IBS 0,1% (art. 344).'
          : 'A lei não define expressamente. Cadeia plena fecha igual nas duas teses; muda a nota e o custo do comprador SN.',
    },
  })
  if (ipiValor > 0) {
    lines.push({
      key: 'ipi_nota',
      label: '(+) IPI destacado na nota',
      formula: `${fmt(ipiValor)} (fora da base — art. 12, §2º, II)`,
      value: ipiValor,
      kind: 'debito',
      bloco: 1,
      fundamento: {
        dispositivo: 'LC 214/2025, art. 12, §2º, II',
        efeito: 'IPI fora da base do IBS/CBS — destacado na nota',
        validade: 'integral',
      },
    })
  }

  // ==================== BLOCO 2 — CUSTO DA AQUISIÇÃO PARA O COMPRADOR ====================
  const notaTotal = r2(precoNota + ipiValor)
  lines.push({
    key: 'bruto_nota',
    label: 'Valor bruto da nota',
    formula: ipiValor > 0 ? `${fmt(precoNota)} + IPI ${fmt(ipiValor)}` : `${fmt(precoNota)}`,
    value: notaTotal,
    kind: 'bruto',
    bloco: 2,
    fundamento: {
      dispositivo: 'LC 214/2025, art. 12, caput',
      efeito: 'valor da operação pago pelo comprador',
      validade: 'integral',
    },
  })

  // Crédito ICMS do comprador — destaque na nota (tese define o tamanho do destaque)
  // Comprador SN HÍBRIDO: IBS/CBS no regime regular, MAS ICMS/ISS/PIS/COFINS seguem
  // no DAS (LC 214 art. 41) → NÃO credita ICMS nem PIS/COFINS da nota.
  const creditoIcms = pleno ? icmsNota : 0
  lines.push({
    key: 'creditoicms',
    label: pleno
      ? '(−) Crédito ICMS destacado'
      : compradorSN
        ? '(−) ICMS destacado — sem crédito (comprador SN)'
        : compradorSNHib
          ? '(−) ICMS destacado — sem crédito (SN híbrido: ICMS segue no DAS)'
          : '(−) ICMS destacado — NF de fornecedor SN não destaca',
    formula: pleno
      ? `${fmt(precoNota)} × ${fmt(input.icmsRate)}% × ${fmt(row.icmsPct)}% (${leituraFisco ? 'tese do Fisco: base inclui CBS+IBS' : 'tese do Contribuinte: base sem CBS/IBS'})`
      : 'sem crédito',
    value: -creditoIcms,
    kind: 'credito',
    bloco: 2,
    fundamento: {
      dispositivo: 'LC 214/2025, art. 47, §2º + ADCT, art. 128',
      efeito: 'crédito do adquirente = débito destacado no documento fiscal',
      validade: 'integral',
      nota: leituraFisco
        ? 'Tese do Fisco: destaque maior (base inclui CBS+IBS) — crédito maior.'
        : 'Tese do Contribuinte: destaque sobre a operação sem CBS/IBS.',
    },
  })

  if (!compradorSN) {
    lines.push({
      key: 'creditocbs',
      label: compradorSNHib ? '(−) Crédito CBS (SN híbrido — destaque da nota)' : '(−) Crédito CBS',
      formula: compradorSNHib
        ? `${fmt(cbsV)} (débito destacado na nota do fornecedor)`
        : `${fmt(cbsV)} (débito destacado na nota)`,
      value: -cbsV,
      kind: 'credito',
      bloco: 2,
      fundamento: {
        dispositivo: 'LC 214/2025, art. 47, §2º',
        efeito: compradorSNHib
          ? 'SN híbrido apura IBS/CBS no regime regular — credita o destaque da nota'
          : 'crédito do adquirente = débito destacado no documento fiscal',
        validade: 'integral',
        nota: compradorSNHib
          ? 'Optante pelo regime regular de IBS/CBS no Simples (LC 214/2025, art. 41).'
          : 'Apropriação condicionada à extinção do débito da operação (art. 47, caput).',
      },
    })
    lines.push({
      key: 'creditoibs',
      label: compradorSNHib ? '(−) Crédito IBS (SN híbrido — destaque da nota)' : '(−) Crédito IBS',
      formula: compradorSNHib
        ? `${fmt(ibsV)} (débito destacado na nota do fornecedor)`
        : `${fmt(ibsV)} (débito destacado na nota)`,
      value: -ibsV,
      kind: 'credito',
      bloco: 2,
      fundamento: {
        dispositivo: 'LC 214/2025, art. 47, §2º',
        efeito: compradorSNHib
          ? 'SN híbrido apura IBS/CBS no regime regular — credita o destaque da nota'
          : 'crédito do adquirente = débito destacado no documento fiscal',
        validade: 'integral',
      },
    })
  } else {
    lines.push({
      key: 'creditocbsibs',
      label: 'CBS/IBS — sem crédito (comprador SN)',
      formula: 'destaque vira custo integral',
      value: 0,
      kind: 'nota',
      bloco: 2,
      fundamento: {
        dispositivo: 'LC 123/2006 + LC 214/2025, art. 47',
        efeito: 'optante do SN não apropria crédito do regime regular',
        validade: 'integral',
      },
    })
  }

  // Crédito IPI do comprador industrial (IPI destacado na nota — crédito integral)
  if (ipiValor > 0 && config.compradorPerfil === 'industria') {
    lines.push({
      key: 'creditoipi',
      label: '(−) Crédito IPI (comprador industrial)',
      formula: `${fmt(ipiValor)} (crédito integral — industrial)`,
      value: -ipiValor,
      kind: 'credito',
      bloco: 2,
      fundamento: {
        dispositivo: 'LC 214/2025, art. 47, §2º + CF, art. 153, §3º',
        efeito: 'crédito do adquirente industrial = IPI destacado na nota',
        validade: 'integral',
      },
    })
  }

  // Crédito PIS/COFINS do comprador LR (2026 — adquirente LR credita comprando de LR ou LP)
  if (
    row.exercicio === 2026 &&
    (config.fornecedorRegime === 'real' || config.fornecedorRegime === 'presumido') &&
    config.compradorRegime === 'real' &&
    pleno
  ) {
    // Base do crédito = valor da operação da nota de hoje (sem reprecificação) − ICMS destacado
    const basePisC = r2(merc + frete - icmsNota)
    const credPis26 = r2(basePisC * 0.0165)
    const credCofins26 = r2(basePisC * 0.076)
    const creditoPis = r2(credPis26 + credCofins26)
    lines.push({
      key: 'creditopiscofins',
      label: '(−) Crédito PIS/COFINS (comprador LR)',
      formula: `${fmt(basePisC)} × (1,65% + 7,6% = ${fmt(credPis26)} + ${fmt(credCofins26)}) (base sem ICMS — tese do século)`,
      value: -creditoPis,
      kind: 'credito',
      bloco: 2,
      fundamento: {
        dispositivo: 'Leis 10.637/2002 e 10.833/2003 + STF RE 574.706',
        efeito:
          'crédito do adquirente LR na aquisição (regime não cumulativo, inclusive de fornecedor LP)',
        validade: 'integral',
      },
    })
  }

  const creditos = r2(
    lines
      .filter((l) => l.kind === 'credito' && l.bloco === 2)
      .reduce((acc, l) => acc + -l.value, 0),
  )
  const debitos = r2(
    lines.filter((l) => l.kind === 'debito' && l.bloco === 2).reduce((acc, l) => acc + l.value, 0),
  )
  // Compras líquidas = nota − créditos (o destaque de CBS/IBS já está dentro do preço da nota)
  const comprasLiquidas = r2(notaTotal - creditos)
  lines.push({
    key: 'comprasliquidas',
    label: '(=) Compras líquidas',
    formula: `${fmt(notaTotal)} − créditos ${fmt(creditos)}`,
    value: comprasLiquidas,
    kind: 'nota',
    bloco: 2,
    subtotal: 'custo_unitario',
    passos: [
      {
        ordem: 1,
        descricao: 'Valor bruto da nota (subtotal do bloco 1)',
        expressao: '—',
        resultado: fmtMoney6(notaTotal),
        fundamento: 'Preço da nota do fornecedor (+ IPI, se houver).',
      },
      {
        ordem: 2,
        descricao:
          'Créditos do adquirente (ICMS + CBS + IBS' +
          (row.exercicio === 2026 &&
          config.compradorRegime === 'real' &&
          (config.fornecedorRegime === 'real' || config.fornecedorRegime === 'presumido')
            ? ' + PIS/COFINS'
            : '') +
          ')',
        expressao: '—',
        resultado: fmtMoney6(creditos),
        fundamento: 'Art. 47, §2º: crédito = débito destacado. Comprador SN: sem créditos.',
      },
      {
        ordem: 3,
        descricao: 'Compras líquidas (subtotal do bloco 2)',
        expressao: '—',
        resultado: fmt(comprasLiquidas),
        fundamento: 'Custo da aquisição para o comprador.',
      },
    ],
    fundamento: {
      dispositivo: 'LC 214/2025, art. 47',
      efeito: 'custo da aquisição = nota − créditos do adquirente',
      validade: 'integral',
    },
  })

  const unitario = r2(comprasLiquidas / Math.max(1, input.quantity))
  lines.push({
    key: 'custounitario',
    label: '(÷) Custo unitário',
    formula: `${fmt(comprasLiquidas)} ÷ ${fmtQtd(input.quantity)} un.`,
    value: unitario,
    kind: 'nota',
    bloco: 2,
    subtotal: 'custo_unitario',
    passos: [
      {
        ordem: 1,
        descricao: 'Compras líquidas ÷ quantidade',
        expressao: `${fmt(comprasLiquidas)} ÷ ${fmtQtd(input.quantity)}`,
        resultado: fmt(unitario),
        fundamento: 'Custo unitário da aquisição no exercício.',
      },
    ],
    fundamento: {
      dispositivo: '—',
      efeito: 'custo unitário do CMV no exercício',
      validade: 'nao_aplicavel',
    },
  })

  return {
    lines,
    bruto: notaTotal,
    creditos,
    debitos,
    baseLimpa,
    liquido: comprasLiquidas,
    unitario,
  }
}

/** Célula completa: HOJE × exercício + delta + semáforo + porquê da variação. */
export function computeCellArt12(
  input: CmvArt12Input,
  config: CellConfigArt,
  row: ScheduleRowArt,
): CellResultArt {
  const hoje = computeHojeArt12(input, config)
  const exercicio = computeExercicioArt12(input, config, row)
  const deltaPct = hoje.unitario > 0 ? r2((exercicio.unitario / hoje.unitario - 1) * 100) : 0
  const semaforo: Semaforo = deltaPct <= -0.5 ? 'verde' : deltaPct < 0.5 ? 'ambar' : 'vermelho'

  const isFornecedorHibrido =
    config.fornecedorRegime === 'simples_hibrido' || config.perfilFornecedorSN?.tipo === 'hibrido'
  const isFornecedorSN =
    config.fornecedorRegime === 'simples' ||
    config.perfilFornecedorSN?.tipo === 'puro' ||
    isFornecedorHibrido
  const pleno =
    config.compradorRegime !== 'simples' && config.fornecedorRegime !== 'simples' && !isFornecedorSN
  let porque: string
  if (!row.habilitado) {
    porque = 'Pendente de definição — sem cálculo.'
  } else if (isFornecedorHibrido) {
    porque =
      'Fornecedor SN híbrido: nota congelada + IBS/CBS destacados por fora (LC 214/2025, art. 41) — o destaque gera crédito ao adquirente pleno. Premissa IT: base do IBS/CBS sem ICMS.'
  } else if (config.fornecedorRegime === 'simples' || config.perfilFornecedorSN?.tipo === 'puro') {
    porque =
      'Fornecedor SN: nota congelada (LC 123/2006), sem repasse e sem destaque. O custo do comprador muda apenas pelo lado dos créditos próprios.'
  } else if (config.compradorRegime === 'simples_hibrido') {
    porque =
      'Comprador SN híbrido: credita IBS/CBS da nota (regime regular — LC 214/2025, art. 41), mas ICMS/PIS/COFINS seguem no DAS, sem crédito.'
  } else if (config.compradorRegime === 'simples') {
    porque =
      'Comprador SN não credita CBS/IBS (LC 123/2006 + art. 47): o destaque destacado na nota vira custo integral.'
  } else if (config.repasse === 'integral') {
    porque =
      'Cadeia plena com crédito integral: o destaque de CBS/IBS entra no preço do fornecedor e sai no crédito do adquirente (art. 12 + art. 47) — o custo acompanha o preço líquido do fornecedor. Variação relevante só ocorre se o repasse falhar.'
  } else if (config.repasse === 'nenhum') {
    porque = `Fornecedor não repassa: o adquirente paga CBS/IBS sobre a base limpa sem redução equivalente do bruto — quem absorve o impacto é o COMPRADOR.`
  } else {
    porque = `Repasse parcial (${fmt(config.repassePct)}%): fornecedor absorve ${fmt(100 - config.repassePct)}% do impacto na margem; comprador absorve o restante via preço.`
  }

  return { hoje, exercicio, deltaPct, semaforo, porque }
}

/** Réguas de repasse (Integral / Parcial % / Nenhum) sobre o fator reconstruído. */
export function reguasArt12(input: CmvArt12Input, config: CellConfigArt, row: ScheduleRowArt) {
  const modes: RepasseMode[] = ['integral', 'parcial', 'nenhum']
  return modes.map((mode) => {
    const cfg: CellConfigArt = { ...config, repasse: mode }
    return { mode, cell: computeCellArt12(input, cfg, row) }
  })
}

/** Matriz 3×6: comprador (linhas) × fornecedor (colunas — SN ganhou a variante híbrida). */
export function matrizArt12(input: CmvArt12Input, config: CellConfigArt, row: ScheduleRowArt) {
  const regimes: RegimeId[] = ['presumido', 'real', 'simples', 'simples_hibrido']
  return regimes.map((comprador) => ({
    comprador,
    cells: regimes.map((fornecedor) => {
      const cfg: CellConfigArt = {
        ...config,
        compradorRegime: comprador,
        fornecedorRegime: fornecedor,
      }
      return { fornecedor, cell: computeCellArt12(input, cfg, row) }
    }),
  }))
}

/** Escada do custo (régua Nenhum): quem absorve o impacto quando o fornecedor não repassa. */
export function escadaArt12(input: CmvArt12Input, config: CellConfigArt, cbsOverride?: number) {
  return CRONOGRAMA_ART12.filter((r) => r.exercicio >= 2026 && r.exercicio <= 2032).map((row) => {
    const cfg: CellConfigArt = { ...config, repasse: 'nenhum' }
    const cell = computeCellArt12(input, cfg, aplicarOverrideCbsArt12(row, cbsOverride))
    return { exercicio: row.exercicio, unitario: cell.exercicio.unitario, deltaPct: cell.deltaPct }
  })
}

/**
 * ============================================================================
 * CÁLCULO POR ITEM (pedido da CEO, 27/09) — MÁXIMA DA CASA: NUNCA média entre
 * produtos diferentes. Cada item da Calculadora de Compras tem sua própria
 * memória Art. 12 completa (blocos ① e ②) e seu próprio custo unitário.
 * ============================================================================
 */

/** Memória completa de UM item: HOJE × exercício, no mesmo formato da célula. */
export function computeCellArt12Item(
  item: ItemIntegracaoArt12,
  config: CellConfigArt,
  row: ScheduleRowArt,
): CellResultArt {
  const input: CmvArt12Input = {
    quantity: item.quantity || 0,
    unitPrice: item.quantity > 0 ? r2((item.merchandiseValue || 0) / item.quantity) : 0,
    freightValue: r2(item.freightValue || 0),
    icmsRate: item.icmsRate || 0,
    icmsFreightRate: item.icmsFreightRate || 0,
    ipiRate: item.ipiRate || 0,
    ncm: item.ncm,
    ncmPercentualReducao: item.ncmPercentualReducao,
    ncmAnexo: item.ncmAnexo,
    ncmArtigoOrigem: item.ncmArtigoOrigem,
    ncmDescricaoReducao: item.ncmDescricaoReducao,
    ncmFonte: item.ncmFonte,
    cClassTribCodigo: item.cClassTribCodigo,
  }
  return computeCellArt12(input, config, row)
}

/** Células por item para TODOS os itens com valor (ordem de valor desc — classe A primeiro). */
export function computeCellsPorItem(
  itens: ItemIntegracaoArt12[],
  config: CellConfigArt,
  row: ScheduleRowArt,
): { item: ItemIntegracaoArt12; cell: CellResultArt }[] {
  return [...itens]
    .filter((i) => i.valorNota > 0)
    .sort((a, b) => b.valorNota - a.valorNota)
    .map((item) => ({ item, cell: computeCellArt12Item(item, config, row) }))
}
