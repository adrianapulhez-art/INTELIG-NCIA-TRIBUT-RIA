import React, { useState } from 'react'
import { DemoLayout } from '@/components/demo/DemoLayout'
import { useTaxContext, ActivityType } from '@/contexts/TaxContext'
import { useNavigate } from 'react-router-dom'
import { Calculator, Link as LinkIcon, CheckCircle2, ArrowLeft, ArrowRight } from 'lucide-react'
import { formatBRL, formatNumberBR, formatPercentBR, parseBRNumber } from '@/lib/taxCalculations'
import { calculatePayroll } from '@/lib/payrollCalculations'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ScenarioManagerBar } from '@/components/demo/ScenarioManagerBar'
import { ExportReportButtons } from '@/components/demo/ExportReportButtons'
import { exportDreToPdf, exportDreToExcel } from '@/lib/exportReports'
import { CmvDetailedBreakdown } from '@/components/demo/CmvDetailedBreakdown'
import { PageHero } from '@/components/demo/PageHero'
import { Badge } from '@/components/ui/badge'
import { RegimeSideBySideDreTables } from '@/components/demo/RegimeSideBySideDreTables'
import { computeDreComparativeForRegime } from '@/components/demo/DreRegimeComparativeSection'
import { MoneyInput } from '@/components/demo/MoneyInput'
import {
  calcularPresuncaoDoisEstagios,
  parseCampoDoisEstagios,
  LIMITE_TRIMESTRAL_DEFAULT,
  ACRESCIMO_DEFAULT,
} from '@/lib/presuncaoDoisEstagios'

export default function DrePresumidoPage() {
  const navigate = useNavigate()
  const {
    regime,
    setRegime,
    simulatedSalePrice,
    totalConsolidatedRevenue,
    totalConsolidatedQuantity,
    totalConsolidatedCost,
    markupProducts,
    calculatedPurchases,
    initialInventory,
    finalInventory,
    icmsRateMarkup,
    presumidoActivity,
    setPresumidoActivity,
    presumidoIssRate,
    setPresumidoIssRate,
    presumidoQuantitySold,
    setPresumidoQuantitySold,
    presumidoExpenses,
    addPresumidoExpense,
    updatePresumidoExpense,
    removePresumidoExpense,
    isPresumidoSimulated,
    simulatePresumido,
    payrollSalaries,
    setPayrollSalaries,
    payrollProLabore,
    setPayrollProLabore,
    payrollInssRate,
    setPayrollInssRate,
    payrollRatRate,
    setPayrollRatRate,
    payrollTerceirosRate,
    setPayrollTerceirosRate,
    stSubsystem,
    interstateSubsystem,
    purchasesItems,
    getPurchaseItemUnitNetCost,
    customTaxesMarkup,
    totalVariableExpenseRate,
    desiredLiquidRevenueByRegime,
  } = useTaxContext()

  const { totalPurchasesQuantity } = useTaxContext()

  // LC 224/2025 — presunção do IRPJ/CSLL em dois estágios
  // Regra Adri: campos nascem VAZIOS/zerados — nada pré-preenchido; motor só roda com input.
  const [limiteDoisEstagios, setLimiteDoisEstagios] = useState<number | undefined>(undefined)
  const [acrescimoDoisEstagios, setAcrescimoDoisEstagios] = useState<number | undefined>(undefined)

  // Força o regime global da própria tela ao montar/trocar
  React.useEffect(() => {
    if (regime !== 'presumido') {
      setRegime('presumido')
    }
  }, [regime, setRegime])

  // QUANTIDADE VENDIDA AUTOMÁTICA (linkada diretamente com Markup e Compras):
  // Prioriza a quantidade definida nos produtos do Markup (totalConsolidatedQuantity);
  // se não houver produtos com quantidade no Markup, recorre ao total de compras ou fallback 0.
  const automaticQuantity =
    totalConsolidatedQuantity > 0
      ? totalConsolidatedQuantity
      : (totalPurchasesQuantity || 0) > 0
        ? totalPurchasesQuantity || 0
        : 0

  // Se o contexto possuir uma quantidade manual legada de presumidoQuantitySold diferente,
  // mantemos sincronizado silenciosamente com a automática para garantir reatividade
  React.useEffect(() => {
    if (automaticQuantity > 0 && presumidoQuantitySold !== automaticQuantity) {
      setPresumidoQuantitySold(automaticQuantity)
    }
  }, [automaticQuantity, presumidoQuantitySold, setPresumidoQuantitySold])

  // Identificação da origem da quantidade para exibição transparente
  const countMarkupProductsWithQty = markupProducts.filter((p) => (p.quantity || 0) > 0).length
  const quantitySourceLabel =
    totalConsolidatedQuantity > 0
      ? countMarkupProductsWithQty > 1
        ? `via Markup · ${countMarkupProductsWithQty} produtos`
        : 'via Markup'
      : (totalPurchasesQuantity || 0) > 0
        ? 'via Compras'
        : 'sem quantidade cadastrada'

  // RECEITA BRUTA:
  // Quantidade efetiva vendida
  const effectiveQuantity = automaticQuantity
  const qty = effectiveQuantity

  // RECEITA BRUTA E CMV:
  const hasConsolidated = totalConsolidatedRevenue > 0
  const isAutoInventory = calculatedPurchases.autoInventoryDeductionActive
  const effectiveSoldQtyForCmv = isAutoInventory
    ? Math.min(qty, calculatedPurchases.totalAvailableUnits)
    : qty

  const baseProductGross = hasConsolidated
    ? totalConsolidatedRevenue
    : Math.round((simulatedSalePrice || 0) * (qty > 0 ? qty : 0) * 100) / 100

  const totalGross = Math.round(baseProductGross * 100) / 100
  const activeGrossRevenue = totalGross
  const totalEffectiveQty = qty > 0 ? qty : 0
  const unitGrossRevenue =
    totalEffectiveQty > 0
      ? Math.round((totalGross / totalEffectiveQty) * 100) / 100
      : simulatedSalePrice || 0

  const isMultiProduct =
    (purchasesItems && purchasesItems.length > 1) || (markupProducts && markupProducts.length > 1)

  const baseProductCmv =
    calculatedPurchases.cmvPresumido > 0
      ? calculatedPurchases.cmvPresumido
      : totalConsolidatedCost > 0
        ? totalConsolidatedCost
        : 0

  const consolidatedCMV = Math.round(baseProductCmv * 100) / 100
  const unitCMV = isMultiProduct
    ? null
    : effectiveSoldQtyForCmv > 0
      ? Math.round((consolidatedCMV / effectiveSoldQtyForCmv) * 100) / 100
      : calculatedPurchases.unitCostPresumidoEffective || 0

  // Atividade e alíquotas de presunção (Lei 9.249/95 art. 15 e 20)
  // Comércio e Indústria: IRPJ 8%, CSLL 12%
  const irpjPresumptionRate = 8.0
  const csllPresumptionRate = 12.0

  // Alíquotas fixas da legislação
  const icmsRate = icmsRateMarkup || 0
  const pisRate = 0.65
  const cofinsRate = 3.0
  const irpjRate = 15.0
  const irpjAdditionalRate = 10.0
  const irpjAdditionalLimit = 60000.0 // Trimestral (R$ 60.000,00)
  const csllRate = 9.0

  // CÁLCULO DE FOLHA E ENCARGOS PATRONAIS
  const payrollResult = calculatePayroll({
    payrollSalaries,
    proLabore: payrollProLabore,
    inssPatronalRate: payrollInssRate,
    ratRate: payrollRatRate,
    terceirosRate: payrollTerceirosRate,
  })

  // DESPESAS E RECEITAS OPERACIONAIS GLOBAIS (vindas do TaxContext)
  const { totalOperatingExpenses, totalOperatingRevenues } = useTaxContext()

  // Despesas com pessoal e encargos patronais (Folha + Pró-labore + Encargos Patronais)
  const totalLaborExpenses = payrollResult.totalLaborExpense
  // Outras despesas operacionais dinâmicas específicas locais cadastradas nesta aba
  const totalOtherExpenses = presumidoExpenses.reduce((acc, exp) => acc + (exp.value || 0), 0)
  // Total consolidado de Despesas Operacionais: Tabela específica + Folha/Encargos + Despesas locais da tela
  const totalAllOperatingExpenses = totalOperatingExpenses + totalOtherExpenses + totalLaborExpenses
  const totalAllOperatingRevenues = totalOperatingRevenues

  // Despesas operacionais totais líquidas deduzidas no resultado
  const totalExpenses = totalAllOperatingExpenses

  // CÁLCULOS UNITÁRIOS (PADRONIZADOS POR UNIDADE COM 2 CASAS DECIMAIS)
  // 1. Receita bruta unitária
  const unitGross = unitGrossRevenue
  // 2. Tributo estadual unitário (ICMS)
  const unitMunicipalStateTax = Math.round(((unitGross * icmsRate) / 100) * 100) / 100
  // 3. Base PIS/COFINS unitária (tese do século exclui ICMS)
  const unitPisCofinsBase = Math.round(Math.max(0, unitGross - unitMunicipalStateTax) * 100) / 100
  // 4. PIS unitário
  const unitPis = Math.round(((unitPisCofinsBase * pisRate) / 100) * 100) / 100
  // 5. COFINS unitário
  const unitCofins = Math.round(((unitPisCofinsBase * cofinsRate) / 100) * 100) / 100
  // 6. Receita líquida unitária
  const unitNetRevenue =
    Math.round((unitGross - unitMunicipalStateTax - unitPis - unitCofins) * 100) / 100
  // 7. CMV unitário
  const unitCmvVal = unitCMV
  // 8. Lucro bruto unitário
  const unitGrossProfit =
    unitCmvVal !== null ? Math.round((unitNetRevenue - unitCmvVal) * 100) / 100 : null

  // 9. Despesas operacionais unitárias (se qtd > 0)
  const unitOperatingExpenses =
    qty > 0 ? Math.round((totalAllOperatingExpenses / qty) * 100) / 100 : 0
  const unitOperatingRevenues =
    qty > 0 ? Math.round((totalAllOperatingRevenues / qty) * 100) / 100 : 0
  // 10. Lucro antes do IR (LAIR) unitário = Lucro Bruto − Despesas Op. + Receitas Op.
  const unitResultBeforeTax =
    unitGrossProfit !== null
      ? Math.round((unitGrossProfit - unitOperatingExpenses + unitOperatingRevenues) * 100) / 100
      : null

  // SALVAGUARDAS MULTI-PRODUTO: Em cenários multi-produto, grandezas unitárias NÃO devem expressar
  // médias matemáticas enganosas entre mercadorias com custos/preços distintos.
  const displayUnitGross = isMultiProduct ? null : unitGross
  const displayUnitMunicipalStateTax = isMultiProduct ? null : unitMunicipalStateTax
  const displayUnitDifal = isMultiProduct
    ? null
    : qty > 0
      ? (totalGross *
          Math.max(
            0,
            18 -
              (interstateSubsystem.originUf === 'SP' &&
              ['RJ', 'MG', 'RS', 'SC', 'PR'].includes(interstateSubsystem.destinationUf)
                ? 12
                : 7),
          )) /
        100 /
        qty
      : 0
  const displayUnitSt = isMultiProduct
    ? null
    : qty > 0
      ? (totalGross * (1 + (stSubsystem.mvaPercent || 0) / 100) * 0.18 - totalGross * 0.12) / qty
      : 0
  const displayUnitPisCofinsBase = isMultiProduct ? null : unitPisCofinsBase
  const displayUnitPis = isMultiProduct ? null : unitPis
  const displayUnitCofins = isMultiProduct ? null : unitCofins
  const displayUnitNetRevenue = isMultiProduct ? null : unitNetRevenue
  const displayUnitCmv = isMultiProduct ? null : unitCmvVal
  const displayUnitGrossProfit = isMultiProduct ? null : unitGrossProfit
  const displayUnitOperatingExpenses = isMultiProduct
    ? null
    : qty > 0
      ? totalOperatingExpenses / qty
      : 0
  const displayUnitPayrollSalaries = isMultiProduct ? null : qty > 0 ? payrollSalaries / qty : 0
  const displayUnitPayrollProLabore = isMultiProduct ? null : qty > 0 ? payrollProLabore / qty : 0
  const displayUnitPatronalCharges = isMultiProduct
    ? null
    : qty > 0
      ? payrollResult.patronalChargesTotal / qty
      : 0
  const displayUnitOtherExpenses = isMultiProduct ? null : qty > 0 ? totalOtherExpenses / qty : 0
  const displayUnitOperatingRevenues = isMultiProduct ? null : unitOperatingRevenues
  const displayUnitResultBeforeTax = isMultiProduct ? null : unitResultBeforeTax

  // CÁLCULOS TOTAIS:
  // totalGross já definido estritamente pela soma consolidada sem multiplicação por média unitária

  const totalMunicipalStateTax = Math.round(unitMunicipalStateTax * (qty > 0 ? qty : 0) * 100) / 100
  const totalPisCofinsBase = Math.round(unitPisCofinsBase * (qty > 0 ? qty : 0) * 100) / 100
  const totalPis = Math.round(unitPis * (qty > 0 ? qty : 0) * 100) / 100
  const totalCofins = Math.round(unitCofins * (qty > 0 ? qty : 0) * 100) / 100
  const totalNetRevenue = Math.round(unitNetRevenue * (qty > 0 ? qty : 0) * 100) / 100

  const isQuantityExceeded =
    isAutoInventory &&
    calculatedPurchases.totalAvailableUnits > 0 &&
    qty > calculatedPurchases.totalAvailableUnits
  const totalCmv = consolidatedCMV
  const totalGrossProfit = Math.round((totalNetRevenue - totalCmv) * 100) / 100
  // Estrutura solicitada pelo usuário: Lucro bruto (-) Despesas operacionais (+) Receitas operacionais (=) Lucro antes do imposto de renda (LAIR)
  const totalResultBeforeTax =
    Math.round((totalGrossProfit - totalAllOperatingExpenses + totalAllOperatingRevenues) * 100) /
    100

  // LC 224/2025 — dois estágios: ativo SOMENTE quando limite e/ou acréscimo estão preenchidos.
  // Campo vazio = default legal (limite R$ 1.250.000,00/tri · acréscimo 10%).
  const parsedLimiteDoisEstagios = parseCampoDoisEstagios(limiteDoisEstagios)
  const parsedAcrescimoDoisEstagios = parseCampoDoisEstagios(acrescimoDoisEstagios)
  const doisEstagiosAtivo =
    parsedLimiteDoisEstagios !== null || parsedAcrescimoDoisEstagios !== null
  const limiteEfetivoDoisEstagios = parsedLimiteDoisEstagios ?? LIMITE_TRIMESTRAL_DEFAULT
  const acrescimoEfetivoDoisEstagios = parsedAcrescimoDoisEstagios ?? ACRESCIMO_DEFAULT

  // Motor puro de dois estágios (com campos vazios o resultado é idêntico ao de hoje)
  const presuncaoDoisEstagiosResultado =
    doisEstagiosAtivo && totalGross > 0
      ? calcularPresuncaoDoisEstagios({
          receitaBrutaTrimestral: totalGross,
          limiteTrimestral: limiteEfetivoDoisEstagios,
          acrescimoPercent: acrescimoEfetivoDoisEstagios,
          presuncaoIrpjPercent: irpjPresumptionRate,
          presuncaoCsllPercent: csllPresumptionRate,
        })
      : null

  // Config repassada ao ramo presumido do motor comparativo
  const presuncaoDoisEstagiosConfig = presuncaoDoisEstagiosResultado
    ? {
        limiteTrimestral: limiteEfetivoDoisEstagios,
        acrescimoPercent: acrescimoEfetivoDoisEstagios,
      }
    : undefined

  // Base presumida IRPJ e CSLL (calculada sobre a Receita Bruta Total)
  const totalIrpjBase = presuncaoDoisEstagiosResultado
    ? presuncaoDoisEstagiosResultado.baseTotalIrpj
    : (totalGross * irpjPresumptionRate) / 100
  const totalCsllBase = presuncaoDoisEstagiosResultado
    ? presuncaoDoisEstagiosResultado.baseTotalCsll
    : (totalGross * csllPresumptionRate) / 100

  // IRPJ Total: 15% sobre a base presumida
  const totalIrpj = presuncaoDoisEstagiosResultado
    ? presuncaoDoisEstagiosResultado.irpjBasico
    : (totalIrpjBase * irpjRate) / 100
  // Adicional IRPJ: 10% sobre o que exceder R$ 60.000 da base presumida
  const totalIrpjExcess = Math.max(0, totalIrpjBase - irpjAdditionalLimit)
  const totalIrpjAdditional = presuncaoDoisEstagiosResultado
    ? presuncaoDoisEstagiosResultado.irpjAdicional
    : (totalIrpjExcess * irpjAdditionalRate) / 100

  // CSLL Total: 9% sobre a base presumida
  const totalCsll = presuncaoDoisEstagiosResultado
    ? presuncaoDoisEstagiosResultado.csll
    : (totalCsllBase * csllRate) / 100

  // Lucro Líquido Total
  const totalNetProfit = totalResultBeforeTax - totalIrpj - totalIrpjAdditional - totalCsll

  // Lucro líquido unitário (quando há quantidade)
  const unitNetProfit = isMultiProduct ? null : qty > 0 ? totalNetProfit / qty : unitResultBeforeTax

  // Cards de resumo
  // Carga tributária total = Tributo Municipal/Estadual + PIS + COFINS + IRPJ + Adicional IRPJ + CSLL + Encargos Patronais (INSS/RAT/Terceiros)
  const totalTaxBurden =
    totalGross > 0
      ? totalMunicipalStateTax +
        totalPis +
        totalCofins +
        totalIrpj +
        totalIrpjAdditional +
        totalCsll +
        payrollResult.patronalChargesTotal
      : 0
  const netMargin = totalGross > 0 ? (totalNetProfit / totalGross) * 100 : 0

  // Motor Canônico Comparativo Unificado para Regime Presumido (2 DREs lado a lado)
  const presumidoDreData = React.useMemo(() => {
    return computeDreComparativeForRegime({
      regimeKey: 'presumido',
      presuncaoDoisEstagios: presuncaoDoisEstagiosConfig,
      markupProducts,
      purchasesItems,
      getPurchaseItemUnitNetCost,
      icmsRate: icmsRateMarkup || 0,
      customTaxesMarkup: customTaxesMarkup || [],
      dvRate: totalVariableExpenseRate || 0,
      simplesEffectiveRate: 0,
      desiredLiquidRevenueByRegime,
      calculatedPurchases,
      totalGlobalOperatingExpenses: totalOperatingExpenses,
      totalGlobalOperatingRevenues: totalOperatingRevenues,
      directPayrollExpenses: payrollSalaries + payrollProLabore,
      patronalCharges: payrollResult.patronalChargesTotal,
      presumidoActivity,
      realActivity: 'comercio',
      presumidoIssRate,
      realIssRate: 0,
      realAdditions: 0,
      realExclusions: 0,
      regimeQuantity: qty,
    })
  }, [
    presuncaoDoisEstagiosConfig,
    markupProducts,
    purchasesItems,
    getPurchaseItemUnitNetCost,
    icmsRateMarkup,
    customTaxesMarkup,
    totalVariableExpenseRate,
    desiredLiquidRevenueByRegime,
    calculatedPurchases,
    totalOperatingExpenses,
    totalOperatingRevenues,
    payrollSalaries,
    payrollProLabore,
    payrollResult.patronalChargesTotal,
    presumidoActivity,
    presumidoIssRate,
    qty,
  ])

  return (
    <DemoLayout currentTab="dre-presumido">
      <div className="space-y-6 max-w-5xl mx-auto">
        {/* Destaque Central Topo: Hero Banner estilo ADAPTA ONE */}
        <PageHero
          title="DRE — LUCRO PRESUMIDO"
          subtitle="PIS e COFINS calculados com a tese do século (ICMS excluído da base). Valores por unidade e conforme a quantidade informada."
          badge="LEI 9.249/95 · REGIME CUMULATIVO"
          icon={Calculator}
        />

        {/* Alerta de Quantidade Excedida (Baixa por quantidade) */}
        {isQuantityExceeded && (
          <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs font-mono text-amber-300 flex items-center gap-2.5 shadow-lg">
            <span className="text-base">⚠️</span>
            <span>
              Quantidade vendida ({qty} un.) excede o estoque disponível (
              {calculatedPurchases.totalAvailableUnits} unidades) — CMV limitado ao estoque
              existente.
            </span>
          </div>
        )}

        {/* Cabeçalho */}
        <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-7 shadow-sm space-y-6">
          <div className="flex items-center gap-3.5 pb-2 border-b border-slate-200">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-b from-[#f9e596]/40 to-[#e5b742]/30 border border-amber-300 flex items-center justify-center text-[#3b2405] shrink-0 shadow-xs">
              <Calculator className="w-5 h-5" />
            </div>
            <div className="border-l-4 border-amber-500 pl-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-[#261502] tracking-tight">
                  Demonstração do Resultado do Exercício
                </h2>
                <Badge
                  variant="outline"
                  className="text-[11px] font-mono border-amber-300 text-[#3b2405] bg-amber-50 px-2 py-0.5 inline-flex items-center gap-1.5 font-semibold shadow-xs"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-[#b87c14] animate-pulse" />
                  Sincronizado globalmente
                </Badge>
              </div>
              <p className="text-xs text-[#5c3e06] font-mono mt-0.5">
                Parâmetros setoriais, margens de presunção de IRPJ/CSLL e cálculo de folha patronal.
              </p>
            </div>
          </div>

          {/* Faixa de Destaque Ouro: Conectado às calculadoras */}
          <div className="p-3.5 rounded-xl bg-gradient-to-r from-amber-50/90 via-amber-100/40 to-amber-50/90 border border-amber-300/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-mono">
            <div className="flex items-center gap-2 text-[#261502] font-semibold">
              <LinkIcon className="w-4 h-4 text-[#b87c14]" />
              <span>
                Conectado às calculadoras — valores e quantidades importados automaticamente
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-[#3b2405]">
              <div>
                Quantidade:{' '}
                <strong className="text-[#261502]">
                  {qty} un. ({quantitySourceLabel})
                </strong>
              </div>
              <div>
                Receita Consolidada:{' '}
                <strong className="text-[#261502]">{formatBRL(activeGrossRevenue)}</strong>
              </div>
              <div>
                CMV Consolidado:{' '}
                <strong className="text-[#261502]">{formatBRL(consolidatedCMV)}</strong>
              </div>
            </div>
          </div>

          {/* Seletor de Atividade */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-900 uppercase font-mono">
              Selecione o setor de atividade
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(
                [
                  {
                    key: 'comercio',
                    title: 'Comércio',
                    subtitle: 'ICMS sobre a receita',
                  },
                  {
                    key: 'industria',
                    title: 'Indústria',
                    subtitle: 'ICMS sobre a receita',
                  },
                ] as const
              ).map((act) => {
                const isSelected = presumidoActivity === act.key
                return (
                  <button
                    key={act.key}
                    type="button"
                    onClick={() => setPresumidoActivity(act.key as ActivityType)}
                    className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-amber-50 border-2 border-amber-600 text-[#261502] shadow-xs'
                        : 'bg-white border-2 border-slate-300 text-slate-600 hover:border-amber-300 hover:bg-amber-50/40'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold font-mono uppercase text-[#261502]">
                        {act.title}
                      </span>
                      {isSelected && <CheckCircle2 className="w-4 h-4 text-[#b87c14]" />}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 font-mono">{act.subtitle}</p>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Quadro Informativo de 4 Grandezas: Receita (Unitária / Consolidada) e CMV (Unitário / Consolidado) */}
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between border-l-4 border-amber-500 pl-2.5">
              <span className="text-xs font-mono font-bold uppercase text-[#261502]">
                Resumo Operacional — Receita e CMV (Unitário vs. Consolidado)
              </span>
              <span className="text-[11px] text-[#5c3e06] font-mono font-semibold">
                · automático (via Markup e Compras · {qty} un.)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {/* 1. Receita Bruta Unitária */}
              <div className="space-y-1.5 p-3 rounded-2xl bg-slate-50 border border-slate-200">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700">Receita bruta unitária</label>
                  <span className="text-[10px] text-[#5c3e06] font-mono font-semibold">
                    · unitário (Markup)
                  </span>
                </div>
                <div className="h-11 px-3.5 rounded-xl bg-white border border-slate-300 flex items-center justify-between font-mono text-sm text-slate-900 shadow-xs">
                  <span className="text-slate-400 text-xs font-semibold">R$</span>
                  <span className="font-bold text-slate-900 text-base">
                    {isMultiProduct ? '—' : formatNumberBR(unitGrossRevenue)}
                  </span>
                </div>
                <p className="text-[10px] font-mono text-slate-500 px-1">
                  {isMultiProduct
                    ? 'Multi-itens (sem preço médio global)'
                    : 'Preço unitário de venda apurado'}
                </p>
              </div>

              {/* 2. Receita Bruta Consolidada */}
              <div className="space-y-1.5 p-3 rounded-2xl bg-slate-50 border border-slate-200">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700">
                    Receita bruta consolidada
                  </label>
                  <span className="text-[10px] text-[#5c3e06] font-mono font-semibold">
                    · consolidado ({qty} un.)
                  </span>
                </div>
                <div className="h-11 px-3.5 rounded-xl bg-white border border-slate-300 flex items-center justify-between font-mono text-sm text-slate-900 shadow-xs">
                  <span className="text-slate-400 text-xs font-semibold">R$</span>
                  <span className="font-black text-slate-900 text-base">
                    {formatNumberBR(activeGrossRevenue)}
                  </span>
                </div>
                <p
                  className="text-[10px] font-mono text-slate-500 px-1 truncate"
                  title={
                    isMultiProduct
                      ? 'Soma consolidada do faturamento dos itens'
                      : `${formatBRL(unitGrossRevenue)} × ${qty} un.`
                  }
                >
                  {isMultiProduct
                    ? 'Soma consolidada dos itens'
                    : `${formatBRL(unitGrossRevenue)} × ${qty} un.`}
                </p>
              </div>

              {/* 3. CMV Unitário */}
              <div className="space-y-1.5 p-3 rounded-2xl bg-slate-50 border border-slate-200">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700">CMV unitário</label>
                  <span className="text-[10px] text-[#5c3e06] font-mono font-semibold">
                    · unitário (Compras)
                  </span>
                </div>
                <div className="h-11 px-3.5 rounded-xl bg-white border border-slate-300 flex items-center justify-between font-mono text-sm text-slate-900 shadow-xs">
                  <span className="text-slate-400 text-xs font-semibold">R$</span>
                  <span className="font-bold text-slate-900 text-base">
                    {unitCMV !== null ? formatNumberBR(unitCMV) : '—'}
                  </span>
                </div>
                <p className="text-[10px] font-mono text-slate-500 px-1">
                  {isMultiProduct
                    ? 'Multi-itens (sem média global)'
                    : 'Custo líquido unitário apurado'}
                </p>
              </div>

              {/* 4. CMV Consolidado */}
              <div className="space-y-1.5 p-3 rounded-2xl bg-slate-50 border border-slate-200">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700">CMV consolidado</label>
                  <span className="text-[10px] text-[#5c3e06] font-mono font-semibold">
                    · consolidado ({effectiveSoldQtyForCmv} un.)
                  </span>
                </div>
                <div className="h-11 px-3.5 rounded-xl bg-white border border-slate-300 flex items-center justify-between font-mono text-sm text-slate-900 shadow-xs">
                  <span className="text-slate-400 text-xs font-semibold">R$</span>
                  <span className="font-black text-slate-900 text-base">
                    {formatNumberBR(consolidatedCMV)}
                  </span>
                </div>
                <p
                  className="text-[10px] font-mono text-slate-500 px-1 truncate"
                  title={
                    unitCMV !== null
                      ? `${formatBRL(unitCMV)} × ${effectiveSoldQtyForCmv} un.`
                      : 'Soma do resultado individual por item'
                  }
                >
                  {unitCMV !== null
                    ? `${formatBRL(unitCMV)} × ${effectiveSoldQtyForCmv} un.`
                    : 'Soma do resultado individual por item'}
                </p>
              </div>
            </div>
          </div>

          {/* Grid de Alíquotas do Regime (Bloqueadas com borda verde) */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-bold uppercase text-[#261502]">
                Parâmetros e Alíquotas Legais
              </span>
              <span className="text-[11px] text-[#5c3e06] font-mono font-semibold">
                · preenchido automaticamente
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 font-mono text-xs">
              <div className="p-2.5 rounded-xl bg-white border border-slate-200 shadow-xs">
                <span className="text-[10px] text-slate-500 block">ICMS</span>
                <span className="text-slate-900 font-bold">{formatNumberBR(icmsRate)}%</span>
              </div>
              <div className="p-2.5 rounded-xl bg-white border border-slate-200 shadow-xs">
                <span className="text-[10px] text-slate-500 block">PIS</span>
                <span className="text-slate-900 font-bold">{formatNumberBR(pisRate)}%</span>
              </div>
              <div className="p-2.5 rounded-xl bg-white border border-slate-200 shadow-xs">
                <span className="text-[10px] text-slate-500 block">COFINS</span>
                <span className="text-slate-900 font-bold">{formatNumberBR(cofinsRate)}%</span>
              </div>
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 shadow-xs">
                <span className="text-[10px] text-[#5c3e06] font-semibold block">
                  Presunção IRPJ
                </span>
                <span className="text-[#261502] font-black">
                  {formatNumberBR(irpjPresumptionRate)}%
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 shadow-xs">
                <span className="text-[10px] text-[#5c3e06] font-semibold block">
                  Presunção CSLL
                </span>
                <span className="text-[#261502] font-black">
                  {formatNumberBR(csllPresumptionRate)}%
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-white border border-slate-200 shadow-xs">
                <span className="text-[10px] text-slate-500 block">IRPJ</span>
                <span className="text-slate-900 font-bold">{formatNumberBR(irpjRate)}%</span>
              </div>
              <div className="p-2.5 rounded-xl bg-white border border-slate-200 shadow-xs">
                <span className="text-[10px] text-slate-500 block">Adicional IRPJ</span>
                <span className="text-slate-900 font-bold">
                  {formatNumberBR(irpjAdditionalRate)}%
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-white border border-slate-200 shadow-xs sm:col-span-2">
                <span className="text-[10px] text-slate-500 block">Limite do adicional</span>
                <span className="text-slate-900 font-bold">{formatBRL(irpjAdditionalLimit)}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-white border border-slate-200 shadow-xs">
                <span className="text-[10px] text-slate-500 block">CSLL</span>
                <span className="text-slate-900 font-bold">{formatNumberBR(csllRate)}%</span>
              </div>
            </div>
          </div>

          {/* LC 224/2025 — Presunção em dois estágios (campos nascem vazios — regra Adri) */}
          <div className="p-4 rounded-2xl bg-white border border-amber-200 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-mono font-bold uppercase text-[#261502]">
                LC 224/2025 — Presunção do IRPJ/CSLL em dois estágios (opcional)
              </span>
              <Badge
                variant="outline"
                className={`text-[10px] font-mono px-2 py-0.5 font-semibold ${
                  doisEstagiosAtivo
                    ? 'border-amber-400 text-[#3b2405] bg-amber-100'
                    : 'border-slate-300 text-slate-500 bg-slate-50'
                }`}
              >
                {doisEstagiosAtivo ? 'ATIVO' : 'INATIVO — presunção fixa 8% / 12%'}
              </Badge>
            </div>

            {/* Nota legal */}
            <p className="text-[11px] font-mono text-slate-600 leading-relaxed">
              LC 224/2025, art. 1º, §4º, VII e §5º + IN RFB 2.306/2026 (arts. 14-15): acréscimo de
              10% nos percentuais de presunção sobre a receita que exceder R$ 5.000.000,00/ano (R$
              1.250.000,00/trimestre proporcional); IRPJ desde o 1º trim/2026, CSLL desde o 2º
              trim/2026.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="limite-dois-estagios"
                  className="text-xs font-bold text-slate-700 font-mono"
                >
                  Limite trimestral de receita bruta (R$)
                </label>
                <MoneyInput
                  id="limite-dois-estagios"
                  value={limiteDoisEstagios}
                  onChange={(v) => setLimiteDoisEstagios(v)}
                  prefix="R$"
                  placeholder="vazio = 1.250.000,00 (legal)"
                  autoComplete="off"
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="acrescimo-dois-estagios"
                  className="text-xs font-bold text-slate-700 font-mono"
                >
                  Acréscimo nos percentuais de presunção (%)
                </label>
                <MoneyInput
                  id="acrescimo-dois-estagios"
                  value={acrescimoDoisEstagios}
                  onChange={(v) => setAcrescimoDoisEstagios(v)}
                  suffix="%"
                  placeholder="vazio = 10% (legal)"
                  autoComplete="off"
                />
              </div>
            </div>
            <p className="text-[10px] font-mono text-slate-500">
              Campos vazios = presunção fixa de hoje (IRPJ 8% · CSLL 12% sobre toda a receita).
              Preencha para simular o acréscimo da LC 224/2025 sobre o excedente ao limite.
            </p>

            {/* Memória de cálculo — os dois estágios, linha a linha */}
            {presuncaoDoisEstagiosResultado && (
              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 text-[11px] font-mono font-bold uppercase text-[#261502]">
                  Memória de cálculo — dois estágios (receita bruta {formatBRL(totalGross)})
                </div>
                <table className="w-full text-[11px] font-mono border-collapse">
                  <tbody className="divide-y divide-slate-100">
                    {presuncaoDoisEstagiosResultado.memoria.map((linha) => (
                      <tr key={linha.ordem} className="align-top">
                        <td className="py-1.5 px-2 text-slate-400 w-6 text-right">
                          {linha.ordem}.
                        </td>
                        <td className="py-1.5 px-2 text-slate-700">
                          <span className="font-semibold text-slate-900 block">
                            {linha.descricao}
                          </span>
                          <span className="text-slate-500">{linha.formula}</span>
                          <span className="block text-[10px] text-slate-400">
                            {linha.fundamentacao}
                          </span>
                        </td>
                        <td className="py-1.5 px-2 text-right font-bold text-slate-900 whitespace-nowrap">
                          {linha.formatacao === 'percentual'
                            ? `${formatNumberBR(linha.valor, 2)}%`
                            : formatBRL(linha.valor)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {doisEstagiosAtivo && !presuncaoDoisEstagiosResultado && (
              <p className="text-[11px] font-mono text-amber-700">
                Informe a receita bruta (via Markup/Compras) para apurar os dois estágios.
              </p>
            )}
          </div>

          {/* Faixa Informativa: Quantidade Vendida Automática (linkada diretamente ao Markup/Compras) */}
          <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-300/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="text-xs font-mono font-bold text-[#261502] flex items-center gap-2">
                <LinkIcon className="w-4 h-4 text-[#b87c14]" />
                Quantidade vendida integrada à DRE — definida automaticamente via Markup e Compras
              </span>
              <p className="text-[11px] font-mono text-[#5c3e06]">
                A coluna "Total ({qty} un.)" e as linhas de resultado acompanham diretamente os
                produtos calculados, sem necessidade de digitação manual.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <div className="h-10 px-4 rounded-xl bg-white border border-amber-300 flex items-center gap-2 font-mono text-sm text-slate-900 shrink-0 shadow-xs">
                <span className="text-slate-500 text-xs">Qtd:</span>
                <span className="font-bold text-slate-900 text-base">{qty}</span>
                <span className="text-xs text-slate-500">un.</span>
                <span className="text-[10px] text-[#3b2405] bg-amber-100 border border-amber-300 px-1.5 py-0.5 rounded font-semibold ml-1">
                  · {quantitySourceLabel}
                </span>
              </div>

              {!isPresumidoSimulated && (
                <button
                  type="button"
                  onClick={simulatePresumido}
                  className="group/btn relative overflow-hidden inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-b from-[#f9e596] via-[#e5b742] to-[#b87c14] border border-amber-200/90 text-[#261502] hover:text-[#0f0700] font-black text-xs sm:text-sm uppercase tracking-wide cursor-pointer shadow-md shadow-amber-950/25 hover:shadow-xl hover:shadow-amber-500/35 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-300 shrink-0"
                >
                  <div
                    className="pointer-events-none absolute inset-0 opacity-45 group-hover/btn:opacity-70 mix-blend-overlay transition-opacity duration-300"
                    style={{
                      background:
                        'linear-gradient(90deg, rgba(160,105,15,0.4) 0%, rgba(255,248,190,0.95) 24%, rgba(200,140,25,0.2) 48%, rgba(255,250,210,0.95) 72%, rgba(150,95,10,0.5) 100%)',
                    }}
                  />
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-amber-100 to-transparent opacity-90" />
                  <div className="pointer-events-none absolute -inset-full bg-gradient-to-r from-transparent via-white/70 to-transparent -rotate-45 translate-x-[-130%] group-hover/btn:translate-x-[130%] transition-transform duration-700 ease-out" />
                  <Calculator className="relative z-10 w-4 h-4 text-[#3b2405]" />
                  <span className="relative z-10 drop-shadow-[0_1px_1px_rgba(255,255,255,0.7)]">
                    Simular DRE
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Quadro Demonstração do Resultado — condicionado à simulação */}
        {isPresumidoSimulated ? (
          <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-7 shadow-sm space-y-6 animate-in fade-in duration-300">
            {/* DUAS DREs LADO A LADO: Custo + Margem e Preço Líquido Desejado */}
            <RegimeSideBySideDreTables
              regimeKey="presumido"
              data={presumidoDreData}
              activityName={presumidoActivity.toUpperCase()}
              irpjPresumptionRate={irpjPresumptionRate}
              csllPresumptionRate={csllPresumptionRate}
              irpjPresumptionLabel={
                doisEstagiosAtivo
                  ? `${formatNumberBR(irpjPresumptionRate)}% + ${formatNumberBR(acrescimoEfetivoDoisEstagios)}% no excedente (LC 224/2025)`
                  : undefined
              }
              csllPresumptionLabel={
                doisEstagiosAtivo
                  ? `${formatNumberBR(csllPresumptionRate)}% + ${formatNumberBR(acrescimoEfetivoDoisEstagios)}% no excedente (LC 224/2025)`
                  : undefined
              }
            />

            {/* Botões de Exportação (PDF e Excel) */}
            <ExportReportButtons
              disabled={!isPresumidoSimulated}
              onExportPdf={() => {
                exportDreToPdf({
                  title: 'DRE — Lucro Presumido',
                  regimeName: `Lucro Presumido (${presumidoActivity.toUpperCase()})`,
                  quantity: qty,
                  unitGrossRevenue: isMultiProduct ? 0 : unitGross,
                  totalGrossRevenue: totalGross,
                  metadata: [
                    { label: 'Atividade', value: presumidoActivity.toUpperCase() },
                    { label: 'Quantidade', value: `${qty} un.` },
                    {
                      label: 'Presunção IRPJ',
                      value: doisEstagiosAtivo
                        ? `${formatNumberBR(irpjPresumptionRate)}% + ${formatNumberBR(acrescimoEfetivoDoisEstagios)}% no excedente (LC 224/2025)`
                        : `${formatNumberBR(irpjPresumptionRate)}%`,
                    },
                    {
                      label: 'Presunção CSLL',
                      value: doisEstagiosAtivo
                        ? `${formatNumberBR(csllPresumptionRate)}% + ${formatNumberBR(acrescimoEfetivoDoisEstagios)}% no excedente (LC 224/2025)`
                        : `${formatNumberBR(csllPresumptionRate)}%`,
                    },
                    ...(stSubsystem.enabled
                      ? [{ label: 'Substituição Tributária', value: 'ATIVO' }]
                      : []),
                    ...(interstateSubsystem.enabled
                      ? [
                          {
                            label: 'Operação Interestadual',
                            value: `${interstateSubsystem.originUf} -> ${interstateSubsystem.destinationUf}`,
                          },
                        ]
                      : []),
                  ],
                  rows: [
                    {
                      description: 'Receita bruta de vendas',
                      unitValue: isMultiProduct ? '—' : unitGross,
                      totalValue: totalGross,
                    },
                    {
                      description: '(−) ICMS',
                      unitValue: isMultiProduct ? '—' : -unitMunicipalStateTax,
                      totalValue: -totalMunicipalStateTax,
                    },
                    {
                      description: 'Base PIS/COFINS (tese do século · exclui ICMS)',
                      unitValue: isMultiProduct ? '—' : unitPisCofinsBase,
                      totalValue: totalPisCofinsBase,
                      isInformative: true,
                    },
                    {
                      description: '(−) PIS (0,65%)',
                      unitValue: isMultiProduct ? '—' : -unitPis,
                      totalValue: -totalPis,
                    },
                    {
                      description: '(−) COFINS (3,00%)',
                      unitValue: isMultiProduct ? '—' : -unitCofins,
                      totalValue: -totalCofins,
                    },
                    {
                      description: '(=) Receita líquida',
                      unitValue: isMultiProduct ? '—' : unitNetRevenue,
                      totalValue: totalNetRevenue,
                      isSubtotal: true,
                    },
                    {
                      description: '(−) CMV',
                      unitValue: isMultiProduct ? '—' : unitCmvVal !== null ? -unitCmvVal : '—',
                      totalValue: -totalCmv,
                    },
                    {
                      description: '(=) Lucro bruto',
                      unitValue: isMultiProduct
                        ? '—'
                        : unitGrossProfit !== null
                          ? unitGrossProfit
                          : '—',
                      totalValue: totalGrossProfit,
                      isSubtotal: true,
                    },
                    ...(totalOperatingExpenses > 0
                      ? [
                          {
                            description: '(−) Despesas operacionais (vendas, adm, financeiras)',
                            unitValue: isMultiProduct
                              ? '—'
                              : qty > 0
                                ? -(totalOperatingExpenses / qty)
                                : 0,
                            totalValue: -totalOperatingExpenses,
                          },
                        ]
                      : []),
                    ...(payrollSalaries > 0
                      ? [
                          {
                            description: '(−) Folha de salários',
                            unitValue: isMultiProduct
                              ? '—'
                              : qty > 0
                                ? -(payrollSalaries / qty)
                                : 0,
                            totalValue: -payrollSalaries,
                          },
                        ]
                      : []),
                    ...(payrollProLabore > 0
                      ? [
                          {
                            description: '(−) Pró-labore dos sócios',
                            unitValue: isMultiProduct
                              ? '—'
                              : qty > 0
                                ? -(payrollProLabore / qty)
                                : 0,
                            totalValue: -payrollProLabore,
                          },
                        ]
                      : []),
                    ...(payrollResult.patronalChargesTotal > 0
                      ? [
                          {
                            description: `(−) Encargos patronais (INSS ${formatNumberBR(payrollInssRate)}% + RAT + Terceiros)`,
                            unitValue: isMultiProduct
                              ? '—'
                              : qty > 0
                                ? -(payrollResult.patronalChargesTotal / qty)
                                : 0,
                            totalValue: -payrollResult.patronalChargesTotal,
                          },
                        ]
                      : []),
                    ...(totalOtherExpenses > 0
                      ? [
                          {
                            description: '(−) Outras despesas operacionais locais',
                            unitValue: isMultiProduct
                              ? '—'
                              : qty > 0
                                ? -(totalOtherExpenses / qty)
                                : 0,
                            totalValue: -totalOtherExpenses,
                          },
                        ]
                      : []),
                    ...(totalAllOperatingRevenues > 0
                      ? [
                          {
                            description: '(+) Receitas operacionais (financeiras e outras)',
                            unitValue: isMultiProduct
                              ? '—'
                              : qty > 0
                                ? totalAllOperatingRevenues / qty
                                : 0,
                            totalValue: totalAllOperatingRevenues,
                          },
                        ]
                      : []),
                    {
                      description: '(=) Lucro antes do imposto de renda (LAIR)',
                      unitValue: isMultiProduct
                        ? '—'
                        : unitResultBeforeTax !== null
                          ? unitResultBeforeTax
                          : '—',
                      totalValue: totalResultBeforeTax,
                      isSubtotal: true,
                    },
                    {
                      description: `Base presumida IRPJ (${formatNumberBR(irpjPresumptionRate)}%)`,
                      unitValue: '—',
                      totalValue: totalIrpjBase,
                      isInformative: true,
                    },
                    {
                      description: '(−) IRPJ (15%)',
                      unitValue: '—',
                      totalValue: -totalIrpj,
                    },
                    {
                      description: '(−) Adicional de IRPJ (10%)',
                      unitValue: '—',
                      totalValue: -totalIrpjAdditional,
                    },
                    {
                      description: `Base presumida CSLL (${formatNumberBR(csllPresumptionRate)}%)`,
                      unitValue: '—',
                      totalValue: totalCsllBase,
                      isInformative: true,
                    },
                    {
                      description: '(−) CSLL (9%)',
                      unitValue: '—',
                      totalValue: -totalCsll,
                    },
                    {
                      description: '(=) Lucro líquido',
                      unitValue: isMultiProduct ? '—' : unitNetProfit,
                      totalValue: totalNetProfit,
                      isTotal: true,
                    },
                  ],
                  summaryCards: [
                    {
                      title: 'Carga tributária total',
                      value: formatBRL(totalTaxBurden),
                      numericValue: totalTaxBurden,
                      subtitle: `${formatPercentBR((totalTaxBurden / (totalGross || 1)) * 100)} da receita bruta`,
                    },
                    {
                      title: 'Lucro líquido',
                      value: formatBRL(totalNetProfit),
                      numericValue: totalNetProfit,
                      subtitle: 'Resultado final do período',
                    },
                    {
                      title: 'Margem líquida',
                      value: formatPercentBR(netMargin),
                      numericValue: netMargin,
                      subtitle: 'Lucro líquido ÷ Receita bruta',
                    },
                  ],
                  notes: [
                    'PIS e COFINS cumulativos calculados às alíquotas de 0,65% e 3,00%.',
                    'Exclusão do ICMS destacado da base de cálculo do PIS e da COFINS conforme jurisprudência pacificada pelo STF (Tema 69).',
                    'Adicional de IRPJ de 10% aplicado sobre a parcela da base de cálculo presumida trimestral que exceder R$ 60.000,00.',
                    'Encargos patronais previdenciários e de terceiros apurados de acordo com as alíquotas configuradas no módulo de Folha e Pró-labore.',
                  ],
                })
              }}
              onExportExcel={() => {
                exportDreToExcel({
                  title: 'DRE — Lucro Presumido',
                  regimeName: `Lucro Presumido (${presumidoActivity.toUpperCase()})`,
                  quantity: qty,
                  unitGrossRevenue: isMultiProduct ? 0 : unitGross,
                  totalGrossRevenue: totalGross,
                  metadata: [
                    { label: 'Atividade', value: presumidoActivity.toUpperCase() },
                    { label: 'Quantidade', value: `${qty} un.` },
                    { label: 'Presunção IRPJ', value: `${formatNumberBR(irpjPresumptionRate)}%` },
                    { label: 'Presunção CSLL', value: `${formatNumberBR(csllPresumptionRate)}%` },
                    ...(stSubsystem.enabled
                      ? [{ label: 'Substituição Tributária', value: 'ATIVO' }]
                      : []),
                    ...(interstateSubsystem.enabled
                      ? [
                          {
                            label: 'Operação Interestadual',
                            value: `${interstateSubsystem.originUf} -> ${interstateSubsystem.destinationUf}`,
                          },
                        ]
                      : []),
                  ],
                  rows: [
                    {
                      description: 'Receita bruta de vendas',
                      unitValue: isMultiProduct ? '—' : unitGross,
                      totalValue: totalGross,
                    },
                    {
                      description: '(−) ICMS',
                      unitValue: isMultiProduct ? '—' : -unitMunicipalStateTax,
                      totalValue: -totalMunicipalStateTax,
                    },
                    {
                      description: 'Base PIS/COFINS (tese do século · exclui ICMS)',
                      unitValue: isMultiProduct ? '—' : unitPisCofinsBase,
                      totalValue: totalPisCofinsBase,
                    },
                    {
                      description: '(−) PIS (0,65%)',
                      unitValue: isMultiProduct ? '—' : -unitPis,
                      totalValue: -totalPis,
                    },
                    {
                      description: '(−) COFINS (3,00%)',
                      unitValue: isMultiProduct ? '—' : -unitCofins,
                      totalValue: -totalCofins,
                    },
                    {
                      description: '(=) Receita líquida',
                      unitValue: isMultiProduct ? '—' : unitNetRevenue,
                      totalValue: totalNetRevenue,
                    },
                    {
                      description: '(−) CMV',
                      unitValue: isMultiProduct ? '—' : unitCmvVal !== null ? -unitCmvVal : '—',
                      totalValue: -totalCmv,
                    },
                    {
                      description: '(=) Lucro bruto',
                      unitValue: isMultiProduct ? '—' : unitGrossProfit,
                      totalValue: totalGrossProfit,
                    },
                    ...(totalOperatingExpenses > 0
                      ? [
                          {
                            description: '(−) Despesas operacionais (vendas, adm, financeiras)',
                            unitValue: isMultiProduct
                              ? '—'
                              : qty > 0
                                ? -(totalOperatingExpenses / qty)
                                : 0,
                            totalValue: -totalOperatingExpenses,
                          },
                        ]
                      : []),
                    ...(payrollSalaries > 0
                      ? [
                          {
                            description: '(−) Folha de salários',
                            unitValue: isMultiProduct
                              ? '—'
                              : qty > 0
                                ? -(payrollSalaries / qty)
                                : 0,
                            totalValue: -payrollSalaries,
                          },
                        ]
                      : []),
                    ...(payrollProLabore > 0
                      ? [
                          {
                            description: '(−) Pró-labore dos sócios',
                            unitValue: isMultiProduct
                              ? '—'
                              : qty > 0
                                ? -(payrollProLabore / qty)
                                : 0,
                            totalValue: -payrollProLabore,
                          },
                        ]
                      : []),
                    ...(payrollResult.patronalChargesTotal > 0
                      ? [
                          {
                            description: `(−) Encargos patronais (INSS ${formatNumberBR(payrollInssRate)}% + RAT + Terceiros)`,
                            unitValue: isMultiProduct
                              ? '—'
                              : qty > 0
                                ? -(payrollResult.patronalChargesTotal / qty)
                                : 0,
                            totalValue: -payrollResult.patronalChargesTotal,
                          },
                        ]
                      : []),
                    ...(totalOtherExpenses > 0
                      ? [
                          {
                            description: '(−) Outras despesas operacionais locais',
                            unitValue: isMultiProduct
                              ? '—'
                              : qty > 0
                                ? -(totalOtherExpenses / qty)
                                : 0,
                            totalValue: -totalOtherExpenses,
                          },
                        ]
                      : []),
                    ...(totalAllOperatingRevenues > 0
                      ? [
                          {
                            description: '(+) Receitas operacionais (financeiras e outras)',
                            unitValue: isMultiProduct
                              ? '—'
                              : qty > 0
                                ? totalAllOperatingRevenues / qty
                                : 0,
                            totalValue: totalAllOperatingRevenues,
                          },
                        ]
                      : []),
                    {
                      description: '(=) Lucro antes do imposto de renda (LAIR)',
                      unitValue: isMultiProduct ? '—' : unitResultBeforeTax,
                      totalValue: totalResultBeforeTax,
                    },
                    {
                      description: `Base presumida IRPJ (${formatNumberBR(irpjPresumptionRate)}%)`,
                      unitValue: null,
                      totalValue: totalIrpjBase,
                    },
                    {
                      description: '(−) IRPJ (15%)',
                      unitValue: null,
                      totalValue: -totalIrpj,
                    },
                    {
                      description: '(−) Adicional de IRPJ (10%)',
                      unitValue: null,
                      totalValue: -totalIrpjAdditional,
                    },
                    {
                      description: `Base presumida CSLL (${formatNumberBR(csllPresumptionRate)}%)`,
                      unitValue: null,
                      totalValue: totalCsllBase,
                    },
                    {
                      description: '(−) CSLL (9%)',
                      unitValue: null,
                      totalValue: -totalCsll,
                    },
                    {
                      description: '(=) Lucro líquido',
                      unitValue: isMultiProduct ? '—' : unitNetProfit,
                      totalValue: totalNetProfit,
                    },
                  ],
                  summaryCards: [
                    {
                      title: 'Carga tributária total',
                      value: formatBRL(totalTaxBurden),
                      numericValue: totalTaxBurden,
                      subtitle: `${formatPercentBR((totalTaxBurden / (totalGross || 1)) * 100)} da receita bruta`,
                    },
                    {
                      title: 'Lucro líquido',
                      value: formatBRL(totalNetProfit),
                      numericValue: totalNetProfit,
                      subtitle: 'Resultado final do período',
                    },
                    {
                      title: 'Margem líquida (%)',
                      value: formatPercentBR(netMargin),
                      numericValue: netMargin,
                      subtitle: 'Lucro líquido ÷ Receita bruta',
                    },
                  ],
                  notes: [
                    'PIS e COFINS cumulativos calculados às alíquotas de 0,65% e 3,00%.',
                    'Exclusão do ICMS destacado da base de cálculo do PIS e da COFINS conforme jurisprudência pacificada pelo STF (Tema 69).',
                    'Adicional de IRPJ de 10% aplicado sobre a parcela da base de cálculo presumida trimestral que exceder R$ 60.000,00.',
                    'Encargos patronais previdenciários e de terceiros apurados de acordo com as alíquotas configuradas no módulo de Folha e Pró-labore.',
                  ],
                })
              }}
            />
          </div>
        ) : (
          <div className="bg-white border border-dashed border-amber-300 rounded-3xl p-8 text-center space-y-3 shadow-xs">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-b from-[#f9e596]/40 to-[#e5b742]/30 border border-amber-300 flex items-center justify-center text-[#3b2405] mx-auto shadow-xs">
              <Calculator className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-bold text-[#261502] tracking-tight">
                Demonstração do Resultado pronta para simulação
              </h3>
              <p className="text-xs text-[#5c3e06] max-w-md mx-auto">
                A quantidade vendida ({qty} un. · {quantitySourceLabel}) e os valores unitários e
                consolidados estão integrados. Clique em{' '}
                <strong className="text-[#3b2405] font-bold">"Simular DRE"</strong> para visualizar
                os resultados detalhados do Lucro Presumido.
              </p>
            </div>
          </div>
        )}

        {/* Barra de Gerenciamento de Cenários no fim da página (padrão Markup) */}
        <div className="pt-2">
          <ScenarioManagerBar />
        </div>

        {/* Rodapé: Botões de navegação sequencial */}
        <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <Button
            type="button"
            onClick={() => navigate('/demo/markup')}
            className="bg-[#261502] hover:bg-[#3b2405] text-[#fff5cc] hover:text-white border border-amber-500/50 hover:border-amber-300 font-semibold px-5 py-2.5 rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-95 text-xs sm:text-sm shadow-xs"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar para Calculadora Markup</span>
          </Button>

          <button
            type="button"
            onClick={() => navigate('/demo/dashboard')}
            className="group/btn relative overflow-hidden inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-b from-[#f9e596] via-[#e5b742] to-[#b87c14] border border-amber-200/90 text-[#261502] hover:text-[#0f0700] font-black text-xs sm:text-sm uppercase tracking-wide cursor-pointer shadow-md shadow-amber-950/25 hover:shadow-xl hover:shadow-amber-500/35 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-300"
          >
            <div
              className="pointer-events-none absolute inset-0 opacity-45 group-hover/btn:opacity-70 mix-blend-overlay transition-opacity duration-300"
              style={{
                background:
                  'linear-gradient(90deg, rgba(160,105,15,0.4) 0%, rgba(255,248,190,0.95) 24%, rgba(200,140,25,0.2) 48%, rgba(255,250,210,0.95) 72%, rgba(150,95,10,0.5) 100%)',
              }}
            />
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-amber-100 to-transparent opacity-90" />
            <div className="pointer-events-none absolute -inset-full bg-gradient-to-r from-transparent via-white/70 to-transparent -rotate-45 translate-x-[-130%] group-hover/btn:translate-x-[130%] transition-transform duration-700 ease-out" />
            <span className="relative z-10 drop-shadow-[0_1px_1px_rgba(255,255,255,0.7)]">
              Ver Dashboard
            </span>
            <ArrowRight className="relative z-10 w-4 h-4 text-[#3b2405]" />
          </button>
        </div>
      </div>
    </DemoLayout>
  )
}
