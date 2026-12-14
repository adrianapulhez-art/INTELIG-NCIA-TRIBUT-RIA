import React, { useMemo, useState } from 'react'
import {
  FileSpreadsheet,
  Info,
  CheckCircle2,
  ChevronDown,
  Layers,
} from 'lucide-react'
import {
  Collapsible,
  CollapsibleContent,
} from '@/components/ui/collapsible'
import { formatBRL, formatNumberBR, formatPercentBR } from '@/lib/taxCalculations'
import { calcularPresuncaoDoisEstagios, LIMITE_TRIMESTRAL_DEFAULT, ACRESCIMO_DEFAULT } from '@/lib/presuncaoDoisEstagios'

export interface DreColumnValues {
  grossRevenue: number
  icmsOrIss: number
  pis: number
  cofins: number
  netRevenue: number
  cmv: number
  grossProfit: number
  operatingExpenses: number
  irpj: number
  irpjAdditional: number
  csll: number
  netProfit: number
  netMargin: number
}

export interface RegimeDreComparativeData {
  hasValidData: boolean
  unit: DreColumnValues
  consolidated: DreColumnValues
}

export interface PresuncaoDoisEstagiosComparativo {
  limiteTrimestral: number
  acrescimoPercent: number
}

export interface DreRegimeComparativeProps {
  regimeKey: 'presumido' | 'real' | 'simples'
  presuncaoDoisEstagios?: PresuncaoDoisEstagiosComparativo
  markupProducts: any[]
  purchasesItems: any[]
  getPurchaseItemUnitNetCost: (itemId: string) => number
  icmsRate: number
  customTaxesMarkup: any[]
  dvRate: number
  simplesEffectiveRate: number
  desiredLiquidRevenueByRegime: any
  calculatedPurchases: any
  totalGlobalOperatingExpenses: number
  totalGlobalOperatingRevenues: number
  directPayexp: never
  directPayrollExpenses: number
  patronalCharges: number
  presumidoActivity: string
  realActivity: string
  presumidoIssRate: number
  realIssRate: number
  realAdditions: number
  realExclusions: number
  regimeQuantity: number
  unitSalePrice?: number
}

const REGIME_META: Record<string, { label: string; color: string }> = {
  presumido: { label: 'Lucro Presumido', color: 'amber' },
  real: { label: 'Lucro Real', color: 'rose' },
  simples: { label: 'Simples Nacional', color: 'emerald' },
}

/**
 * Motor canônico comparativo unificado — apura a DRE comparativa (Preço Líquido Desejado
 * vs. Custo + Margem) de UM regime por vez. Consumido por DrePresumidoPage, DreRealPage
 * e DreSimplesPage.
 */
export function computeDreComparativeForRegime(input: DreRegimeComparativeProps): RegimeDreComparativeData {
  const {
    regimeKey,
    presuncaoDoisEstagios,
    markupProducts,
    purchasesItems,
    getPurchaseItemUnitNetCost,
    icmsRate,
    customTaxes,