import { roundHalfUp, calcularPartilhaExercicio, normalizarAnexoId } from './art12SnCalculations'
import { calculatePgdas, SimplesAnexoId } from './simplesCalculations'

/** Constantes de referência (proteção de ouro) */
export const REFERENCIAS_MARKUP_POS = {
  ICMS_PADRAO_PCT: 18.0, // Fator 0,8200 (transição LP/LR)
  CBS_PADRAO_PCT: 10.4, // 10,40% por fora — alíquota-PADRÃO 2027/2028 (referência 10,5% fixada pelo Senado, PRS 76/2026; LC 214 art. 349 §14)
  IBS_PADRAO_PCT: 0.1, // 0,10% por fora (alíquota-teste LC 214 art. 346)
  MARGEM_PADRAO_PCT: 51.9, // 51,90% chancelada pré-reforma
  QUANTIDADE_PADRAO: 24, // 24 un. caso canônico
} as const

export interface DespesaVariavelVenda {
  id: string
  descricao: string
  aliquota?: number // em %, undefined quando vazio no campo
}

export type FornecedorPosKey = 'lp' | 'lr' | 'snp' | 'snh'

export interface FornecedorPosMeta {
  key: FornecedorPosKey
  sigla: string
  rotulo: string
  tituloCard: string
  subtituloAquisicao: string
  descricao: string
  fundamento: string
  regimeVenda: 'lucro_presumido' | 'lucro_real' | 'simples_puro' | 'simples_hibrido'
}

export const FORNECEDORES_META: Record<FornecedorPosKey, FornecedorPosMeta> = {
  lp: {
    key: 'lp',
    sigla: 'LP',
    rotulo: 'Fornecedor Lucro Presumido',
    tituloCard: 'CUSTOS DE ENTRADA',
    subtituloAquisicao: 'AQUISIÇÕES DE FORNECEDOR LUCRO PRESUMIDO',
    descricao: 'Fornecedor LP · Carga plena na origem com repasse de base limpa (Art. 12 LC 214)',
    fundamento:
      'LC 214/2025, art. 12 + art. 47: crédito financeiro pleno anula CBS e IBS destacados.',
    regimeVenda: 'lucro_presumido',
  },
  lr: {
    key: 'lr',
    sigla: 'LR',
    rotulo: 'Fornecedor Lucro Real',
    tituloCard: 'CUSTOS DE ENTRADA',
    subtituloAquisicao: 'AQUISIÇÕES DE FORNECEDOR LUCRO REAL',
    descricao: 'Fornecedor LR · Régua A neutra (reprecificação com crédito integral)',
    fundamento: 'LC 214/2025, art. 12 + art. 47: creditamento amplo e desembute com divisor LR.',
    regimeVenda: 'lucro_real',
  },
  snp: {
    key: 'snp',
    sigla: 'SNP',
    rotulo: 'Fornecedor Simples Nacional Puro',
    tituloCard: 'CUSTOS DE ENTRADA',
    subtituloAquisicao: 'AQUISIÇÕES DE FORNECEDOR SIMPLES NACIONAL',
    descricao:
      'Fornecedor SN Puro · Sistemática do Simples Nacional (LC 123/2006): DAS por dentro, sem ICMS 18%',
    fundamento:
      'LC 123/2006, art. 18 c/c LC 214/2025 art. 139: recolhimento unificado no DAS sem alíquota cheia.',
    regimeVenda: 'simples_puro',
  },
  snh: {
    key: 'snh',
    sigla: 'SNH',
    rotulo: 'Fornecedor Simples Nacional Híbrido',
    tituloCard: 'CUSTOS DE ENTRADA',
    subtituloAquisicao: 'AQUISIÇÕES DE FORNECEDOR SIMPLES NACIONAL HÍBRIDO',
    descricao:
      'Fornecedor SN Híbrido · Opt-in CBS/IBS regime regular (art. 41 LC 214) + DAS híbrido (ICMS e federais)',
    fundamento:
      'LC 214/2025, art. 41 c/c art. 12 §2º V: CBS e IBS por fora sobre base sem ICMS; DAS híbrido por dentro.',
    regimeVenda: 'simples_hibrido',
  },
}

export type ClienteRegimeKey = 'lp' | 'lr' | 'snp' | 'snh'

export interface ClienteRegimeMeta {
  key: ClienteRegimeKey
  sigla: string
  rotulo: string
  descricao: string
  fundamento: string
  sistematicaVenda: 'lucro_presumido' | 'lucro_real' | 'simples_puro' | 'simples_hibrido'
}

export const CLIENTES_REGIME_META: Record<ClienteRegimeKey, ClienteRegimeMeta> = {
  lp: {
    key: 'lp',
    sigla: 'LP',
    rotulo: 'Cliente Lucro Presumido',
    descricao:
      'Regime Lucro Presumido · ICMS da transição (art. 12 §2º V) + CBS/IBS por fora sobre base sem ICMS',
    fundamento:
      'LC 214/2025 art. 12 §2º V + RC 32303/2025 Sefaz-SP: ICMS desembaraçado por último com base incluindo CBS/IBS.',
    sistematicaVenda: 'lucro_presumido',
  },
  lr: {
    key: 'lr',
    sigla: 'LR',
    rotulo: 'Cliente Lucro Real',
    descricao:
      'Regime Lucro Real · Idêntico ao LP em 2027 (PIS/COFINS extintos) · ICMS transição + CBS/IBS por fora',
    fundamento:
      'EC 132/2023 art. 22 I c/c LC 214/2025 art. 12: extinção de PIS/COFINS unifica a formação de preço pós-reforma com o LP.',
    sistematicaVenda: 'lucro_real',
  },
  snp: {
    key: 'snp',
    sigla: 'SNP',
    rotulo: 'Cliente Simples Nacional Puro',
    descricao:
      'Regime Simples Nacional Puro · DAS por dentro (alíquota efetiva do Anexo) · NUNCA ICMS com alíquota cheia (18%)',
    fundamento:
      'LC 123/2006 art. 18 c/c LC 214 art. 139: recolhimento unificado no DAS sem alíquota cheia e sem CBS/IBS por fora.',
    sistematicaVenda: 'simples_puro',
  },
  snh: {
    key: 'snh',
    sigla: 'SNH',
    rotulo: 'Cliente Simples Nacional Híbrido',
    descricao:
      'Regime Simples Nacional Híbrido · DAS híbrido por dentro (ICMS 34% + federais 50,5%) + CBS/IBS por fora',
    fundamento:
      'LC 214/2025 art. 41 c/c art. 12 §2º V: opt-in CBS/IBS regime regular por fora sobre base sem ICMS do DAS.',
    sistematicaVenda: 'simples_hibrido',
  },
}

export interface CustoCard03Resultado {
  custo2027: number
  custoHoje: number
  deltaPct: number
  comprasLiquidas2027: number
  notaCheia2027: number
  motorOrigem: 'art12_pleno' | 'quatro_celulas_sn' | 'sessao_sn'
  rotuloMotor: string
  fundamentoLegal: string
  linhasMemoriaCusto?: Array<{
    sinal?: string
    label: string
    formula: string
    valor: number
    destaque?: boolean
    fundamento?: string
  }>
}

export interface MarkupPosColunaInput {
  key: FornecedorPosKey
  clienteRegime?: ClienteRegimeKey // Regime do cliente do contador (determina a regra de precificação)
  custoUnitario: number
  custoHoje: number
  deltaCustoPct: number
  comprasLiquidasTotal: number
  notaCompraTotal: number
  fatorDvConsolidado: number
  somaDvPct: number
  margemLucroEfetiva: number
  icmsRateEfetivo: number
  cbsRateEfetivo: number
  ibsRateEfetivo: number
  quantidadeVendidaEfetiva: number
  // Parâmetros do Simples Nacional vindos do TaxContext / Markup pré-reforma
  simplesAnexo?: string
  simplesRbt12?: number
  effectiveSimplesRbt12?: number
  custoInfo?: CustoCard03Resultado
  /** PARTE B: percentuais do DAS da Sessão SN (Card 03) para o Fator por dentro do ramo SN */
  percentualDasSessao?: PercentualDasSessao
}

/**
 * PARTE B (chancela Adri) — percentuais do DAS da SESSÃO viva do Card 03 Compras
 * (parcela creditável do card "Custo de Aquisição com Parcela Creditável — art. 23
 * LC 123 §1º/§2º"). Quando presente, o Fator do gross-up por dentro do ramo SN usa
 * a PARCELA CREDITÁVEL da sessão — NUNCA o ICMS 18% cheio, NUNCA o fator LP/LR
 * 1,34756098 (LC 214/2025 art. 47 §9º II).
 */
export interface PercentualDasSessao {
  origemRotulo: 'da nota' | 'estimativa da tabela'
  icmsPct: number
  cbsPct: number
  ibsPct: number
  irpjCsllCppPct: number
  efetivaPct: number
  parcelaCreditavelPct: number
}

export interface FatiasDasDetalhe {
  aliquotaTotalPct: number
  dasTotal: number
  // Fatias
  icmsPct: number
  icmsValor: number
  cbsPct: number
  cbsValor: number
  ibsPct: number
  ibsValor: number
  federaisPct: number
  federaisValor: number
}

export interface MarkupPosColunaResultado {
  key: FornecedorPosKey
  meta: FornecedorPosMeta
  clienteRegime: ClienteRegimeKey
  clienteMeta: ClienteRegimeMeta
  custoUnitario: number
  custoHoje: number
  deltaCustoPct: number
  comprasLiquidasTotal: number
  notaCompraTotal: number

  // Divisores e fatores
  divisorPrincipal: number
  divisorSemIcms: number
  /** Composição aditiva do divisor (chancela Adri): "1 − (DV x% + Margem y%)" */
  composicaoDivisor?: string
  /** DV% e Margem% que compõem o divisor aditivo (rótulo de origem) */
  somaDvPct?: number
  margemInputPct?: number
  /** Ano de vigência da sistemática simulada (a partir de 2027) */
  vigenciaAno?: number
  fatorTributarioEfetivo: number

  // Preço e tributos
  baseCalculoIbsCbs: number
  cbsUnitario: number
  ibsUnitario: number
  valorSemIcms: number
  precoVendaUnitario: number
  totalNotaUnitario: number

  // Tributos específicos por sistemática do cliente
  isSimples: boolean
  isSimplesHibrido: boolean
  icmsUnitario: number
  fatiasDas?: FatiasDasDetalhe

  // Resultado econômico
  dvUnitarioTotal: number
  lucroUnitarioRealizado: number
  margemEfetivaPct: number
  tributosPorForaUnitario: number

  // Lote
  faturamentoTotal: number
  custoTotal: number
  cbsTotal: number
  ibsTotal: number
  totalNotaLote: number

  // Metadados da leitura do Card 03 Compras
  custoInfo?: CustoCard03Resultado
  /** Origem rotulada do percentual do DAS usado no Fator por dentro ( Parte B ) */
  origemFatorDasSessao?: PercentualDasSessao
}

/** Ano de vigência da sistemática pós-reforma aqui simulada (CBS integral; PIS/COFINS extintos) */
export const ANO_VIGENCIA_MARKUP_POS = 2027

const pctBr = (v: number) => `${v.toFixed(2).replace('.', ',')}%`

/**
 * Calcula a precificação de uma coluna do Markup Pós EC 132 respeitando rigorosamente a
 * sistemática tributária de cada fornecedor/vendedor:
 * - LP e LR: ICMS transição com base incluindo CBS/IBS (LC 214 art. 12 §2º V + RC 32303/2025).
 * - SNP: Simples Nacional Puro — DAS por dentro (alíquota efetiva do anexo), fatias detalhadas, sem ICMS 18%.
 * - SNH: Simples Nacional Híbrido — DAS híbrido por dentro (ICMS + federais), CBS/IBS por fora sobre base limpa de ICMS.
 *
 * Régua do PREÇO FINAL em duas camadas (chancela Adri — LC 214/2025 art. 12 §2º I/V + RC Sefaz-SP
 * 32303/2025 e 32931/2026):
 * - CAMADA 1 · Fator tributário = (1 + CBS + IBS) ÷ (1 − ICMS) — CBS/IBS por fora da própria base
 *   (art. 12 §2º I) e ICMS por fora da base do IBS/CBS (art. 12 §2º V), mas CBS/IBS compõem a base
 *   do ICMS por dentro a partir de 2027 (RC 32.931/2025; LC 87/1996 art. 13 §1º I).
 * - CAMADA 2 · Divisor = 1 − (DV + Margem) × Fator — DV e Margem incidem sobre o PREÇO FINAL
 *   (faturamento bruto da nota), não sobre a base limpa.
 * Base limpa = Custo ÷ Divisor; Preço final = Base limpa × Fator (precisão integral até o
 * arredondamento final).
 */
export function calcularMarkupPosColuna(input: MarkupPosColunaInput): MarkupPosColunaResultado {
  const {
    key,
    clienteRegime = 'lp',
    custoUnitario,
    // fatorDvConsolidado tornou-se obsoleto com o divisor aditivo (mantido na interface
    // por retrocompatibilidade de chamadas; ignorado pelo motor)
    custoHoje,
    deltaCustoPct,
    comprasLiquidasTotal,
    notaCompraTotal,
    somaDvPct,
    margemLucroEfetiva,
    icmsRateEfetivo,
    cbsRateEfetivo,
    ibsRateEfetivo,
    quantidadeVendidaEfetiva,
    simplesAnexo = 'anexo_1',
    simplesRbt12 = 0,
    effectiveSimplesRbt12,
    custoInfo,
    percentualDasSessao,
  } = input

  const meta = FORNECEDORES_META[key]
  const clienteMeta = CLIENTES_REGIME_META[clienteRegime]
  // Markup divisor aditivo sem tributos (chancela Adri): 1 − (DV% + Margem%)
  const somaPercentualDivisor = somaDvPct + margemLucroEfetiva
  const divisorSemIcms = Math.max(0.0001, 1 - somaPercentualDivisor / 100)
  const composicaoDivisor = `1 − (DV ${pctBr(somaDvPct)} + Margem ${pctBr(margemLucroEfetiva)})`

  // -------------------------------------------------------------------------
  // SISTEMÁTICA DETERMINADA PELO REGIME DO CLIENTE DO CONTADOR
  // - LP e LR: composição com ICMS da transição (art. 12 §2º V + RC 32303/2025 Sefaz-SP).
  // - SNP: Simples Nacional Puro — DAS por dentro (alíquota efetiva do Anexo), NUNCA ICMS 18%.
  // - SNH: Simples Nacional Híbrido — DAS híbrido por dentro (ICMS 34% + federais 50,5%), CBS/IBS por fora sobre base sem ICMS do DAS.
  // -------------------------------------------------------------------------
  // -------------------------------------------------------------------------
  // PARTE B (chancela Adri) — FATOR DO GROSS-UP POR DENTRO DO RAMO SN
  // Quando a SESSÃO viva do Card 03 informa os percentuais do DAS (parcela
  // creditável ICMS/CBS/IBS do card art. 23), o Fator por dentro do ramo SN
  // (células SNP×*) passa a ler EXATAMENTE esses percentuais — origem rotulada
  // "da nota" × "estimativa da tabela" — NUNCA o ICMS 18% cheio e NUNCA o
  // fator LP/LR 1,34756098 (LC 123 art. 23 §1º/§2º c/c LC 214 art. 47 §9º II).
  // Sem sessão gravada: nada muda (campos vazios, sem valores exemplo).
  // -------------------------------------------------------------------------
  const fatorDasRamoSn = percentualDasSessao
    ? Math.max(0.0001, 1 - percentualDasSessao.parcelaCreditavelPct / 100)
    : undefined

  const anexoClean = (simplesAnexo as SimplesAnexoId) || 'anexo_1'
  const anexoIdNorm = normalizarAnexoId(anexoClean)
  const rbt12Clean =
    effectiveSimplesRbt12 && effectiveSimplesRbt12 > 0 ? effectiveSimplesRbt12 : simplesRbt12 || 0

  const pgdasRes = calculatePgdas(anexoClean, rbt12Clean)
  const aliquotaSnEfetiva = pgdasRes.aliquotaEfetiva > 0 ? pgdasRes.aliquotaEfetiva : 4.0

  // Partilha 2027 do anexo/faixa (Anexo I 1ª faixa: ICMS 34%, CBS 15,33%, IBS 0,17%, Federais 50,50%)
  const partilha2027 = calcularPartilhaExercicio(anexoIdNorm, 1, 2027)
  const fracaoIcmsPct = partilha2027.fracaoIcmsPct
  const fracaoCbsPct = partilha2027.fracaoCbsPct
  const fracaoIbsPct = partilha2027.fracaoIbsPct
  const fracaoFederaisPct = partilha2027.fracaoIrpjCsllCppPct

  const qtdMultiplicador = Math.max(1, quantidadeVendidaEfetiva)

  // A regra de precificação na saída é regida pelo CLIENTE do contador:
  if (clienteRegime === 'snp' || key === 'snp') {
    // =========================================================================
    // CENÁRIO 03: SIMPLES NACIONAL PURO (SNP)
    // ETAPA 1 (chancela Adri): atende às 4 células com FORNECEDOR SNP —
    // SNP×LP, SNP×LR, SNP×SNP e SNP×SNH — e as células com cliente SNP.
    // - DAS calculado por dentro com a alíquota do Simples (NUNCA ICMS 18%)
    // - Tudo por dentro do DAS, sem dedução de ICMS da base
    // - Preço = Custo ÷ [divisor aditivo 1 − (DV + Margem) × (1 − alíquota SN)]
    // - Nota fiscal = Preço de venda (CBS/IBS por fora = 0)
    // =========================================================================
    const fatorDasPuro = fatorDasRamoSn ?? Math.max(0.0001, 1 - aliquotaSnEfetiva / 100)
    const divisorSnp = Math.max(0.0001, divisorSemIcms * fatorDasPuro)
    const precoVendaUnitario = roundHalfUp(custoUnitario / divisorSnp, 2)

    const dasTotal = roundHalfUp(precoVendaUnitario * (aliquotaSnEfetiva / 100), 2)
    const icmsNoDas = roundHalfUp(dasTotal * (fracaoIcmsPct / 100), 2)
    const cbsNoDas = roundHalfUp(dasTotal * (fracaoCbsPct / 100), 2)
    const ibsNoDas = roundHalfUp(dasTotal * (fracaoIbsPct / 100), 2)
    const federaisNoDas = roundHalfUp(dasTotal * (fracaoFederaisPct / 100), 2)

    const fatiasDas: FatiasDasDetalhe = {
      aliquotaTotalPct: aliquotaSnEfetiva,
      dasTotal,
      icmsPct: fracaoIcmsPct,
      icmsValor: icmsNoDas,
      cbsPct: fracaoCbsPct,
      cbsValor: cbsNoDas,
      ibsPct: fracaoIbsPct,
      ibsValor: ibsNoDas,
      federaisPct: fracaoFederaisPct,
      federaisValor: federaisNoDas,
    }

    const dvUnitarioTotal = roundHalfUp(precoVendaUnitario * (somaDvPct / 100), 2)
    const lucroUnitarioRealizado = roundHalfUp(
      precoVendaUnitario - custoUnitario - dasTotal - dvUnitarioTotal,
      2,
    )
    const margemEfetivaPct =
      precoVendaUnitario > 0
        ? roundHalfUp((lucroUnitarioRealizado / precoVendaUnitario) * 100, 2)
        : 0

    return {
      key,
      meta,
      clienteRegime,
      clienteMeta,
      custoUnitario,
      custoHoje,
      deltaCustoPct,
      comprasLiquidasTotal,
      notaCompraTotal,
      somaDvPct,
      margemInputPct: margemLucroEfetiva,
      composicaoDivisor,
      vigenciaAno: ANO_VIGENCIA_MARKUP_POS,
      divisorPrincipal: divisorSnp,
      divisorSemIcms,
      fatorTributarioEfetivo: fatorDasPuro,
      baseCalculoIbsCbs: precoVendaUnitario, // Base integral do DAS
      cbsUnitario: 0, // No SN puro, recolhido dentro do DAS
      ibsUnitario: 0,
      valorSemIcms: precoVendaUnitario,
      precoVendaUnitario,
      totalNotaUnitario: precoVendaUnitario,
      isSimples: true,
      isSimplesHibrido: false,
      icmsUnitario: icmsNoDas,
      fatiasDas,
      dvUnitarioTotal,
      lucroUnitarioRealizado,
      margemEfetivaPct,
      tributosPorForaUnitario: 0,
      faturamentoTotal: roundHalfUp(precoVendaUnitario * qtdMultiplicador, 2),
      custoTotal: roundHalfUp(custoUnitario * qtdMultiplicador, 2),
      cbsTotal: 0,
      ibsTotal: 0,
      totalNotaLote: roundHalfUp(precoVendaUnitario * qtdMultiplicador, 2),
      custoInfo,
      origemFatorDasSessao: percentualDasSessao,
    }
  }

  if (clienteRegime === 'snh') {
    // =========================================================================
    // CENÁRIO 04: SIMPLES NACIONAL HÍBRIDO (SNH)
    // - DAS híbrido por dentro: apenas ICMS + Federais (IRPJ/CSLL/CPP)
    //   Alíquota = efetiva × (fração ICMS + fração Federais)
    //   Ex.: 4,00% × (34% + 50,50%) = 3,38%
    // - Divisor SNH = fatorDv * fatorMargem * (1 - alíquota DAS híbrido) (0,430739 com DVs de teste)
    // - Preço P = Custo ÷ Divisor SNH
    // - BC CBS/IBS = P − ICMS do DAS (art. 12 §2º V LC 214)
    // - CBS e IBS por fora sobre a BC
    // - Nota fiscal = P + CBS + IBS
    // =========================================================================
    const somaFracaoDasHibrido = fracaoIcmsPct + fracaoFederaisPct
    const aliquotaDasHibridoPct = roundHalfUp((aliquotaSnEfetiva * somaFracaoDasHibrido) / 100, 4)
    // PARTE B (chancela Adri): com a sessão viva, o Fator por dentro do ramo SN
    // (aqui na célula SNP × SNH — cliente SNP) usa a PARCELA CREDITÁVEL do DAS
    // da sessão (origem rotulada), nunca ICMS 18% nem 1,34756098.
    const fatorDasHibrido = fatorDasRamoSn ?? Math.max(0.0001, 1 - aliquotaDasHibridoPct / 100)
    const divisorSnh = Math.max(0.0001, divisorSemIcms * fatorDasHibrido)
    const precoVendaUnitario = roundHalfUp(custoUnitario / divisorSnh, 2)

    const dasHibridoTotal = roundHalfUp(precoVendaUnitario * (aliquotaDasHibridoPct / 100), 2)
    // Alíquotas efetivas individuais sobre o preço
    const aliqEfetivaIcmsSn = (aliquotaSnEfetiva * fracaoIcmsPct) / 100 // 1,36%
    const aliqEfetivaFederaisSn = (aliquotaSnEfetiva * fracaoFederaisPct) / 100 // 2,02%
    const icmsNoDas = roundHalfUp(precoVendaUnitario * (aliqEfetivaIcmsSn / 100), 2)
    const federaisNoDas = roundHalfUp(precoVendaUnitario * (aliqEfetivaFederaisSn / 100), 2)

    // Base de cálculo do IBS/CBS = Preço P líquido do ICMS do DAS (LC 214 art. 12 §2º V)
    const baseCalculoIbsCbs = roundHalfUp(precoVendaUnitario - icmsNoDas, 2)
    const cbsUnitario = roundHalfUp(baseCalculoIbsCbs * (cbsRateEfetivo / 100), 2)
    const ibsUnitario = roundHalfUp(baseCalculoIbsCbs * (ibsRateEfetivo / 100), 2)
    const totalNotaUnitario = roundHalfUp(precoVendaUnitario + cbsUnitario + ibsUnitario, 2)

    const fatiasDas: FatiasDasDetalhe = {
      aliquotaTotalPct: aliquotaDasHibridoPct,
      dasTotal: dasHibridoTotal,
      icmsPct: fracaoIcmsPct,
      icmsValor: icmsNoDas,
      cbsPct: 0,
      cbsValor: 0,
      ibsPct: 0,
      ibsValor: 0,
      federaisPct: fracaoFederaisPct,
      federaisValor: federaisNoDas,
    }

    const dvUnitarioTotal = roundHalfUp(precoVendaUnitario * (somaDvPct / 100), 2)
    const lucroUnitarioRealizado = roundHalfUp(
      precoVendaUnitario - custoUnitario - dasHibridoTotal - dvUnitarioTotal,
      2,
    )
    const margemEfetivaPct =
      precoVendaUnitario > 0
        ? roundHalfUp((lucroUnitarioRealizado / precoVendaUnitario) * 100, 2)
        : 0
    const tributosPorForaUnitario = roundHalfUp(cbsUnitario + ibsUnitario, 2)

    return {
      key,
      meta,
      clienteRegime,
      clienteMeta,
      custoUnitario,
      custoHoje,
      deltaCustoPct,
      comprasLiquidasTotal,
      notaCompraTotal,
      somaDvPct,
      margemInputPct: margemLucroEfetiva,
      composicaoDivisor,
      vigenciaAno: ANO_VIGENCIA_MARKUP_POS,
      divisorPrincipal: divisorSnh,
      divisorSemIcms,
      fatorTributarioEfetivo: fatorDasHibrido,
      baseCalculoIbsCbs,
      cbsUnitario,
      ibsUnitario,
      valorSemIcms: precoVendaUnitario,
      precoVendaUnitario,
      totalNotaUnitario,
      isSimples: true,
      isSimplesHibrido: true,
      icmsUnitario: icmsNoDas,
      fatiasDas,
      dvUnitarioTotal,
      lucroUnitarioRealizado,
      margemEfetivaPct,
      tributosPorForaUnitario,
      faturamentoTotal: roundHalfUp(precoVendaUnitario * qtdMultiplicador, 2),
      custoTotal: roundHalfUp(custoUnitario * qtdMultiplicador, 2),
      cbsTotal: roundHalfUp(cbsUnitario * qtdMultiplicador, 2),
      ibsTotal: roundHalfUp(ibsUnitario * qtdMultiplicador, 2),
      totalNotaLote: roundHalfUp(totalNotaUnitario * qtdMultiplicador, 2),
      custoInfo,
      origemFatorDasSessao: percentualDasSessao,
    }
  }

  // =========================================================================
  // CLIENTE LP OU LR: SISTEMÁTICA DA TRANSIÇÃO (LC 214 art. 12 + RC 32303/2025)
  // REGUA DO PREÇO FINAL EM DUAS CAMADAS (chancela Adri):
  //   Camada 1 — Fator tributário = (1 + CBS + IBS) ÷ (1 − ICMS)
  //     CBS/IBS não integram a própria base (art. 12 §2º I) e o ICMS fica fora
  //     da base do IBS/CBS (art. 12 §2º V); a partir de 2027 CBS/IBS compõem a
  //     base do ICMS "por dentro" (RC 32.931/2025; LC 87/1996 art. 13 §1º I).
  //   Camada 2 — Divisor = 1 − (DV + Margem) × Fator
  //     DV e Margem incidem sobre o PREÇO FINAL (faturamento bruto da nota).
  //   Base limpa = Custo ÷ Divisor; Preço final = Base limpa × Fator.
  // =========================================================================
  const fatorIcms = Math.max(0.0001, 1 - icmsRateEfetivo / 100)
  // CAMADA 1: Fator tributário do preço final = (1 + CBS + IBS) ÷ (1 − ICMS)
  const fatorTributarioPrecoFinal = Math.max(
    0.0001,
    (1 + (cbsRateEfetivo + ibsRateEfetivo) / 100) / fatorIcms,
  )
  // CAMADA 2: Divisor = 1 − (DV% + Margem%) × Fator
  const divisorPrecoFinal = Math.max(
    0.0001,
    1 - (somaPercentualDivisor / 100) * fatorTributarioPrecoFinal,
  )
  const composicaoDivisorRegua = `1 − (DV ${pctBr(somaDvPct)} + Margem ${pctBr(margemLucroEfetiva)}) × Fator ${fatorTributarioPrecoFinal.toFixed(8)}`

  // 1. Base limpa (Base IBS/CBS, sem ICMS) = Custo ÷ Divisor — precisão integral
  const baseCalculoIbsCbsExata = custoUnitario / divisorPrecoFinal
  const baseCalculoIbsCbs = roundHalfUp(baseCalculoIbsCbsExata, 2)

  // 2. CBS e IBS por fora sobre a BC limpa de ICMS
  const cbsUnitario = roundHalfUp(baseCalculoIbsCbs * (cbsRateEfetivo / 100), 2)
  const ibsUnitario = roundHalfUp(baseCalculoIbsCbs * (ibsRateEfetivo / 100), 2)

  // 3. Valor da operação sem ICMS = BC + CBS + IBS (art. 12 §2º V: IBS/CBS compõem a base do ICMS)
  const valorSemIcms = roundHalfUp(baseCalculoIbsCbs + cbsUnitario + ibsUnitario, 2)

  // 4. Preço final = Base limpa × Fator (precisão integral até o arredondamento final)
  //    = (BC + CBS + IBS) ÷ (1 − alíquota ICMS) — idêntico por construção
  const precoVendaUnitario = roundHalfUp(baseCalculoIbsCbsExata * fatorTributarioPrecoFinal, 2)
  const icmsUnitario = roundHalfUp(precoVendaUnitario * (icmsRateEfetivo / 100), 2)
  const dvUnitarioTotal = roundHalfUp(precoVendaUnitario * (somaDvPct / 100), 2)

  const lucroUnitarioRealizado = roundHalfUp(
    precoVendaUnitario - custoUnitario - icmsUnitario - dvUnitarioTotal - cbsUnitario - ibsUnitario,
    2,
  )
  const margemEfetivaPct =
    precoVendaUnitario > 0 ? roundHalfUp((lucroUnitarioRealizado / precoVendaUnitario) * 100, 2) : 0

  const tributosPorForaUnitario = roundHalfUp(cbsUnitario + ibsUnitario, 2)
  const totalNotaUnitario = precoVendaUnitario

  return {
    key,
    meta,
    clienteRegime,
    clienteMeta,
    custoUnitario,
    custoHoje,
    deltaCustoPct,
    comprasLiquidasTotal,
    notaCompraTotal,
    somaDvPct,
    margemInputPct: margemLucroEfetiva,
    composicaoDivisor: composicaoDivisorRegua,
    vigenciaAno: ANO_VIGENCIA_MARKUP_POS,
    // Divisor em duas camadas da régua do preço final (1 − (DV + Margem) × Fator)
    divisorPrincipal: divisorPrecoFinal,
    divisorSemIcms: divisorPrecoFinal,
    fatorTributarioEfetivo: fatorTributarioPrecoFinal,
    baseCalculoIbsCbs,
    cbsUnitario,
    ibsUnitario,
    valorSemIcms,
    precoVendaUnitario,
    totalNotaUnitario,
    isSimples: false,
    isSimplesHibrido: false,
    icmsUnitario,
    dvUnitarioTotal,
    lucroUnitarioRealizado,
    margemEfetivaPct,
    tributosPorForaUnitario,
    faturamentoTotal: roundHalfUp(precoVendaUnitario * qtdMultiplicador, 2),
    custoTotal: roundHalfUp(custoUnitario * qtdMultiplicador, 2),
    cbsTotal: roundHalfUp(cbsUnitario * qtdMultiplicador, 2),
    ibsTotal: roundHalfUp(ibsUnitario * qtdMultiplicador, 2),
    totalNotaLote: roundHalfUp(totalNotaUnitario * qtdMultiplicador, 2),
    custoInfo,
  }
}

import { getNamespacedKey } from './scenarioStorage'

/** Chave padrão de armazenamento local com isolamento de escopo (mantida para retrocompatibilidade) */
export const STORAGE_KEY_MARKUP_POS = 'it_markup_pos_state_v1'

export interface MarkupPosSavedState {
  despesasVariaveis?: DespesaVariavelVenda[]
  icmsRateInput?: number
  cbsRateInput?: number
  ibsRateInput?: number
  /** @deprecated legado global; migrado para margemPorCard */
  margemLucroInput?: number
  /** @deprecated legado global; migrado para quantidadePorCard */
  quantidadeVendidaInput?: number
  /** Margem de lucro individual por card de combinação de fornecedor (LP, LR, SNP, SNH) */
  margemPorCard?: Partial<Record<FornecedorPosKey, number>>
  /** Quantidade vendida individual por card de combinação de fornecedor (LP, LR, SNP, SNH) */
  quantidadePorCard?: Partial<Record<FornecedorPosKey, number>>
  fornecedorSelecionado?: FornecedorPosKey
  clienteRegimeSelecionado?: ClienteRegimeKey
}

export function carregarEstadoMarkupPos(scenarioId?: string | null): MarkupPosSavedState | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null
    const key = getNamespacedKey('markup_pos', scenarioId)
    let raw = window.localStorage.getItem(key)

    // Se chave namespaced vazia, tenta migrar da chave legada global
    if (!raw && (!scenarioId || scenarioId === 'default')) {
      raw = window.localStorage.getItem(STORAGE_KEY_MARKUP_POS)
      if (raw) {
        window.localStorage.setItem(key, raw)
      }
    }

    if (!raw) return null
    return JSON.parse(raw) as MarkupPosSavedState
  } catch {
    return null
  }
}

export function salvarEstadoMarkupPos(
  estado: MarkupPosSavedState,
  scenarioId?: string | null,
): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return
    const key = getNamespacedKey('markup_pos', scenarioId)
    const str = JSON.stringify(estado)
    window.localStorage.setItem(key, str)
    // Mantém retrocompatibilidade apenas para testes/legado quando sem cenário ativo
    if (!scenarioId || scenarioId === 'default') {
      window.localStorage.setItem(STORAGE_KEY_MARKUP_POS, str)
    }
  } catch {
    // ignorar falha de localStorage
  }
}
