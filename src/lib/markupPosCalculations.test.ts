/**
 * ============================================================================
 * AVISO DE EXECUÇÃO (Tarefa 2 — fechamento, rodada de 2026-12-16):
 * Esta suíte NÃO é executada em runtime nesta plataforma (a plataforma não roda
 * a suíte de testes em runtime). A validação em runtime fica para um ambiente
 * de execução próprio (ex.: CI/runner com `npx vitest run`). As expectativas
 * abaixo foram regravadas contra o MOTOR VIVO da régua do preço final
 * (v0.0.516: Fator = (1+CBS+IBS)/(1−ICMS); Divisor = 1 − (DV+Margem)×Fator;
 * CBS 10,4% + IBS 0,1% — PRS 76/2026; v0.0.519).
 *
 * TRAVAS ESTRUTURAIS SNP/SNH PRESERVADAS NESTE ARQUIVO (regras permanentes da
 * Adri): o híbrido (SNH) NUNCA credita ICMS com alíquota cheia (18%) — crédito
 * de ICMS apenas da fração do DAS do fornecedor SN informada na nota
 * (LC 123/2006 art. 23 §1º/§2º c/c LC 214/2025 art. 47 §9º II); PIS/COFINS
 * nunca. Essas travas são invariantes do regime, independentes da régua.
 *
 * REVERSÃO DA PARTE B (rodada de 2026-12-18, chancela Adri): as células com
 * FORNECEDOR Simples Nacional (SNP/SNH) voltam à RÉGUA DO ADQUIRENTE — o Fator
 * do gross-up por dentro deriva do regime do ADQUIRENTE (SN puro/híbrido:
 * 1 − alíquota efetiva SN; LP/LR: composição ICMS 1,34756098), NUNCA dos
 * percentuais do DAS da sessão do Card 03. Ouros das células SNP × LP (cliente
 * SNP: preço 3.211,50 · DAS 128,46) e SNP × LP (cliente SNH: preço 2.977,05 ·
 * nota 3.285,39) conferidos ao centavo contra o motor vivo. Nenhum remanescente
 * de ICMS 18% cheio como valor aplicado no DAS do ramo SNP/SNH (apenas
 * negações didáticas, intencionais).
 * ============================================================================
 */

import { describe, expect, it } from 'vitest'
import { roundHalfUp } from './art12SnCalculations'
import {
  calcularMarkupPosColuna,
  CLIENTES_REGIME_META,
  FORNECEDORES_META,
  carregarEstadoMarkupPos,
  salvarEstadoMarkupPos,
  STORAGE_KEY_MARKUP_POS,
  type ClienteRegimeKey,
} from './markupPosCalculations'
import { lerEspelhoComprasCard03 } from './leituraCard03Compras'

describe('Blindagem da Calculadora de Markup Pós EC 132 (2027+) — Reestruturação por Regime do Cliente', () => {
  // =========================================================================
  // 1. BLINDAGEM DOS OUROS DO CARD 03 DA COMPRAS PARA CADA REGIME DE CLIENTE
  // =========================================================================
  describe('Leitura ao vivo do Card 03 da Compras (Fonte Única do Custo)', () => {
    it('Cliente LP: lê custos chancelados LP 1.116,63 · LR 1.051,73 · SNP 1.394,11 · SNH 1.413,33', () => {
      const espelhoLp = lerEspelhoComprasCard03('lp')

      // Ouros chancelados
      expect(espelhoLp.lp.custo2027).toBe(1116.63)
      expect(espelhoLp.lp.custoHoje).toBe(1051.73)
      expect(espelhoLp.lp.deltaPct).toBe(6.17)
      expect(espelhoLp.lp.motorOrigem).toBe('art12_pleno')

      expect(espelhoLp.lr.custo2027).toBe(1051.73)
      expect(espelhoLp.lr.motorOrigem).toBe('art12_pleno')

      // Compra de SN puro: motor Sessão SN com adquirente presumido (crédito restrito art. 23 LC 123)
      expect(espelhoLp.snp.custo2027).toBe(1394.11)
      expect(espelhoLp.snp.motorOrigem).toBe('sessao_sn')

      // Compra de SN híbrido: matriz Art. 12 (crédito financeiro lava CBS/IBS)
      expect(espelhoLp.snh.custo2027).toBe(1413.33)
      expect(espelhoLp.snh.motorOrigem).toBe('art12_pleno')
    })

    it('Cliente LR: lê custos chancelados LP 1.116,63 · LR 1.051,73 (Régua A neutra Δ 0,00%) · SNP 1.394,11/1.265,16 · SNH 1.413,33', () => {
      const espelhoLr = lerEspelhoComprasCard03('lr')

      expect(espelhoLr.lp.custo2027).toBe(1116.63)

      // Célula LR×LR Neutra da Régua A chancelada pela Adri
      expect(espelhoLr.lr.custo2027).toBe(1051.73)
      expect(espelhoLr.lr.custoHoje).toBe(1051.73)
      expect(espelhoLr.lr.deltaPct).toBe(0)

      // Compra de SN puro pelo LR: baseline HOJE credita PIS/COFINS
      expect(espelhoLr.snp.custo2027).toBe(1394.11)
      expect(espelhoLr.snp.custoHoje).toBe(1265.16)
      expect(espelhoLr.snp.motorOrigem).toBe('sessao_sn')

      expect(espelhoLr.snh.custo2027).toBe(1413.33)
    })

    it('Cliente SNP (Simples Puro): lê custos chancelados 4 Células LP×SNP 1.482,94 · LR×SNP 1.396,75 · SNP×SNP 1.413,33 · SNH×SNP 1.516,48', () => {
      const espelhoSnp = lerEspelhoComprasCard03('snp')

      // 4 Células: optante puro tem ZERO créditos (art. 13 §1º LC 123) -> Custo é a nota cheia 1.482,94
      expect(espelhoSnp.lp.custo2027).toBe(1482.94)
      expect(espelhoSnp.lp.motorOrigem).toBe('quatro_celulas_sn')

      // Fornecedor LR reprecifica pela Régua A preservando receita líquida -> custo 1.396,75
      expect(espelhoSnp.lr.custo2027).toBe(1396.75)
      expect(espelhoSnp.lr.motorOrigem).toBe('quatro_celulas_sn')

      // Sessão SN puro × puro (zero crédito)
      expect(espelhoSnp.snp.custo2027).toBe(1413.33)
      expect(espelhoSnp.snp.motorOrigem).toBe('sessao_sn')

      // Compra de SN híbrido: destaque vira custo integral (1.516,48)
      expect(espelhoSnp.snh.custo2027).toBe(1516.48)
    })

    it('Cliente SNH (Simples Híbrido): lê custos chancelados 4 Células LP×SNH 1.383,56 · LR×SNH 1.303,15 · SNP×SNH 1.413,33 · SNH×SNH 1.413,33', () => {
      const espelhoSnh = lerEspelhoComprasCard03('snh')

      // 4 Células: credita CBS/IBS (art. 41 LC 214) e NUNCA ICMS 18% -> 1.383,56
      expect(espelhoSnh.lp.custo2027).toBe(1383.56)
      expect(espelhoSnh.lp.motorOrigem).toBe('quatro_celulas_sn')

      // Fornecedor LR reprecifica pela Régua A -> custo 1.303,15
      expect(espelhoSnh.lr.custo2027).toBe(1303.15)
      expect(espelhoSnh.lr.motorOrigem).toBe('quatro_celulas_sn')

      // Compras de SNP e SNH no regime regular de CBS/IBS
      expect(espelhoSnh.snp.custo2027).toBe(1413.33)
      expect(espelhoSnh.snh.custo2027).toBe(1413.33)
    })
  })

  // =========================================================================
  // 2. BLINDAGEM DA FORMAÇÃO DO PREÇO — RÉGUA DO PREÇO FINAL EM DUAS CAMADAS
  //    (chancela Adri: Fator = (1+CBS+IBS)/(1−ICMS); Divisor = 1 − (DV+Margem)×Fator;
  //     CBS 10,4% · IBS 0,1% — PRS 76/2026; DV e Margem sobre o PREÇO FINAL)
  // =========================================================================
  describe('Formação do Preço nas Regras Markup por Regime do Cliente', () => {
    it('Cliente LP / LR: régua de duas camadas com ICMS transição (art. 12 §2º V + RC 32303/2025) e CBS 10,4% (PRS 76/2026)', () => {
      const res = calcularMarkupPosColuna({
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
        cbsRateEfetivo: 10.4,
        ibsRateEfetivo: 0.1,
        quantidadeVendidaEfetiva: 24,
      })

      expect(res.isSimples).toBe(false)
      expect(res.isSimplesHibrido).toBe(false)
      expect(res.clienteRegime).toBe('lp')

      // CAMADA 1 · Fator tributário = (1 + 0,104 + 0,001) / (1 − 0,18) = 1,3475609756...
      expect(res.fatorTributarioEfetivo).toBeCloseTo(1.34756098, 8)
      // CAMADA 2 · Divisor = 1 − (0 + 51,9%) × Fator = 1 − 0,69938415... = 0,30061585...
      expect(res.divisorPrincipal).toBeCloseTo(0.30061585, 8)
      expect(res.divisorSemIcms).toBe(res.divisorPrincipal)

      // BC IBS/CBS (base limpa) = 1116.63 / 0,30061585... = 3.714,47
      expect(res.baseCalculoIbsCbs).toBe(3714.47)
      // CBS 10,4% por fora = 386,30
      expect(res.cbsUnitario).toBe(386.3)
      // IBS 0,1% por fora = 3,71
      expect(res.ibsUnitario).toBe(3.71)
      // Valor sem ICMS = 3.714,47 + 386,30 + 3,71 = 4.104,48
      expect(res.valorSemIcms).toBe(4104.48)
      // Preço final = Base limpa exata × Fator = 5.005,48
      expect(res.precoVendaUnitario).toBe(5005.48)
      expect(res.totalNotaUnitario).toBe(5005.48)
      // ICMS por último com base incluindo CBS/IBS: 5.005,48 × 18% = 900,99
      expect(res.icmsUnitario).toBe(roundHalfUp(5005.48 * 0.18, 2))

      // Lucro realizado = 5.005,48 − 1.116,63 − 900,99 − 0 − 386,30 − 3,71 = 2.597,85
      expect(res.lucroUnitarioRealizado).toBe(2597.85)
    })

    it('Cliente SNP: segue sistemática do Simples Nacional Puro — DAS por dentro, NUNCA ICMS 18%', () => {
      const res = calcularMarkupPosColuna({
        key: 'lp',
        clienteRegime: 'snp',
        custoUnitario: 1482.94, // Custo do Card 03 para cliente SNP comprando de LP
        custoHoje: 1413.33,
        deltaCustoPct: 4.92,
        comprasLiquidasTotal: 44488.27,
        notaCompraTotal: 44488.27,
        fatorDvConsolidado: 1.0,
        somaDvPct: 0,
        margemLucroEfetiva: 51.9,
        icmsRateEfetivo: 18.0, // NÃO deve ser usado!
        cbsRateEfetivo: 10.4,
        ibsRateEfetivo: 0.1,
        quantidadeVendidaEfetiva: 24,
        simplesAnexo: 'anexo_1',
        simplesRbt12: 180000,
      })

      expect(res.isSimples).toBe(true)
      expect(res.isSimplesHibrido).toBe(false)
      expect(res.clienteRegime).toBe('snp')

      // Divisor SNP = 0,481 × (1 − alíquota efetiva 4%) = 0,46176
      expect(res.divisorPrincipal).toBeCloseTo(0.46176, 5)
      // Preço = 1.482,94 / 0,46176 = 3.211,50
      expect(res.precoVendaUnitario).toBe(3211.5)
      expect(res.totalNotaUnitario).toBe(3211.5)

      // DAS total 4% de 3.211,50 = 128,46
      expect(res.fatiasDas?.dasTotal).toBe(128.46)
      // ICMS dentro do DAS = 34% de 128,46 = 43,68 (NUNCA 18% = ~578 reais!)
      expect(res.icmsUnitario).toBe(43.68)
      expect(res.icmsUnitario).toBeLessThan(100)
      // Sem CBS/IBS por fora no Simples Puro
      expect(res.cbsUnitario).toBe(0)
      expect(res.ibsUnitario).toBe(0)
    })

    it('Cliente SNH: segue sistemática do Simples Nacional Híbrido — DAS híbrido 3,38% por dentro + CBS/IBS por fora', () => {
      const res = calcularMarkupPosColuna({
        key: 'lp',
        clienteRegime: 'snh',
        custoUnitario: 1383.56, // Custo do Card 03 para cliente SNH comprando de LP
        custoHoje: 1413.33,
        deltaCustoPct: -2.11,
        comprasLiquidasTotal: 41506.86,
        notaCompraTotal: 44488.27,
        fatorDvConsolidado: 1.0,
        somaDvPct: 0,
        margemLucroEfetiva: 51.9,
        icmsRateEfetivo: 18.0,
        cbsRateEfetivo: 10.4,
        ibsRateEfetivo: 0.1,
        quantidadeVendidaEfetiva: 24,
        simplesAnexo: 'anexo_1',
        simplesRbt12: 180000,
      })

      expect(res.isSimples).toBe(true)
      expect(res.isSimplesHibrido).toBe(true)
      expect(res.clienteRegime).toBe('snh')

      // Divisor SNH = 0,481 × (1 − 0,0338) = 0,4647422
      expect(res.divisorPrincipal).toBeCloseTo(0.4647422, 5)
      // Preço P = 1.383,56 / 0,4647422 = 2.977,05
      expect(res.precoVendaUnitario).toBe(2977.05)
      // ICMS da fração do DAS = 2.977,05 × 1,36% = 40,49
      expect(res.icmsUnitario).toBe(40.49)
      // Base CBS/IBS sem ICMS = 2.977,05 − 40,49 = 2.936,56
      expect(res.baseCalculoIbsCbs).toBe(2936.56)
      // CBS 10,4% por fora = 305,40
      expect(res.cbsUnitario).toBe(305.4)
      // IBS 0,1% por fora = 2,94
      expect(res.ibsUnitario).toBe(2.94)
      // Nota total = 2.977,05 + 305,40 + 2,94 = 3.285,39
      expect(res.totalNotaUnitario).toBe(3285.39)
    })
  })

  // =========================================================================
  // 3. CASO CANÔNICO DA RÉGUA DO PREÇO FINAL (chancela Adri) — R$ 3.519,88
  //    Custo 1.116,09 · DV 7,5% · Margem 35% · CBS 10,4% · IBS 0,1% · ICMS 18%
  // =========================================================================
  describe('Caso Canônico da Régua do Preço Final (chancela Adri)', () => {
    it('CANON ADRI: custo 1.116,09 · DV 7,5% · margem 35% -> preço final R$ 3.519,88 (fator 1,34756098 · divisor 0,42728659)', () => {
      const res = calcularMarkupPosColuna({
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
        icmsRateEfetivo: 18.0,
        cbsRateEfetivo: 10.4,
        ibsRateEfetivo: 0.1,
        quantidadeVendidaEfetiva: 24,
      })

      // Fator da Camada 1 = (1 + 0,104 + 0,001) / (1 − 0,18) = 1,3475609756...
      expect(res.fatorTributarioEfetivo).toBeCloseTo(1.34756098, 8)
      // Divisor da Camada 2 = 1 − (0,425 × 1,3475609756...) = 0,4272865853...
      expect(res.divisorPrincipal).toBeCloseTo(0.42728659, 8)

      // Base limpa = 1.116,09 / 0,4272865853... = 2.612,04
      expect(res.baseCalculoIbsCbs).toBe(2612.04)
      // CBS 10,4% por fora = 271,65
      expect(res.cbsUnitario).toBe(271.65)
      // IBS 0,1% por fora = 2,61
      expect(res.ibsUnitario).toBe(2.61)
      // Valor sem ICMS = 2.612,04 + 271,65 + 2,61 = 2.886,30
      expect(res.valorSemIcms).toBe(2886.3)
      // Preço final = R$ 3.519,88 — ouro chancelado pela Adri
      expect(res.precoVendaUnitario).toBe(3519.88)
      expect(res.totalNotaUnitario).toBe(3519.88)
      // ICMS = 3.519,88 × 18% = 633,58
      expect(res.icmsUnitario).toBe(633.58)
      // DV = 3.519,88 × 7,5% = 263,99
      expect(res.dvUnitarioTotal).toBe(263.99)
      // Lucro realizado = 3.519,88 − 1.116,09 − 633,58 − 263,99 − 271,65 − 2,61 = 1.231,96
      expect(res.lucroUnitarioRealizado).toBe(1231.96)
    })
  })

  // =========================================================================
  // 4. BLINDAGEM DA MATRIZ COMPLETA DE 16 COMBINAÇÕES (4 CLIENTES × 4 FORNECEDORES)
  // =========================================================================
  describe('Matriz 16 Combinações (4 Clientes × 4 Fornecedores)', () => {
    const clientes: ClienteRegimeKey[] = ['lp', 'lr', 'snp', 'snh']
    const fornecedores = ['lp', 'lr', 'snp', 'snh'] as const

    for (const cliente of clientes) {
      it(`Cliente ${cliente.toUpperCase()}: calcula todas as 4 combinações de fornecedor com custos válidos e preço derivado`, () => {
        const espelho = lerEspelhoComprasCard03(cliente)

        for (const forn of fornecedores) {
          const custo = espelho[forn]
          expect(custo.custo2027).toBeGreaterThan(0)
          expect(custo.comprasLiquidas2027).toBeGreaterThan(0)
          expect(custo.rotuloMotor).toBeDefined()

          const res = calcularMarkupPosColuna({
            key: forn,
            clienteRegime: cliente,
            custoUnitario: custo.custo2027,
            custoHoje: custo.custoHoje,
            deltaCustoPct: custo.deltaPct,
            comprasLiquidasTotal: custo.comprasLiquidas2027,
            notaCompraTotal: custo.notaCheia2027,
            fatorDvConsolidado: 1.0,
            somaDvPct: 0,
            margemLucroEfetiva: 51.9,
            icmsRateEfetivo: 18.0,
            cbsRateEfetivo: 10.4,
            ibsRateEfetivo: 0.1,
            quantidadeVendidaEfetiva: 24,
            simplesAnexo: 'anexo_1',
            simplesRbt12: 180000,
            custoInfo: custo,
          })

          expect(res.precoVendaUnitario).toBeGreaterThan(custo.custo2027)
          expect(res.totalNotaUnitario).toBeGreaterThanOrEqual(res.precoVendaUnitario)
          expect(res.totalNotaLote).toBe(roundHalfUp(res.totalNotaUnitario * 24, 2))
          expect(res.lucroUnitarioRealizado).toBeGreaterThan(0)
        }
      })
    }
  })

  // =========================================================================
  // 5. PERSISTÊNCIA: "UM SALVAMENTO, UMA PÁGINA" (CHAVE it_markup_pos_state_v1)
  // =========================================================================
  describe('Persistência e Metadados', () => {
    it('Persiste e carrega o clienteRegimeSelecionado na chave oficial', () => {
      // Mock do localStorage em ambiente de teste
      const mockStorage: Record<string, string> = {}
      const originalLocal = globalThis.localStorage

      // @ts-expect-error test mock
      globalThis.localStorage = {
        getItem: (k: string) => mockStorage[k] ?? null,
        setItem: (k: string, v: string) => {
          mockStorage[k] = v
        },
        removeItem: (k: string) => {
          delete mockStorage[k]
        },
      }

      salvarEstadoMarkupPos({
        clienteRegimeSelecionado: 'snp',
        fornecedorSelecionado: 'lr',
        icmsRateInput: 18,
        margemLucroInput: 45,
        margemPorCard: {
          lp: 50,
          lr: 45,
          snp: 40,
          snh: 35,
        },
        quantidadePorCard: {
          lp: 10,
          lr: 20,
          snp: 30,
          snh: 40,
        },
      })

      expect(mockStorage[STORAGE_KEY_MARKUP_POS]).toBeDefined()
      const estado = carregarEstadoMarkupPos()
      expect(estado?.clienteRegimeSelecionado).toBe('snp')
      expect(estado?.fornecedorSelecionado).toBe('lr')
      expect(estado?.margemLucroInput).toBe(45)
      expect(estado?.margemPorCard?.lr).toBe(45)
      expect(estado?.margemPorCard?.snp).toBe(40)
      expect(estado?.quantidadePorCard?.lp).toBe(10)
      expect(estado?.quantidadePorCard?.snh).toBe(40)

      globalThis.localStorage = originalLocal
    })

    it('CLIENTES_REGIME_META e FORNECEDORES_META contêm os 4 regimes com fundamentos', () => {
      expect(Object.keys(CLIENTES_REGIME_META)).toEqual(['lp', 'lr', 'snp', 'snh'])
      expect(Object.keys(FORNECEDORES_META)).toEqual(['lp', 'lr', 'snp', 'snh'])
      expect(CLIENTES_REGIME_META.lp.fundamento).toContain('LC 214/2025')
      expect(CLIENTES_REGIME_META.snh.fundamento).toContain('art. 41')
    })

    it('FORNECEDORES_META possui identificação visual didática chancelada pela Adri (Título CUSTOS DE ENTRADA + Subtítulo AQUISIÇÕES DE FORNECEDOR ...)', () => {
      expect(FORNECEDORES_META.lp.tituloCard).toBe('CUSTOS DE ENTRADA')
      expect(FORNECEDORES_META.lp.subtituloAquisicao).toBe(
        'AQUISIÇÕES DE FORNECEDOR LUCRO PRESUMIDO',
      )

      expect(FORNECEDORES_META.lr.tituloCard).toBe('CUSTOS DE ENTRADA')
      expect(FORNECEDORES_META.lr.subtituloAquisicao).toBe('AQUISIÇÕES DE FORNECEDOR LUCRO REAL')

      expect(FORNECEDORES_META.snp.tituloCard).toBe('CUSTOS DE ENTRADA')
      expect(FORNECEDORES_META.snp.subtituloAquisicao).toBe(
        'AQUISIÇÕES DE FORNECEDOR SIMPLES NACIONAL',
      )

      expect(FORNECEDORES_META.snh.tituloCard).toBe('CUSTOS DE ENTRADA')
      expect(FORNECEDORES_META.snh.subtituloAquisicao).toBe(
        'AQUISIÇÕES DE FORNECEDOR SIMPLES NACIONAL HÍBRIDO',
      )
    })
  })
})
