/**
 * Motor comparativo da DRE por regime (Lucro Presumido · Lucro Real · Simples Nacional).
 *
 * Reconstruído a partir do contrato dos testes de ouro
 * (DreRegimeComparativeSection.test.ts — 7 testes, valores chancelados pela Adri):
 * - Saída: { quantity, regimeName, costMargin, liquid }, cada modo com
 *   { unit, consolidated, hasValidData, invalidReason }.
 * - Unitário = soma dos unitários apurados item a item por produto (regra canônica
 *   v0.0.136 — NUNCA média consolidado ÷ quantidade).
 * - Consolidado = Σ(unitário do produto × quantidade do produto), arredondado item a item.
 * - Preços vêm do motor canônico da Markup (salePriceLiquidByRegime / salePriceCostMarginByRegime).
 * - Simples Nacional: guia única DAS, sem PIS/COFINS e sem encargos patronais (CPP dentro do DAS).
 *
 * LC 224/2025 (art. 1º, §4º, VII e §5º + IN RFB 2.306/2026): quando a página informar
 * `presuncaoDoisEstagios`, o ramo do Lucro Presumido apura IRPJ/CSLL pelo motor de dois
 * estágios de src/lib/presuncaoDoisEstagios.ts (presunção normal até o limite trimestral,
 * presunção majorada no excedente). Com os campos vazios (null), o comportamento atual
 * (presunção fixa) permanece exatamente igual — regra Adri.
 */

import { calcularPresuncaoDoisEstagios } from '@/lib/presuncaoDoisEstagios'
import type { DesiredLiquidRevenueByRegime } from '@/contexts/TaxContext'
import type { MarkupProductItem, PurchaseItem, TaxRegime } from '@/contexts/TaxContext'

export type DreComparativeRegimeKey = 'presumido' | 'real' | 'simples'

/** LC 224/2025 — campos da página; null = campo vazio = default legal (limite 1.250.000 · acréscimo 10%) */
export interface PresuncaoDoisEstagiosComparativo {
  limiteTrimestral: number | null
  acrescimoPercent: number | null
}

/** Uma coluna (unitária ou consolidada) da DRE comparativa */
export interface DreColumnValues {
  grossRevenue: number
  icmsOrIss: number
  pis: number
  cofins: number
  dasTotal: number
  netRevenue: number
  cmv: number
  grossProfit: number
  operatingExpenses: number
  patronalCharges: number
  operatingRevenues: number
  lair: number
  irpjBase: number
  irpj: number
  irpjAdditional: number
  csllBase: number
  csll: number
  netProfit: number
  netMargin: number
  taxesTotal: number
}

export interface RegimeDreComparativeModeResult {
  unit: DreColumnValues
  consolidated: DreColumnValues
  hasValidData: boolean
  invalidReason?: string
}

export interface RegimeDreComparativeData {
  regimeKey: DreComparativeRegimeKey
  regimeName: string
  quantity: number
  costMargin: RegimeDreComparativeModeResult
  liquid: RegimeDreComparativeModeResult
}

export interface DreRegimeComparativeProps {
  regimeKey: DreComparativeRegimeKey
  markupProducts: MarkupProductItem[]
  purchasesItems?: PurchaseItem[]
  icmsRate?: number
  /** Impostos manuais do contador — CustomTaxItem (campo `rate` em %); a UI nunca o popula como `{ percent }` */
  customTaxesMarkup?: { percent?: number; rate?: number }[]
  dvRate?: number
  simplesEffectiveRate?: number
  calculatedPurchases?: {
    unitCostPresumidoEffective?: number
    unitCostRealEffective?: number
    unitCostSimplesEffective?: number
    cmvPresumido?: number
    cmvReal?: number
    cmvSimples?: number
  }
  totalGlobalOperatingExpenses?: number
  totalGlobalOperatingRevenues?: number
  directPayrollExpenses?: number
  patronalCharges?: number
  presumidoActivity?: string
  realActivity?: string
  presumidoIssRate?: number
  realIssRate?: number
  realAdditions?: number
  realExclusions?: number
  /** Custo líquido unitário de um item do Card 03 Compras (usado como fallback de custo por item) */
  getPurchaseItemUnitNetCost?: (item: PurchaseItem, targetRegime?: TaxRegime) => number
  regimeQuantity?: number
  /** LC 224/2025 — só aplicado no ramo do Lucro Presumido quando ao menos um campo veio preenchido */
  presuncaoDoisEstagios?: PresuncaoDoisEstagiosComparativo
  /** Receita líquida desejada por regime (alimenta o fallback da Markup modo líquido) */
  desiredLiquidRevenueByRegime?: DesiredLiquidRevenueByRegime
}

const round2 = (v: number): number => Math.round((v + Number.EPSILON) * 100) / 100

const REGIME_NAME: Record<DreComparativeRegimeKey, string> = {
  presumido: 'Lucro Presumido',
  real: 'Lucro Real',
  simples: 'Simples Nacional',
}

const zeroColumn = (): DreColumnValues => ({
  grossRevenue: 0,
  icmsOrIss: 0,
  pis: 0,
  cofins: 0,
  dasTotal: 0,
  netRevenue: 0,
  cmv: 0,
  grossProfit: 0,
  operatingExpenses: 0,
  patronalCharges: 0,
  operatingRevenues: 0,
  lair: 0,
  irpjBase: 0,
  irpj: 0,
  irpjAdditional: 0,
  csllBase: 0,
  csll: 0,
  netProfit: 0,
  netMargin: 0,
  taxesTotal: 0,
})

interface AcumuladorLinha {
  gross: number
  icms: number
  pis: number
  cofins: number
  das: number
  netRevenue: number
  cmv: number
  grossProfit: number
}

const acumuladorZero = (): AcumuladorLinha => ({
  gross: 0,
  icms: 0,
  pis: 0,
  cofins: 0,
  das: 0,
  netRevenue: 0,
  cmv: 0,
  grossProfit: 0,
})

export function computeDreComparativeForRegime(
  input: DreRegimeComparativeProps,
): RegimeDreComparativeData {
  const regimeKey = input.regimeKey
  const products = input.markupProducts ?? []
  const icmsRate = input.icmsRate ?? 0
  const dvRate = input.dvRate ?? 0
  const simplesEffectiveRate = input.simplesEffectiveRate ?? 0
  const customTaxes = input.customTaxesMarkup ?? []
  const purchases = input.calculatedPurchases ?? {}

  const activity =
    regimeKey === 'real'
      ? (input.realActivity ?? 'comercio')
      : (input.presumidoActivity ?? 'comercio')
  const issRate = regimeKey === 'real' ? (input.realIssRate ?? 0) : (input.presumidoIssRate ?? 0)
  const isServico = activity === 'servico'
  const salesTaxPct = regimeKey === 'simples' ? 0 : isServico ? issRate : icmsRate

  // PIS/COFINS cumulativos (Presumido) e não cumulativos (Real), sempre sobre base sem ICMS/ISS
  const pisPct = regimeKey === 'presumido' ? 0.65 : regimeKey === 'real' ? 1.65 : 0
  const cofinsPct = regimeKey === 'presumido' ? 3.0 : regimeKey === 'real' ? 7.6 : 0
  const dasPct = regimeKey === 'simples' ? simplesEffectiveRate : 0

  // Presunções normais — comércio/indústria: IRPJ 8% e CSLL 12%; serviços: 32%/32%
  const presIrpjPct = isServico ? 32 : 8
  const presCsllPct = isServico ? 32 : 12

  const customFactor = customTaxes.reduce(
    (acc, t) => acc * (1 - (t?.rate ?? t?.percent ?? 0) / 100),
    1,
  )

  // Custo efetivo do Card 03 Compras — só usado como fallback quando o produto não tem custo próprio
  const custoEfetivoGlobal =
    regimeKey === 'presumido'
      ? (purchases.unitCostPresumidoEffective ?? 0)
      : regimeKey === 'real'
        ? (purchases.unitCostRealEffective ?? 0)
        : (purchases.unitCostSimplesEffective ?? 0)

  // Encargos patronais: no Simples o CPP já está dentro do DAS (regra chancelada)
  const patronalEfetivo = regimeKey === 'simples' ? 0 : (input.patronalCharges ?? 0)
  const globalExp =
    (input.totalGlobalOperatingExpenses ?? 0) + (input.directPayrollExpenses ?? 0) + patronalEfetivo
  const revGlobal = input.totalGlobalOperatingRevenues ?? 0

  // Quantidade do regime = soma item a item (nunca o regimeQuantity legado quando há produtos)
  const quantity =
    products.length > 0
      ? products.reduce(
          (s, p) => s + Math.max(0, p.quantityByRegime?.[regimeKey] ?? p.quantity ?? 0),
          0,
        )
      : (input.regimeQuantity ?? 0)

  // Dois estágios da LC 224/2025 — ativo só quando ao menos um campo veio preenchido
  const doisEstagios = input.presuncaoDoisEstagios
  const doisEstagiosAtivo =
    regimeKey === 'presumido' &&
    !!doisEstagios &&
    (doisEstagios.limiteTrimestral != null || doisEstagios.acrescimoPercent != null)

  /** Preço de fallback quando o produto não passou pelo motor canônico da Markup */
  const fallbackPrice = (p: MarkupProductItem, mode: 'costMargin' | 'liquid'): number => {
    const ratePct = regimeKey === 'simples' ? simplesEffectiveRate : salesTaxPct
    const pisCofinsFactor = regimeKey === 'simples' ? 1 : 1 - (pisPct + cofinsPct) / 100
    const divisor = (1 - ratePct / 100) * pisCofinsFactor * (1 - dvRate / 100) * customFactor
    if (!(divisor > 0)) return 0
    const cost = p.cost ?? 0
    if (mode === 'liquid') {
      const desired = p.desiredNetRevenueByRegime?.[regimeKey] ?? p.desiredNetRevenue ?? 0
      return Math.max(desired / divisor, divisor > 0 ? cost / divisor : 0)
    }
    const margin = p.marginByRegime?.[regimeKey] ?? p.margin ?? 0
    return cost / (divisor * (1 - margin / 100))
  }

  const buildMode = (mode: 'costMargin' | 'liquid'): RegimeDreComparativeModeResult => {
    const unitAcc = acumuladorZero()
    const consAcc = acumuladorZero()
    let totalGrossUnit = 0

    for (const p of products) {
      const q = Math.max(0, p.quantityByRegime?.[regimeKey] ?? p.quantity ?? 0)
      const priceMap =
        mode === 'costMargin' ? p.salePriceCostMarginByRegime : p.salePriceLiquidByRegime
      const rawPrice = priceMap?.[regimeKey] ?? fallbackPrice(p, mode)
      const grossU = round2(Math.max(0, rawPrice ?? 0))
      const icmsU = round2((grossU * salesTaxPct) / 100)
      const basePisCofinsU = Math.max(0, grossU - icmsU)
      const pisU = regimeKey === 'simples' ? 0 : round2((basePisCofinsU * pisPct) / 100)
      const cofinsU = regimeKey === 'simples' ? 0 : round2((basePisCofinsU * cofinsPct) / 100)
      const dasU = regimeKey === 'simples' ? round2((grossU * dasPct) / 100) : 0
      const netRevU = round2(grossU - icmsU - pisU - cofinsU - dasU)
      const cmvU = round2((p.cost ?? 0) || custoEfetivoGlobal)
      const gpU = round2(netRevU - cmvU)

      unitAcc.gross += grossU
      unitAcc.icms += icmsU
      unitAcc.pis += pisU
      unitAcc.cofins += cofinsU
      unitAcc.das += dasU
      unitAcc.netRevenue += netRevU
      unitAcc.cmv += cmvU
      unitAcc.grossProfit += gpU
      totalGrossUnit += grossU

      if (q > 0) {
        consAcc.gross += round2(grossU * q)
        consAcc.icms += round2(icmsU * q)
        consAcc.pis += round2(pisU * q)
        consAcc.cofins += round2(cofinsU * q)
        consAcc.das += round2(dasU * q)
        consAcc.netRevenue += round2(netRevU * q)
        consAcc.cmv += round2(cmvU * q)
        consAcc.grossProfit += round2(gpU * q)
      }
    }

    const hasValidData = products.length > 0 && totalGrossUnit > 0
    if (!hasValidData) {
      const temOrigemDeDados =
        products.length > 0 ||
        (purchases.cmvPresumido ?? 0) + (purchases.cmvReal ?? 0) + (purchases.cmvSimples ?? 0) > 0
      const motivoSemProdutos = temOrigemDeDados
        ? 'Nenhum produto com valores apurados para este regime no Markup.'
        : 'Cadastre produtos no Markup para apurar a DRE deste regime.'
      return {
        unit: zeroColumn(),
        consolidated: zeroColumn(),
        hasValidData: false,
        invalidReason:
          products.length === 0
            ? motivoSemProdutos
            : mode === 'costMargin'
              ? 'Custo unitário da mercadoria ou margem não informados para este regime no Markup.'
              : 'Meta do Preço Líquido Desejado não preenchida para este regime no Markup.',
      }
    }

    // Unitários: soma item a item (regra canônica v0.0.136)
    const unitGross = round2(unitAcc.gross)
    const unitIcms = round2(unitAcc.icms)
    const unitPis = round2(unitAcc.pis)
    const unitCofins = round2(unitAcc.cofins)
    const unitDas = round2(unitAcc.das)
    const unitNetRevenue = round2(unitAcc.netRevenue)
    const unitCmv = round2(unitAcc.cmv)
    const unitGrossProfit = round2(unitAcc.grossProfit)

    // Consolidados: Σ(unitário × quantidade) item a item
    const consGross = round2(consAcc.gross)
    const consIcms = round2(consAcc.icms)
    const consPis = round2(consAcc.pis)
    const consCofins = round2(consAcc.cofins)
    const consDas = round2(consAcc.das)
    const consNetRevenue = round2(consAcc.netRevenue)
    const consCmv = round2(consAcc.cmv)
    const consGrossProfit = round2(consAcc.grossProfit)

    // Despesas globais + folha + encargos — unitário dividido pela quantidade do regime
    const unitOpex = quantity > 0 ? globalExp / quantity : 0
    const unitRev = quantity > 0 ? revGlobal / quantity : 0

    const consLair = round2(consGrossProfit - globalExp + revGlobal)
    const unitLair = round2(unitGrossProfit - unitOpex + unitRev)

    // IRPJ / CSLL — apurados sobre o consolidado (a DRE do regime é do período)
    let irpjBase = 0
    let irpj = 0
    let irpjAdd = 0
    let csllBase = 0
    let csll = 0

    if (regimeKey === 'presumido') {
      if (doisEstagiosAtivo && doisEstagios) {
        // LC 224/2025 — motor de dois estágios (presunção normal até o limite, majorada no excedente)
        const motor = calcularPresuncaoDoisEstagios({
          receitaBrutaTrimestral: consGross,
          limiteTrimestral: doisEstagios.limiteTrimestral ?? undefined,
          acrescimoPercent: doisEstagios.acrescimoPercent ?? undefined,
          presuncaoIrpjPercent: presIrpjPct,
          presuncaoCsllPercent: presCsllPct,
        })
        irpjBase = motor.baseTotalIrpj
        irpj = motor.irpjBasico
        irpjAdd = motor.irpjAdicional
        csllBase = motor.baseTotalCsll
        csll = motor.csll
      } else {
        irpjBase = round2((consGross * presIrpjPct) / 100)
        irpj = round2(irpjBase * 0.15)
        irpjAdd = round2(Math.max(0, irpjBase - 60000) * 0.1)
        csllBase = round2((consGross * presCsllPct) / 100)
        csll = round2(csllBase * 0.09)
      }
    } else if (regimeKey === 'real') {
      // Lucro Real: IRPJ/CSLL sobre o lucro contábil (LAIR) ajustado por adições/exclusões
      const baseLucro = Math.max(
        0,
        consLair + (input.realAdditions ?? 0) - (input.realExclusions ?? 0),
      )
      irpjBase = round2(baseLucro)
      irpj = round2(baseLucro * 0.15)
      irpjAdd = round2(Math.max(0, baseLucro - 60000) * 0.1)
      csllBase = round2(baseLucro)
      csll = round2(csllBase * 0.09)
    }
    // Simples Nacional: IRPJ/CSLL dentro do DAS — zerados

    const consTaxesTotal = round2(consIcms + consPis + consCofins + consDas + irpj + irpjAdd + csll)
    const unitTaxesTotal = round2(
      unitIcms +
        unitPis +
        unitCofins +
        unitDas +
        (consTaxesTotal - consIcms - consPis - consCofins - consDas),
    )

    const consNetProfit = round2(consLair - irpj - irpjAdd - csll)
    const unitNetProfit = round2(unitLair - (irpj + irpjAdd + csll) / (quantity || 1))

    const buildColumn = (
      u: {
        gross: number
        icms: number
        pis: number
        cofins: number
        das: number
        netRevenue: number
        cmv: number
        grossProfit: number
        opex: number
        rev: number
        lair: number
        irpjBase: number
        irpj: number
        irpjAdd: number
        csllBase: number
        csll: number
        netProfit: number
        taxesTotal: number
      },
      isUnit: boolean,
    ): DreColumnValues => ({
      grossRevenue: u.gross,
      icmsOrIss: u.icms,
      pis: u.pis,
      cofins: u.cofins,
      dasTotal: u.das,
      netRevenue: u.netRevenue,
      cmv: u.cmv,
      grossProfit: u.grossProfit,
      operatingExpenses: u.opex,
      patronalCharges: isUnit ? round2(patronalEfetivo / (quantity || 1)) : round2(patronalEfetivo),
      operatingRevenues: u.rev,
      lair: u.lair,
      irpjBase: u.irpjBase,
      irpj: u.irpj,
      irpjAdditional: u.irpjAdd,
      csllBase: u.csllBase,
      csll: u.csll,
      netProfit: u.netProfit,
      netMargin: u.gross > 0 ? round2((u.netProfit / u.gross) * 100) : 0,
      taxesTotal: u.taxesTotal,
    })

    const unitCol = buildColumn(
      {
        gross: unitGross,
        icms: unitIcms,
        pis: unitPis,
        cofins: unitCofins,
        das: unitDas,
        netRevenue: unitNetRevenue,
        cmv: unitCmv,
        grossProfit: unitGrossProfit,
        opex: round2(unitOpex),
        rev: round2(unitRev),
        lair: unitLair,
        irpjBase: round2(irpjBase / (quantity || 1)),
        irpj: round2(irpj / (quantity || 1)),
        irpjAdd: round2(irpjAdd / (quantity || 1)),
        csllBase: round2(csllBase / (quantity || 1)),
        csll: round2(csll / (quantity || 1)),
        netProfit: unitNetProfit,
        taxesTotal: unitTaxesTotal,
      },
      true,
    )

    const consCol = buildColumn(
      {
        gross: consGross,
        icms: consIcms,
        pis: consPis,
        cofins: consCofins,
        das: consDas,
        netRevenue: consNetRevenue,
        cmv: consCmv,
        grossProfit: consGrossProfit,
        opex: round2(globalExp),
        rev: round2(revGlobal),
        lair: consLair,
        irpjBase,
        irpj,
        irpjAdd,
        csllBase,
        csll,
        netProfit: consNetProfit,
        taxesTotal: consTaxesTotal,
      },
      false,
    )

    return { unit: unitCol, consolidated: consCol, hasValidData: true }
  }

  return {
    regimeKey,
    regimeName: REGIME_NAME[regimeKey],
    quantity,
    costMargin: buildMode('costMargin'),
    liquid: buildMode('liquid'),
  }
}
