import { describe, it, expect } from 'vitest'

/**
 * Coleta dos ouros vivos do MOTOR da Markup Pós-Reforma (chancela Adri):
 * - imprime os valores que calcularMarkupPosColuna e lerEspelhoComprasCard03
 *   produzem HOJE (com a régua de duas camadas, CBS 10,4% · IBS 0,1%) para as
 *   16 células (adquirente × fornecedor) e para os casos canônicos das seções
 *   1 e 2 da suíte de ouro (markupPosCalculations.test.ts);
 * - valida, em tempo de execução, as travas estruturais que devem permanecer:
 *   SNP sem CBS/IBS por fora (DAS por dentro), SNH com fração do DAS (nunca
 *   ICMS 18%), LP/LR com ICMS = preço × 18% e nota = preço;
 * - nenhum novo número é inventado: a regravação da suíte de ouro usa SOMENTE
 *   os valores impressos aqui, do motor vivo.
 *
 * RODADA ÚNICA: roda como teste vitest (npx vitest run) para coletar os
 * valores; NÃO faz parte da suíte permanente (não usa expect/it de ouro).
 */
import { lerEspelhoComprasCard03 } from './leituraCard03Compras'
import { montarItensIntegracao, derivarCasoUnitario } from './integracaoComprasArt12'
import {
  calcularMarkupPosColuna,
  REFERENCIAS_MARKUP_POS,
  type ClienteRegimeKey,
  type FornecedorPosKey,
} from './markupPosCalculations'
import { PERFIL_SN_NOTA_PADRAO } from './art12SnCalculations'
import type { MarkupPosColunaResultado } from './markupPosCalculations'

const brl = (v: number) =>
  v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const ADQUIRENTES: ClienteRegimeKey[] = ['lp', 'lr', 'snp', 'snh']
const FORNECEDORES: FornecedorPosKey[] = ['lp', 'lr', 'snp', 'snh']

const ITENS_ORIGEM_CANONICOS = [
  {
    id: 'item-sessao-adri-42k',
    name: 'Item Sessão da Adri (RBV 42k, frete 0, 30 un)',
    quantity: 30,
    merchandiseValue: 42000,
    freightValue: 0,
    icmsRate: 18,
    icmsFreightRate: 18,
    ipiRate: 0,
    hasSt: false,
    stValue: 0,
  },
] as const

describe('Coleta dos Ouros do Motor Vivo — Régua de duas camadas (CBS 10,4% · IBS 0,1%)', () => {
  const itensIntegracao = montarItensIntegracao([...ITENS_ORIGEM_CANONICOS])
  const caso = derivarCasoUnitario(itensIntegracao)
  const itemSessao = caso.item!
  const inputPleno = caso.input!

  type Espelho = ReturnType<typeof lerEspelhoComprasCard03>

  const obterEspelho = (clienteRegime: ClienteRegimeKey): Espelho =>
    lerEspelhoComprasCard03(clienteRegime, {
      item: itemSessao,
      inputPleno,
      perfilSN: PERFIL_SN_NOTA_PADRAO,
    })

  const calcularColuna = (
    key: FornecedorPosKey,
    clienteRegime: ClienteRegimeKey,
    custoInfo: Espelho[FornecedorPosKey],
  ): MarkupPosColunaResultado =>
    calcularMarkupPosColuna({
      key,
      clienteRegime,
      custoUnitario: custoInfo.custo2027,
      custoHoje: custoInfo.custoHoje,
      deltaCustoPct: custoInfo.deltaPct,
      comprasLiquidasTotal: custoInfo.comprasLiquidas2027,
      notaCompraTotal: custoInfo.notaCheia2027,
      fatorDvConsolidado: 1.0,
      somaDvPct: 0,
      margemLucroEfetiva: REFERENCIAS_MARKUP_POS.MARGEM_PADRAO_PCT,
      icmsRateEfetivo: REFERENCIAS_MARKUP_POS.ICMS_PADRAO_PCT,
      cbsRateEfetivo: REFERENCIAS_MARKUP_POS.CBS_PADRAO_PCT,
      ibsRateEfetivo: REFERENCIAS_MARKUP_POS.IBS_PADRAO_PCT,
      quantidadeVendidaEfetiva: REFERENCIAS_MARKUP_POS.QUANTIDADE_PADRAO,
      simplesAnexo: 'anexo_1',
      simplesRbt12: 180000,
      custoInfo,
    })

  it('Matriz 16 células + casos canônicos das seções 1 e 2 da suíte de ouro', () => {
    const espelhos: Record<ClienteRegimeKey, Espelho> = {
      lp: obterEspelho('lp'),
      lr: obterEspelho('lr'),
      snp: obterEspelho('snp'),
      snh: obterEspelho('snh'),
    }
    const colunas: Record<
      ClienteRegimeKey,
      Record<FornecedorPosKey, MarkupPosColunaResultado>
    > = {} as never

    for (const adq of ADQUIRENTES) {
      colunas[adq] = {} as never
      for (const forn of FORNECEDORES) {
        const custoInfo = espelhos[adq][forn]
        const coluna = calcularColuna(forn, adq, custoInfo)
        colunas[adq][forn] = coluna

        // ---- Ouros vivos da célula (custo + formação de preço) ----
        console.log(
          `[ESP ${adq}x${forn}] custo2027=${custoInfo.custo2027} CL=${custoInfo.comprasLiquidas2027} VB=${custoInfo.notaCheia2027} motor=${custoInfo.motorOrigem}`,
        )
        console.log(
          `[COL ${adq}x${forn}] preco=${coluna.precoVendaUnitario} nota=${coluna.totalNotaUnitario} bc=${coluna.baseCalculoIbsCbs} cbs=${coluna.cbsUnitario} ibs=${coluna.ibsUnitario} icms=${coluna.icmsUnitario} semIcms=${coluna.valorSemIcms} div=${coluna.divisorPrincipal} fat=${coluna.fatorTributarioEfetivo} lote=${coluna.totalNotaLote} lucro=${coluna.lucroUnitarioRealizado} margemEf=${coluna.margemEfetivaPct} dv=${coluna.dvUnitarioTotal} fatur=${coluna.faturamentoTotal} custoT=${coluna.custoTotal} cbsT=${coluna.cbsTotal} ibsT=${coluna.ibsTotal} das=${coluna.fatiasDas?.dasTotal ?? '-'}`,
        )

        // ---- Travas estruturais: nada regravado com trava violada ----
        expect(custoInfo.custo2027).toBeGreaterThan(0)
        expect(Number.isFinite(custoInfo.custo2027)).toBe(true)
        expect(coluna.precoVendaUnitario).toBeGreaterThan(0)
        expect(Number.isFinite(coluna.precoVendaUnitario)).toBe(true)
        expect(coluna.precoVendaUnitario).toBeGreaterThan(custoInfo.custo2027)
        expect(coluna.totalNotaUnitario).toBeGreaterThanOrEqual(coluna.precoVendaUnitario)
        expect(Number.isFinite(coluna.lucroUnitarioRealizado)).toBe(true)
        expect(coluna.lucroUnitarioRealizado).toBeGreaterThan(0)

        if (adq === 'snp') {
          expect(coluna.isSimples).toBe(true)
          expect(coluna.isSimplesHibrido).toBe(false)
          expect(coluna.cbsUnitario).toBe(0)
          expect(coluna.ibsUnitario).toBe(0)
          expect(coluna.totalNotaUnitario).toBe(coluna.precoVendaUnitario)
          expect(coluna.icmsUnitario).toBeLessThan(100)
          expect(coluna.fatiasDas).toBeDefined()
          if (coluna.fatiasDas) {
            const somaFatias =
              coluna.fatiasDas.icmsValor +
              coluna.fatiasDas.federaisValor +
              coluna.fatiasDas.cbsValor +
              coluna.fatiasDas.ibsValor
            expect(somaFatias).toBeLessThanOrEqual(coluna.fatiasDas.dasTotal + 0.01)
            expect(coluna.fatiasDas.dasTotal).toBeGreaterThan(0)
          }
        }
        if (adq === 'snh') {
          expect(coluna.isSimples).toBe(true)
          expect(coluna.isSimplesHibrido).toBe(true)
          expect(coluna.cbsUnitario).toBeGreaterThan(0)
          expect(coluna.icmsUnitario).toBeLessThan(100)
          expect(
            Math.round((coluna.precoVendaUnitario - coluna.icmsUnitario) * 100) / 100,
          ).toBeCloseTo(coluna.baseCalculoIbsCbs, 2)
          expect(
            Math.round(
              (coluna.precoVendaUnitario + coluna.cbsUnitario + coluna.ibsUnitario) * 100,
            ) / 100,
          ).toBeCloseTo(coluna.totalNotaUnitario, 2)
        }
        if (adq === 'lp' || adq === 'lr') {
          expect(coluna.isSimples).toBe(false)
          expect(coluna.isSimplesHibrido).toBe(false)
          expect(coluna.totalNotaUnitario).toBe(coluna.precoVendaUnitario)
          expect(
            Math.round((coluna.baseCalculoIbsCbs + coluna.cbsUnitario + coluna.ibsUnitario) * 100) /
              100,
          ).toBeCloseTo(coluna.valorSemIcms, 2)
          expect(Math.round(coluna.precoVendaUnitario * 0.18 * 100) / 100).toBeCloseTo(
            coluna.icmsUnitario,
            2,
          )
        }
      }
    }

    // ---- Resumo de consistência exigido pela Adri (custo × 3 > preço, 16 células) ----
    for (const adq of ADQUIRENTES) {
      for (const forn of FORNECEDORES) {
        const custo = espelhos[adq][forn].custo2027
        const preco = colunas[adq][forn].precoVendaUnitario
        console.log(
          `[RESUMO ${adq}x${forn}] custo=${brl(custo)} · preço final=${brl(preco)} · nota=${brl(colunas[adq][forn].totalNotaUnitario)} · custo×3=${brl(custo * 3)} > preço: ${custo * 3 > preco}`,
        )
        expect(custo * 3).toBeGreaterThan(preco)
      }
    }

    // ---- Casos canônicos das seções 1 e 2 da suíte de ouro ----
    const canonLp = calcularMarkupPosColuna({
      key: 'lp',
      clienteRegime: 'lp',
      custoUnitario: 1116.63,
      custoHoje: 1051.73,
      deltaCustoPct: 6.17,
      comprasLiquidasTotal: 33498.97,
      notaCompraTotal: 44488.27,
      fatorDvConsolidado: 1.0,
      somaDvPct: 0,
      margemLucroEfetiva: 51.9,
      icmsRateEfetivo: 18.0,
      cbsRateEfetivo: 26.5,
      ibsRateEfetivo: 0.1,
      quantidadeVendidaEfetiva: 24,
    })
    console.log(
      `[CANON LP] div=${canonLp.divisorPrincipal} semIcmsDiv=${canonLp.divisorSemIcms} bc=${canonLp.baseCalculoIbsCbs} cbs=${canonLp.cbsUnitario} ibs=${canonLp.ibsUnitario} semIcms=${canonLp.valorSemIcms} preco=${canonLp.precoVendaUnitario} icms=${canonLp.icmsUnitario} nota=${canonLp.totalNotaUnitario} fat=${canonLp.fatorTributarioEfetivo} lucro=${canonLp.lucroUnitarioRealizado} dv=${canonLp.dvUnitarioTotal} margemEf=${canonLp.margemEfetivaPct} fatur=${canonLp.faturamentoTotal} custoT=${canonLp.custoTotal} cbsT=${canonLp.cbsTotal} ibsT=${canonLp.ibsTotal} lote=${canonLp.totalNotaLote}`,
    )

    const canonSnp = calcularMarkupPosColuna({
      key: 'lp',
      clienteRegime: 'snp',
      custoUnitario: 1482.94,
      custoHoje: 1413.33,
      deltaCustoPct: 4.92,
      comprasLiquidasTotal: 44488.27,
      notaCompraTotal: 44488.27,
      fatorDvConsolidado: 1.0,
      somaDvPct: 0,
      margemLucroEfetiva: 51.9,
      icmsRateEfetivo: 18.0,
      cbsRateEfetivo: 26.5,
      ibsRateEfetivo: 0.1,
      quantidadeVendidaEfetiva: 24,
      simplesAnexo: 'anexo_1',
      simplesRbt12: 180000,
    })
    console.log(
      `[CANON SNP] div=${canonSnp.divisorPrincipal} preco=${canonSnp.precoVendaUnitario} nota=${canonSnp.totalNotaUnitario} das=${canonSnp.fatiasDas?.dasTotal} icms=${canonSnp.icmsUnitario} cbs=${canonSnp.cbsUnitario} ibs=${canonSnp.ibsUnitario} lote=${canonSnp.totalNotaLote} fat=${canonSnp.fatorTributarioEfetivo} dv=${canonSnp.dvUnitarioTotal} lucro=${canonSnp.lucroUnitarioRealizado} margemEf=${canonSnp.margemEfetivaPct} fatur=${canonSnp.faturamentoTotal} bc=${canonSnp.baseCalculoIbsCbs}`,
    )

    const canonSnh = calcularMarkupPosColuna({
      key: 'lp',
      clienteRegime: 'snh',
      custoUnitario: 1383.56,
      custoHoje: 1413.33,
      deltaCustoPct: -2.11,
      comprasLiquidasTotal: 41506.86,
      notaCompraTotal: 44488.27,
      fatorDvConsolidado: 1.0,
      somaDvPct: 0,
      margemLucroEfetiva: 51.9,
      icmsRateEfetivo: 18.0,
      cbsRateEfetivo: 26.5,
      ibsRateEfetivo: 0.1,
      quantidadeVendidaEfetiva: 24,
      simplesAnexo: 'anexo_1',
      simplesRbt12: 180000,
    })
    console.log(
      `[CANON SNH] div=${canonSnh.divisorPrincipal} preco=${canonSnh.precoVendaUnitario} nota=${canonSnh.totalNotaUnitario} icms=${canonSnh.icmsUnitario} bc=${canonSnh.baseCalculoIbsCbs} cbs=${canonSnh.cbsUnitario} ibs=${canonSnh.ibsUnitario} das=${canonSnh.fatiasDas?.dasTotal} fat=${canonSnh.fatorTributarioEfetivo} lote=${canonSnh.totalNotaLote} dv=${canonSnh.dvUnitarioTotal} lucro=${canonSnh.lucroUnitarioRealizado} margemEf=${canonSnh.margemEfetivaPct} fatur=${canonSnh.faturamentoTotal} cbsT=${canonSnh.cbsTotal} ibsT=${canonSnh.ibsTotal} custoT=${canonSnh.custoTotal}`,
    )

    // ---- Caso canônico da Adri (custo 1.116,09 · margem 51,9% · CBS 10,4% · IBS 0,1% · DV 7,5%) ----
    const canonAdri = calcularMarkupPosColuna({
      key: 'lp',
      clienteRegime: 'lp',
      custoUnitario: 1116.09,
      custoHoje: 1051.73,
      deltaCustoPct: 6.17,
      comprasLiquidasTotal: 33498.97,
      notaCompraTotal: 44488.27,
      fatorDvConsolidado: 1.0,
      somaDvPct: 7.5,
      margemLucroEfetiva: 35,
      quantidadeVendidaEfetiva: 24,
      icmsRateEfetivo: 18.0,
      cbsRateEfetivo: 10.4,
      ibsRateEfetivo: 0.1,
    } as never)
    console.log(
      `[CANON ADRI] preco=${canonAdri.precoVendaUnitario} bc=${canonAdri.baseCalculoIbsCbs} fat=${canonAdri.fatorTributarioEfetivo} div=${canonAdri.divisorPrincipal} cbs=${canonAdri.cbsUnitario} ibs=${canonAdri.ibsUnitario} icms=${canonAdri.icmsUnitario} nota=${canonAdri.totalNotaUnitario} semIcms=${canonAdri.valorSemIcms} lucro=${canonAdri.lucroUnitarioRealizado} dv=${canonAdri.dvUnitarioTotal} margemEf=${canonAdri.margemEfetivaPct} fatur=${canonAdri.faturamentoTotal} lote=${canonAdri.totalNotaLote}`,
    )
    console.log(
      `[CANON ADRI arredondado] preço final=${brl(canonAdri.precoVendaUnitario)} · BC=${brl(canonAdri.baseCalculoIbsCbs)} · CBS=${brl(canonAdri.cbsUnitario)} · IBS=${brl(canonAdri.ibsUnitario)} · ICMS=${brl(canonAdri.icmsUnitario)}`,
    )
  })
})
