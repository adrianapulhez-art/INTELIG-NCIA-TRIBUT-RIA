import { useState, useMemo, useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  Calculator,
  ArrowRight,
  Sparkles,
  Info,
  Layers,
  FileText,
  Plus,
  Trash2,
  PackageCheck,
  ShoppingBag,
  CheckCircle2,
  AlertTriangle,
  UserCheck,
} from 'lucide-react'
import { PageHero } from '@/components/demo/PageHero'
import { MoneyInput } from '@/components/demo/MoneyInput'
import { DemoLayout } from '@/components/demo/DemoLayout'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { useTaxContext } from '@/contexts/TaxContext'
import { formatBRL, formatNumberBR, formatPercentBR } from '@/lib/taxCalculations'
import { CASO_CANONICO_ART12, type CmvArt12Input } from '@/lib/art12Calculations'
import {
  roundHalfUp,
  calcularSessaoSN,
  PERFIL_SN_NOTA_PADRAO,
  type PerfilSN,
} from '@/lib/art12SnCalculations'
import {
  montarItensIntegracao,
  derivarCasoUnitario,
  type ItemIntegracaoArt12,
} from '@/lib/integracaoComprasArt12'
import {
  calcularMarkupPosColuna,
  carregarEstadoMarkupPos,
  salvarEstadoMarkupPos,
  ANO_VIGENCIA_MARKUP_POS,
  type DespesaVariavelVenda,
  type FornecedorPosKey,
  FORNECEDORES_META,
  type ClienteRegimeKey,
  CLIENTES_REGIME_META,
  type MarkupPosColunaResultado,
} from '@/lib/markupPosCalculations'
import { lerEspelhoComprasCard03, obterPerfilSessaoOuChancela } from '@/lib/leituraCard03Compras'
// PERFIL_SN_DESTACADOS_OURO NÃO é usado aqui: a exibição dos percentuais só aparece com
// sessão gravada (regra Adri — sem valores exemplo pré-preenchidos).
import { carregarConfigSessaoSN } from '@/lib/art12SnCalculations'
import { getNamespacedKey } from '@/lib/scenarioStorage'

/** Constantes de referência chanceladas pela Adri (proteção de ouro) */
export const REFERENCIAS_MARKUP_POS = {
  ICMS_PADRAO_PCT: 18.0, // Fator 0,8200
  // CBS 2027 fixada pelo Senado (PRS 76/2026, de 09/12/2026 — LC 214 art. 349 §14):
  // referência 10,5% · alíquota-PADRÃO 10,4% (redução de 0,1 p.p. que compensa o IBS 0,1% em 2027-2028)
  CBS_REFERENCIA_PCT: 10.5, // alíquota de referência fixada (PRS 76/2026)
  CBS_PADRAO_PCT: 10.4, // alíquota-PADRÃO aplicável em 2027 (por fora)
  IBS_PADRAO_PCT: 0.1, // 0,10% por fora (alíquota-teste LC 214 art. 346)
  MARGEM_PADRAO_PCT: 51.9, // 51,90% chancelada pré-reforma
  QUANTIDADE_PADRAO: 24, // 24 un. caso canônico
} as const

/** Percentual com 4 casas no padrão BR (ex.: 2,5376%) — exibição dos percentuais do DAS */
const pct4br = (v: number) => `${v.toFixed(4).replace('.', ',')}%`

export function MarkupPosPage() {
  const {
    purchasesItems,
    markupProducts,
    simplesAnexo,
    simplesRbt12,
    effectiveSimplesRbt12,
    cenarioAtivo,
  } = useTaxContext()

  // --------------------------------------------------------------------------
  // 1. PRODUTO ATIVO (extraído automaticamente da Calculadora Markup pré-reforma)
  // --------------------------------------------------------------------------
  const produtoAtivo = useMemo(() => {
    if (!markupProducts || markupProducts.length === 0) return null
    const comDados = markupProducts.find((p) => p.name && p.name.trim().length > 0)
    return comDados || markupProducts[0]
  }, [markupProducts])

  const temProdutoAtivo = Boolean(
    produtoAtivo && produtoAtivo.name && produtoAtivo.name.trim().length > 0,
  )

  // --------------------------------------------------------------------------
  // 2. EIXO — CUSTO DO ADQUIRENTE (leitura ao vivo do Card 03 da página Compras)
  // --------------------------------------------------------------------------
  const { casoUnitario } = useMemo(() => {
    const itens = montarItensIntegracao(purchasesItems || [])
    const caso = derivarCasoUnitario(itens)
    return { itensOrigem: itens, casoUnitario: caso }
  }, [purchasesItems])

  const temComprasAtivas = Boolean(
    casoUnitario.input && casoUnitario.item && casoUnitario.item.valorNota > 0,
  )

  const inputEfetivo: CmvArt12Input = temComprasAtivas ? casoUnitario.input! : CASO_CANONICO_ART12
  const itemEfetivo: ItemIntegracaoArt12 | undefined = temComprasAtivas
    ? casoUnitario.item!
    : undefined

  const cenarioId = cenarioAtivo?.id ?? null

  // --------------------------------------------------------------------------
  // 2.1 BADGE DO ITEM LIDO — rastreabilidade da fonte (Item N da tela do Card 03)
  // N = numeração EXIBIDA na tela da Calculadora de Compras (linha idx+1), a
  // mesma que o contador vê; o nome do item desambigua caso a numeração interna
  // diverja da linha da tabela.
  // --------------------------------------------------------------------------
  const itemLidoNumeroNaTela = useMemo(() => {
    if (!itemEfetivo) return null
    const idx = (purchasesItems || []).findIndex((p) => p.id === itemEfetivo.id)
    return idx >= 0 ? idx + 1 : null
  }, [itemEfetivo, purchasesItems])
  const itemLidoNome = itemEfetivo?.name?.trim() || null

  // --------------------------------------------------------------------------
  // 3. PERSISTÊNCIA DOS VALORES DIGITADOS (POLÍTICA: "UM SALVAMENTO, UMA PÁGINA")
  // --------------------------------------------------------------------------
  const estadoSalvoInicial = useMemo(() => carregarEstadoMarkupPos(cenarioId), [cenarioId])

  // Seletor LP/LR/SNP/SNH = REGIME DO CLIENTE DO CONTADOR (chancela Adri)
  const [clienteRegime, setClienteRegime] = useState<ClienteRegimeKey>(
    estadoSalvoInicial?.clienteRegimeSelecionado ?? 'lp',
  )

  // Fornecedor em foco (para detalhamento/destaque)
  const [fornecedorSelecionado, setFornecedorSelecionado] = useState<FornecedorPosKey>(
    estadoSalvoInicial?.fornecedorSelecionado ?? 'lp',
  )

  // Despesas variáveis de venda (DV) — lista persistida, vazia ao primeiro acesso
  const [despesasVariaveis, setDespesasVariaveis] = useState<DespesaVariavelVenda[]>(
    estadoSalvoInicial?.despesasVariaveis ?? [],
  )

  const handleAddDv = () => {
    const novoId = `dv-${Date.now()}`
    setDespesasVariaveis((prev) => [...prev, { id: novoId, descricao: '', aliquota: undefined }])
  }

  const handleUpdateDv = (
    id: string,
    campo: 'descricao' | 'aliquota',
    valor: string | number | undefined,
  ) => {
    setDespesasVariaveis((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item
        if (campo === 'aliquota') {
          return {
            ...item,
            aliquota: typeof valor === 'number' ? Math.max(0, valor) : undefined,
          }
        }
        return { ...item, descricao: String(valor ?? '') }
      }),
    )
  }

  const handleRemoveDv = (id: string) => {
    setDespesasVariaveis((prev) => prev.filter((item) => item.id !== id))
  }

  const somaDvPct = useMemo(() => {
    return despesasVariaveis.reduce((acc, curr) => acc + (curr.aliquota ?? 0), 0)
  }, [despesasVariaveis])

  const fatorDvConsolidado = useMemo(() => {
    let f = 1
    for (const dv of despesasVariaveis) {
      const aliq = dv.aliquota ?? 0
      f *= Math.max(0, 1 - aliq / 100)
    }
    return f
  }, [despesasVariaveis])

  // --------------------------------------------------------------------------
  // 4. TRIBUTOS & PARÂMETROS EDITÁVEIS (Nascem vazios; motor usa valores de referência)
  // --------------------------------------------------------------------------
  const [icmsRateInput, setIcmsRateInput] = useState<number | undefined>(
    estadoSalvoInicial?.icmsRateInput,
  )
  const icmsRateEfetivo = icmsRateInput ?? REFERENCIAS_MARKUP_POS.ICMS_PADRAO_PCT
  const fatorIcms = useMemo(() => Math.max(0, 1 - icmsRateEfetivo / 100), [icmsRateEfetivo])

  const [cbsRateInput, setCbsRateInput] = useState<number | undefined>(
    estadoSalvoInicial?.cbsRateInput,
  )
  const cbsRateEfetivo = cbsRateInput ?? REFERENCIAS_MARKUP_POS.CBS_PADRAO_PCT

  const [ibsRateInput, setIbsRateInput] = useState<number | undefined>(
    estadoSalvoInicial?.ibsRateInput,
  )
  const ibsRateEfetivo = ibsRateInput ?? REFERENCIAS_MARKUP_POS.IBS_PADRAO_PCT

  const margemReferencia = useMemo(() => {
    if (produtoAtivo && produtoAtivo.margin && produtoAtivo.margin > 0) {
      return produtoAtivo.margin
    }
    return REFERENCIAS_MARKUP_POS.MARGEM_PADRAO_PCT
  }, [produtoAtivo])

  const quantidadeReferencia = useMemo(() => {
    if (produtoAtivo && produtoAtivo.quantity && produtoAtivo.quantity > 0) {
      return produtoAtivo.quantity
    }
    return REFERENCIAS_MARKUP_POS.QUANTIDADE_PADRAO
  }, [produtoAtivo])

  // Margem e Quantidade individuais por card (LP, LR, SNP, SNH)
  // Migração suave: se houver estado legado com valores globais, adota como base inicial
  const [margemPorCard, setMargemPorCard] = useState<Record<FornecedorPosKey, number | undefined>>(
    () => {
      const salvo = estadoSalvoInicial?.margemPorCard
      const legada = estadoSalvoInicial?.margemLucroInput
      return {
        lp: salvo?.lp ?? legada,
        lr: salvo?.lr ?? legada,
        snp: salvo?.snp ?? legada,
        snh: salvo?.snh ?? legada,
      }
    },
  )

  const [quantidadePorCard, setQuantidadePorCard] = useState<
    Record<FornecedorPosKey, number | undefined>
  >(() => {
    const salvo = estadoSalvoInicial?.quantidadePorCard
    const legada = estadoSalvoInicial?.quantidadeVendidaInput
    return {
      lp: salvo?.lp ?? legada,
      lr: salvo?.lr ?? legada,
      snp: salvo?.snp ?? legada,
      snh: salvo?.snh ?? legada,
    }
  })

  const handleUpdateMargemCard = (key: FornecedorPosKey, val: number | undefined) => {
    setMargemPorCard((prev) => ({ ...prev, [key]: val }))
  }

  const handleUpdateQuantidadeCard = (key: FornecedorPosKey, val: number | undefined) => {
    setQuantidadePorCard((prev) => ({ ...prev, [key]: val }))
  }

  // Atualiza estados quando o cenário ativo é alterado
  useEffect(() => {
    const estado = carregarEstadoMarkupPos(cenarioId)
    setClienteRegime(estado?.clienteRegimeSelecionado ?? 'lp')
    setFornecedorSelecionado(estado?.fornecedorSelecionado ?? 'lp')
    setDespesasVariaveis(estado?.despesasVariaveis ?? [])
    setIcmsRateInput(estado?.icmsRateInput)
    setCbsRateInput(estado?.cbsRateInput)
    setIbsRateInput(estado?.ibsRateInput)
    setMargemPorCard({
      lp: estado?.margemPorCard?.lp ?? estado?.margemLucroInput,
      lr: estado?.margemPorCard?.lr ?? estado?.margemLucroInput,
      snp: estado?.margemPorCard?.snp ?? estado?.margemLucroInput,
      snh: estado?.margemPorCard?.snh ?? estado?.margemLucroInput,
    })
    setQuantidadePorCard({
      lp: estado?.quantidadePorCard?.lp ?? estado?.quantidadeVendidaInput,
      lr: estado?.quantidadePorCard?.lr ?? estado?.quantidadeVendidaInput,
      snp: estado?.quantidadePorCard?.snp ?? estado?.quantidadeVendidaInput,
      snh: estado?.quantidadePorCard?.snh ?? estado?.quantidadeVendidaInput,
    })
  }, [cenarioId])

  // Efeito de persistência: preserva seleções e valores digitados (Política Adri: um salvamento, uma página)
  useEffect(() => {
    salvarEstadoMarkupPos(
      {
        despesasVariaveis,
        icmsRateInput,
        cbsRateInput,
        ibsRateInput,
        margemPorCard,
        quantidadePorCard,
        fornecedorSelecionado,
        clienteRegimeSelecionado: clienteRegime,
      },
      cenarioId,
    )
  }, [
    despesasVariaveis,
    icmsRateInput,
    cbsRateInput,
    ibsRateInput,
    margemPorCard,
    quantidadePorCard,
    fornecedorSelecionado,
    clienteRegime,
    cenarioId,
  ])

  // Parâmetros do Simples Nacional vindos do TaxContext
  const simplesAnexoAtivo = simplesAnexo || 'anexo_1'
  const simplesRbt12Ativo = effectiveSimplesRbt12 > 0 ? effectiveSimplesRbt12 : simplesRbt12 || 0

  // --------------------------------------------------------------------------
  // 5. LEITURA AO VIVO DO CARD 03 DA COMPRAS PARA O REGIME DO CLIENTE ESCOLHIDO
  // FONTE ÚNICA DO CUSTO: não recalcula custo; consome os 4 motores da Compras
  // O lado da compra usa a mesma CBS da página Compras (chave it_reforma_cbs_aliquota_v1); sem valor gravado, o espelho usa a referência oficial 2027 (undefined = não sobrescreve).
  // e NUNCA recebe cbsRateOverride / ibsRateOverride da venda.
  // --------------------------------------------------------------------------
  // Caminho IGUALADO ao da blindagem (card03IntegracaoOuro.test.ts): a leitura do espelho
  // NÃO recebe override de CBS. A chave 'it_reforma_cbs_aliquota_v1' era uma chave fantasma
  // que sobrevivia ao reset e fazia a PÁGINA calcular com uma alíquota diferente da do TESTE —
  // exatamente a divergência "teste passa, tela mostra outro número". O parâmetro do espelho
  // passa a ser sempre o do cronograma oficial 2027, como no teste.
  const sessaoSnConfig = useMemo(() => carregarConfigSessaoSN(cenarioId), [cenarioId])
  // CBS DE ENTRADA: a MESMA que a Calculadora de Compras usa no campo do topo
  // (namespaced it_cbs_<cenarioId>, editável em 2027/2028). Esse campo alimenta as
  // células do ambiente do FORNECEDOR na Compras; ler outra fonte aqui fazia o
  // Markup divergir da tela ao lado quando o contador digita uma projeção própria.
  // Ordem: campo do topo da Compras -> CBS da Sessão SN -> referência 2027 do motor.
  const cbsTopoCompras = useMemo(() => {
    try {
      const key = getNamespacedKey('cbs', cenarioId)
      let raw = window.localStorage.getItem(key)
      if (!raw && (!cenarioId || cenarioId === 'default')) {
        raw = window.localStorage.getItem('it_reforma_cbs_aliquota_v1')
      }
      if (!raw) return undefined
      const v = Number(raw)
      return Number.isFinite(v) && v > 0 ? v : undefined
    } catch {
      return undefined
    }
  }, [cenarioId])
  const cbsComprasEfetiva: number | undefined = cbsTopoCompras ?? sessaoSnConfig?.cbsAliquotaPct
  const perfilSnSessao = useMemo(() => obterPerfilSessaoOuChancela(), [sessaoSnConfig])

  const espelhoCard03Compras = useMemo(() => {
    return lerEspelhoComprasCard03(clienteRegime, {
      item: itemEfetivo,
      inputPleno: inputEfetivo,
      cbsAliquotaPct: cbsComprasEfetiva,
      perfilSN: perfilSnSessao,
    })
  }, [clienteRegime, itemEfetivo, inputEfetivo, cbsComprasEfetiva, perfilSnSessao])

  // --------------------------------------------------------------------------
  // 5.1 CARD SNP — PERCENTUAIS DA PARCELA CREDITÁVEL DO DAS (ICMS/CBS/IBS)
  // Mesma chamada do cano leituraCard03Compras (calcularSessaoSN com o perfil
  // normalizado da Sessão SN, adquirente 'presumido' — ramo Cliente LP, LC 123
  // art. 23 §1º/§2º c/c LC 214 art. 47 §9º II), usada aqui APENAS para EXIBIR
  // os percentuais com a origem rotulada ("da nota" × "estimativa da tabela"),
  // como no card do art. 23 da /demo/reforma. Nenhuma constante: com a sessão
  // gravada os percentuais são derivados do perfil vivo (frações da tabela ×
  // alíquota efetiva, ou os percentuais informados na nota); SEM sessão gravada
  // o card nasce vazio/zerado (regra permanente da Adri). O cálculo do custo, o
  // Fator e o gross-up (Parte B) permanecem intocados no cano.
  // --------------------------------------------------------------------------
  const normalizarPctNotaDisplay = (perfilBase: PerfilSN, tributo: 'icms' | 'cbs' | 'ibs') => {
    const origemNota =
      perfilBase.origem === 'nota' || (perfilBase.modo === 'nota' && perfilBase.origem !== 'tabela')
    if (origemNota) {
      const direto =
        tributo === 'icms'
          ? perfilBase.icmsNotaPct
          : tributo === 'cbs'
            ? perfilBase.cbsNotaPct
            : perfilBase.ibsNotaPct
      if (direto > 0) return direto
    }
    const efetiva = perfilBase.efetivaPct || PERFIL_SN_NOTA_PADRAO.efetivaPct
    const frac =
      tributo === 'icms'
        ? (perfilBase.icmsFracPct ?? PERFIL_SN_NOTA_PADRAO.icmsFracPct)
        : tributo === 'cbs'
          ? (perfilBase.cbsFracPct ?? PERFIL_SN_NOTA_PADRAO.cbsFracPct)
          : (perfilBase.ibsFracPct ?? PERFIL_SN_NOTA_PADRAO.ibsFracPct)
    return Number(((efetiva * frac) / 100).toFixed(5))
  }

  const percentuaisParcelaCreditavelSnp = useMemo(() => {
    if (!sessaoSnConfig || !temComprasAtivas || !itemEfetivo) return null
    // Construção do perfil IDÊNTICA à do cano (leituraCard03Compras → perfilSN):
    const perfilDisplay: PerfilSN = {
      ...PERFIL_SN_NOTA_PADRAO,
      ...perfilSnSessao,
      icmsNotaPct: normalizarPctNotaDisplay(perfilSnSessao, 'icms'),
      cbsNotaPct: normalizarPctNotaDisplay(perfilSnSessao, 'cbs'),
      ibsNotaPct: normalizarPctNotaDisplay(perfilSnSessao, 'ibs'),
    }
    const res = calcularSessaoSN(itemEfetivo, perfilDisplay, 'presumido')
    return {
      origemRotulo: res.origemRotulo,
      base: res.baseDasUtilizada6,
      icmsPct: res.icmsPct,
      cbsPct: res.cbsPct,
      ibsPct: res.ibsPct,
      efetivaPct: res.efetivaPct,
      irpjCsllCppPct: res.irpjCsllCppPct,
      icmsValor: res.icmsNota,
      cbsValor: res.cbsDAS,
      ibsValor: res.ibsDAS,
      parcelaTotal: res.parcelaCreditavelTotal,
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessaoSnConfig, temComprasAtivas, itemEfetivo, perfilSnSessao])

  // --------------------------------------------------------------------------
  // 6. DERIVAÇÃO DA FORMAÇÃO DO PREÇO DE VENDA NAS REGRAS MARKUP DO CLIENTE
  // Cada coluna tem sua própria margem de lucro e quantidade vendida independentes
  // --------------------------------------------------------------------------
  const simulacaoQuatroColunas = useMemo(() => {
    const keys: FornecedorPosKey[] = ['lp', 'lr', 'snp', 'snh']
    return keys.map((key) => {
      const custoInfo = espelhoCard03Compras[key]
      const margemDigitada = margemPorCard[key]
      const margemEfetivaCard = margemDigitada ?? margemReferencia

      const qtdDigitada = quantidadePorCard[key]
      const quantidadeEfetivaCard =
        qtdDigitada !== undefined && qtdDigitada > 0
          ? Math.round(qtdDigitada)
          : quantidadeReferencia

      // ETAPA 1 (chancela Adri): nas células com FORNECEDOR SNP — SNP×LP, SNP×LR,
      // SNP×SNP e SNP×SNH — o Fator do gross-up por dentro lê os percentuais do
      // DAS da SESSÃO viva do Card 03 (parcela creditável art. 23), com origem
      // rotulada. Sem sessão gravada: nada é passado — campos vazios, sem valores
      // exemplo (regra permanente da Adri).
      const percentualDasSessao =
        key === 'snp' && percentuaisParcelaCreditavelSnp
          ? {
              origemRotulo: percentuaisParcelaCreditavelSnp.origemRotulo,
              icmsPct: percentuaisParcelaCreditavelSnp.icmsPct,
              cbsPct: percentuaisParcelaCreditavelSnp.cbsPct,
              ibsPct: percentuaisParcelaCreditavelSnp.ibsPct,
              irpjCsllCppPct: percentuaisParcelaCreditavelSnp.irpjCsllCppPct,
              efetivaPct: percentuaisParcelaCreditavelSnp.efetivaPct,
              parcelaCreditavelPct:
                percentuaisParcelaCreditavelSnp.icmsPct +
                percentuaisParcelaCreditavelSnp.cbsPct +
                percentuaisParcelaCreditavelSnp.ibsPct,
            }
          : undefined
      return calcularMarkupPosColuna({
        key,
        clienteRegime,
        custoUnitario: custoInfo.custo2027,
        custoHoje: custoInfo.custoHoje,
        deltaCustoPct: custoInfo.deltaPct,
        comprasLiquidasTotal: custoInfo.comprasLiquidas2027,
        notaCompraTotal: custoInfo.notaCheia2027,
        fatorDvConsolidado,
        somaDvPct,
        margemLucroEfetiva: margemEfetivaCard,
        icmsRateEfetivo,
        cbsRateEfetivo,
        ibsRateEfetivo,
        quantidadeVendidaEfetiva: quantidadeEfetivaCard,
        simplesAnexo: simplesAnexoAtivo,
        simplesRbt12: simplesRbt12Ativo,
        effectiveSimplesRbt12,
        custoInfo,
        percentualDasSessao,
      })
    })
  }, [
    espelhoCard03Compras,
    clienteRegime,
    percentuaisParcelaCreditavelSnp,
    margemPorCard,
    quantidadePorCard,
    margemReferencia,
    quantidadeReferencia,
    fatorDvConsolidado,
    somaDvPct,
    icmsRateEfetivo,
    cbsRateEfetivo,
    ibsRateEfetivo,
    simplesAnexoAtivo,
    simplesRbt12Ativo,
    effectiveSimplesRbt12,
  ])

  // Estado do diálogo de memória de cálculo detalhada
  const [modalMemoriaFornecedor, setModalMemoriaFornecedor] = useState<FornecedorPosKey | null>(
    null,
  )
  const itemMemoriaAtivo: MarkupPosColunaResultado | null = useMemo(() => {
    if (!modalMemoriaFornecedor) return null
    return simulacaoQuatroColunas.find((s) => s.key === modalMemoriaFornecedor) || null
  }, [modalMemoriaFornecedor, simulacaoQuatroColunas])

  // Régua chancela Adri da célula LP × SNP, lida do espelho do motor (nada recalculado aqui)
  const memoriaReguaSnp = useMemo(() => {
    if (
      !itemMemoriaAtivo ||
      itemMemoriaAtivo.clienteRegime !== 'lp' ||
      itemMemoriaAtivo.key !== 'snp'
    )
      return null
    const parcela = roundHalfUp(
      itemMemoriaAtivo.notaCompraTotal - itemMemoriaAtivo.comprasLiquidasTotal,
      2,
    )
    const qtdCompra = Math.max(
      1,
      Math.round(itemMemoriaAtivo.comprasLiquidasTotal / (itemMemoriaAtivo.custoUnitario || 1)),
    )
    return {
      parcela,
      qtdCompra,
      creditoUn: roundHalfUp(parcela / qtdCompra, 2),
      linhas: itemMemoriaAtivo.custoInfo?.linhasMemoriaCusto ?? [],
    }
  }, [itemMemoriaAtivo])

  const clienteMetaAtiva = CLIENTES_REGIME_META[clienteRegime]

  // Alíquota DAS efetiva do ramo SN (chancela Adri): fração do anexo informada na nota
  // (LC 123/2006 art. 23 §1º/§2º c/c LC 214/2025 art. 47 §9º II) — NUNCA ICMS 18% cheia.
  const fatiasDasSnpColuna = simulacaoQuatroColunas.find((c) => c.key === 'snp')?.fatiasDas
  const fatiasDasSnhColuna = simulacaoQuatroColunas.find((c) => c.key === 'snh')?.fatiasDas
  const aliquotaDasSnpPct = fatiasDasSnpColuna?.aliquotaTotalPct ?? 4
  const aliquotaDasHibridoPct = fatiasDasSnhColuna?.aliquotaTotalPct ?? 3.38
  const fatorDasHibridoLive = Math.max(0.0001, 1 - aliquotaDasHibridoPct / 100)

  return (
    <DemoLayout currentTab="markup-pos">
      <div className="space-y-6">
        {/* PageHero no padrão visual nobre IT */}
        <PageHero
          title="CALCULADORA DE MARKUP — PÓS EC 132"
          subtitle="Formação do Preço de Venda Pós-Reforma Tributária (2027+): Eixo no Novo Custo do Adquirente (Card 03 Compras), despesas variáveis editáveis e regras tributárias derivadas por regime do cliente."
          badge="ETAPA 6 · PRECIFICAÇÃO E MARKUP PÓS-REFORMA"
          icon={Calculator}
        />

        {/* ========================================================================= */}
        {/* SELETOR PRINCIPAL: REGIME DO CLIENTE DO CONTADOR (LP / LR / SNP / SNH)   */}
        {/* ========================================================================= */}
        <div className="rounded-2xl border-2 border-[#b87c14]/40 bg-gradient-to-r from-[#fbf8f2] via-white to-[#fdf9f1] p-5 shadow-sm space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-900/10 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-b from-[#261502] to-[#472704] text-amber-200 flex items-center justify-center font-black text-sm shadow-xs">
                <UserCheck className="w-5 h-5 text-amber-300" />
              </div>
              <div>
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#b87c14] block">
                  Regime do Cliente do Contador (Adquirente / Vendedor)
                </span>
                <h3 className="text-base font-black text-[#261502] tracking-tight">
                  Selecione o Regime Tributário do Seu Cliente:
                </h3>
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100/90 text-[#3b2405] text-xs font-mono font-bold border border-amber-300 shadow-2xs">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#b87c14]" />
              {clienteMetaAtiva.rotulo}
            </span>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed font-sans">
            O seletor abaixo define a <strong>perspectiva tributária do cliente</strong>. Para cada
            regime selecionado, a calculadora lê automaticamente do <strong>Card 03</strong> da
            Calculadora de Compras os 4 custos de aquisição por fornecedor (LP, LR, SNP e SNH) e
            deriva as regras de formação do preço de venda (ICMS da transição com CBS/IBS por fora
            para LP/LR ou sistemática do Simples Nacional DAS para SNP/SNH).
          </p>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
            {(['lp', 'lr', 'snp', 'snh'] as const).map((key) => {
              const ativo = clienteRegime === key
              const meta = CLIENTES_REGIME_META[key]
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setClienteRegime(key)}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                    ativo
                      ? 'border-[#b87c14] bg-gradient-to-b from-[#fff9eb] via-white to-[#faeccb] shadow-md ring-2 ring-[#b87c14]/40 -translate-y-0.5'
                      : 'border-slate-200 bg-white hover:border-amber-300 hover:bg-amber-50/40 shadow-2xs'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span
                      className={`px-2.5 py-0.5 rounded text-xs font-mono font-black uppercase ${
                        ativo
                          ? 'bg-[#261502] text-amber-200'
                          : 'bg-slate-100 text-slate-700 border border-slate-200'
                      }`}
                    >
                      {meta.sigla}
                    </span>
                    {ativo && (
                      <span className="text-[10px] font-mono font-bold text-amber-900 bg-amber-200/80 px-1.5 py-0.5 rounded border border-amber-400">
                        Selecionado
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-bold text-[#261502] leading-tight block">
                    {meta.rotulo.replace('Cliente ', '')}
                  </span>
                  <span className="text-[10px] text-slate-500 font-mono line-clamp-2 mt-1 leading-tight">
                    {meta.descricao}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* ========================================================================= */}
        {/* AVISOS DE INTEGRAÇÃO / SINALIZAÇÃO DE SESSÃO                              */}
        {/* ========================================================================= */}
        {!temProdutoAtivo && (
          <div className="rounded-xl border border-amber-400/60 bg-amber-50/90 p-4 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-amber-100 text-[#5c3e06]">
                <PackageCheck className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#3b2405]">
                  Nenhum Produto Ativo na Calculadora Markup Pré-Reforma
                </h4>
                <p className="text-xs text-slate-600 mt-0.5">
                  Esta calculadora extrai automaticamente o produto ativo da Calculadora de Markup.
                  Crie ou selecione um produto para vincular as descrições e margens planejadas.
                </p>
              </div>
            </div>
            <Button
              asChild
              size="sm"
              className="bg-gradient-to-b from-[#ffd966] via-[#f5b014] to-[#8f5204] text-[#1a0c01] font-bold text-xs shadow-xs hover:brightness-110 cursor-pointer whitespace-nowrap"
            >
              <Link to="/demo/markup">
                Ir para Markup <ArrowRight className="w-3.5 h-3.5 ml-1" />
              </Link>
            </Button>
          </div>
        )}

        {!temComprasAtivas && (
          <div className="rounded-2xl border-2 border-dashed border-amber-400 bg-gradient-to-r from-amber-50/90 via-[#fffdf9] to-amber-50/70 p-5 shadow-sm space-y-3">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="p-2.5 rounded-xl bg-amber-200/80 text-[#422806] shrink-0 shadow-xs">
                  <ShoppingBag className="w-6 h-6 text-[#8f5204]" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-amber-200/90 text-[#422806] border border-amber-300">
                      Sessão Limpa / Aguardando Dados
                    </span>
                  </div>
                  <h4 className="text-sm font-black uppercase tracking-wide text-[#261502] mt-1">
                    Nenhum Item Ativo na Calculadora de Compras
                  </h4>
                  <p className="text-xs text-slate-600 mt-1 max-w-2xl leading-relaxed">
                    A Calculadora de Markup Pós-Reforma é integrada <strong>ao vivo</strong> com a
                    Calculadora de Compras (Card 03). Como a lista de compras está vazia ou foi
                    limpa, os cards abaixo aguardam a entrada de dados reais para formar o preço de
                    venda.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto">
                <Button
                  asChild
                  size="sm"
                  className="bg-gradient-to-b from-[#ffd966] via-[#f5b014] to-[#8f5204] text-[#1a0c01] font-bold text-xs shadow-xs hover:brightness-110 cursor-pointer whitespace-nowrap flex-1 sm:flex-initial"
                >
                  <Link to="/demo/reforma">
                    Alimentar Compras <ArrowRight className="w-3.5 h-3.5 ml-1" />
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* PARÂMETROS EDITÁVEIS: DESPESAS VARIÁVEIS E TRIBUTOS NA SAÍDA             */}
        {/* (Margem e Quantidade agora são individuais por card de fornecedor)        */}
        {/* ========================================================================= */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* CARD 01: DESPESAS VARIÁVEIS DE VENDA (DV) */}
          <div className="rounded-2xl border border-amber-300/70 bg-white p-5 shadow-sm space-y-4 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex items-center justify-between border-b border-amber-900/10 pb-2.5">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded bg-[#261502] text-amber-200 text-xs font-bold font-mono flex items-center justify-center">
                    DV
                  </div>
                  <div>
                    <h4 className="text-xs font-black uppercase text-[#261502] tracking-wider">
                      Despesas Variáveis (DV)
                    </h4>
                    <span className="text-[10px] text-slate-500 font-mono">
                      Fator redutor consolidado (1 − %)
                    </span>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleAddDv}
                  className="h-7 text-xs border-amber-300 text-[#3b2405] hover:bg-amber-50 font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 mr-1" /> Adicionar
                </Button>
              </div>

              {/* Lista de DVs editáveis (nascem vazias) */}
              {despesasVariaveis.length === 0 ? (
                <div className="rounded-xl border border-dashed border-amber-300/80 bg-amber-50/40 p-4 text-center space-y-2">
                  <p className="text-xs text-slate-600 font-mono leading-relaxed">
                    Nenhuma despesa variável configurada. A lista nasce vazia para digitação manual
                    (ex.: Frete 3,00%, Comissão 2,00%, Maquininha 2,50%).
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleAddDv}
                    className="h-8 text-xs bg-gradient-to-b from-[#ffd966] via-[#f5b014] to-[#8f5204] text-[#1a0c01] font-bold shadow-xs hover:brightness-110 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 mr-1" /> Adicionar despesa variável
                  </Button>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
                  {despesasVariaveis.map((dv) => {
                    const fatorDerivado = Math.max(0, 1 - (dv.aliquota ?? 0) / 100)
                    return (
                      <div
                        key={dv.id}
                        className="rounded-lg border border-slate-200 bg-slate-50/80 p-2.5 flex items-center gap-2.5"
                      >
                        <input
                          type="text"
                          value={dv.descricao}
                          onChange={(e) => handleUpdateDv(dv.id, 'descricao', e.target.value)}
                          placeholder="Ex.: Frete, Cartão, Comissão..."
                          className="flex-1 min-w-[120px] h-9 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-md px-2.5 py-1.5 focus:outline-[#b87c14]"
                        />

                        <div className="w-28 shrink-0">
                          <MoneyInput
                            value={dv.aliquota}
                            onChange={(val) => handleUpdateDv(dv.id, 'aliquota', val)}
                            decimals={2}
                            placeholder="0,00"
                            className="h-9 text-xs font-mono font-bold text-right field-input-brown text-[#261502]"
                            suffix="%"
                          />
                        </div>

                        <div className="w-20 text-right shrink-0">
                          <span className="text-[9px] font-mono text-slate-400 block uppercase">
                            Fator
                          </span>
                          <span className="text-xs font-mono font-bold text-[#3b2405]">
                            {fatorDerivado.toFixed(4)}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRemoveDv(dv.id)}
                          className="text-slate-400 hover:text-rose-600 p-1.5 cursor-pointer transition-colors rounded hover:bg-rose-50 shrink-0"
                          title="Remover despesa variável"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Totalizadores de DV */}
            <div className="pt-3 border-t border-amber-900/10 flex items-center justify-between bg-amber-50/70 p-3 rounded-xl">
              <div>
                <span className="text-[10px] font-mono uppercase text-slate-500 block font-bold">
                  Total Σ DV
                </span>
                <span className="text-base font-black font-mono text-[#261502]">
                  {formatPercentBR(somaDvPct, 2)}
                </span>
              </div>
              <div className="text-right">
                <span className="text-[10px] font-mono uppercase text-slate-500 block font-bold">
                  Fator Consolidado DV
                </span>
                <span className="text-xs font-mono font-black text-[#5c3e06]">
                  {fatorDvConsolidado.toFixed(6)}
                </span>
              </div>
            </div>
          </div>

          {/* CARD 02: TRIBUTOS NA SAÍDA (DEPENDENTES DO REGIME DO CLIENTE) */}
          <div className="rounded-2xl border border-amber-300/70 bg-white p-5 shadow-sm space-y-4 flex flex-col justify-between">
            <div className="space-y-3.5">
              <div className="border-b border-amber-900/10 pb-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded bg-[#261502] text-amber-200 text-xs font-bold font-mono flex items-center justify-center">
                    TR
                  </div>
                  <div>
                    <h4 className="text-xs font-black uppercase text-[#261502] tracking-wider">
                      Tributos na Venda ({clienteMetaAtiva.sigla})
                    </h4>
                    <span className="text-[10px] text-slate-500 font-mono">
                      {clienteRegime === 'snp' || clienteRegime === 'snh'
                        ? 'Sistemática Simples Nacional'
                        : 'ICMS transição · CBS/IBS por fora'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Ramo 1: Simples Puro (SNP) */}
              {clienteRegime === 'snp' && (
                <div className="space-y-2 rounded-xl bg-orange-50/60 border border-orange-200 p-3">
                  <div className="flex items-center justify-between text-xs font-bold text-orange-900">
                    <span>DAS Simples Nacional Puro (alíquota efetiva):</span>
                    <span className="font-mono">{formatPercentBR(aliquotaDasSnpPct)}</span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed font-mono">
                    Conforme LC 123/2006 art. 18 c/c art. 23 §1º/§2º e LC 214/2025 art. 47 §9º II:
                    recolhimento 100% unificado no DAS por dentro, com a alíquota efetiva do anexo
                    (fração informada na nota).{' '}
                    <strong> NUNCA ICMS com alíquota cheia (18%)</strong> nem CBS/IBS por fora.
                  </p>
                  <div className="pt-2 border-t border-orange-200 text-[10px] text-slate-500 font-mono space-y-0.5">
                    <div>
                      Fatia ICMS no DAS: {formatPercentBR(fatiasDasSnpColuna?.icmsPct ?? 34, 1)} (
                      {formatBRL(fatiasDasSnpColuna?.icmsValor ?? 0)})
                    </div>
                    <div>
                      Fatia CBS no DAS: {formatPercentBR(fatiasDasSnpColuna?.cbsPct ?? 15.33, 2)} (
                      {formatBRL(fatiasDasSnpColuna?.cbsValor ?? 0)})
                    </div>
                    <div>
                      Fatia IBS no DAS: {formatPercentBR(fatiasDasSnpColuna?.ibsPct ?? 0.17, 2)} (
                      {formatBRL(fatiasDasSnpColuna?.ibsValor ?? 0)})
                    </div>
                    <div>
                      Fatia Federais: {formatPercentBR(fatiasDasSnpColuna?.federaisPct ?? 50.5, 2)}{' '}
                      ({formatBRL(fatiasDasSnpColuna?.federaisValor ?? 0)})
                    </div>
                  </div>
                </div>
              )}

              {/* Ramo 2: Simples Híbrido (SNH) */}
              {clienteRegime === 'snh' && (
                <div className="space-y-2 rounded-xl bg-emerald-50/60 border border-emerald-200 p-3">
                  <div className="flex items-center justify-between text-xs font-bold text-emerald-950">
                    <span>DAS Híbrido por Dentro (alíquota efetiva):</span>
                    <span className="font-mono">
                      {formatPercentBR(aliquotaDasHibridoPct)} (ICMS + Federais)
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed font-mono">
                    LC 214/2025 art. 41: o IBS e a CBS incidem sobre a base limpa de ICMS,
                    recolhidos pelo regime regular (CBS 10,40% fixada — PRS 76/2026; IBS 0,10%).
                  </p>
                  <div className="pt-2 border-t border-emerald-200 text-[10px] text-slate-500 font-mono space-y-0.5">
                    <div>
                      DAS Híbrido: {formatPercentBR(aliquotaDasHibridoPct)} (Fator{' '}
                      {fatorDasHibridoLive.toFixed(6)} — fração do anexo informada na nota)
                    </div>
                    <div>CBS por fora: 10,40% fixada — PRS 76/2026 s/ base sem ICMS</div>
                    <div>IBS por fora: 0,10% s/ base sem ICMS</div>
                  </div>
                </div>
              )}

              {/* Ramo 3: LP ou LR (Regime Regular com Transição) */}
              {(clienteRegime === 'lp' || clienteRegime === 'lr') && (
                <>
                  {/* ICMS na Transição */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-800">
                        ICMS na Venda (Transição):
                      </label>
                      <span className="text-xs font-mono font-semibold text-[#5c3e06]">
                        Fator: {fatorIcms.toFixed(4)}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                      <div className="sm:col-span-7">
                        <MoneyInput
                          value={icmsRateInput}
                          onChange={(val) => setIcmsRateInput(val)}
                          decimals={2}
                          placeholder="18,00"
                          className="h-9 text-xs font-mono font-bold field-input-brown text-[#261502]"
                          suffix="%"
                        />
                      </div>
                      <div className="sm:col-span-5 text-right sm:text-left">
                        <span className="text-xs font-mono text-slate-500 font-semibold block">
                          Ref. {formatPercentBR(REFERENCIAS_MARKUP_POS.ICMS_PADRAO_PCT)}
                        </span>
                      </div>
                    </div>
                    <span className="text-[10px] text-slate-400 font-mono block leading-tight">
                      Subsiste na transição (incide por último com base incluindo CBS/IBS). Vazio
                      usa 18,00%.
                    </span>
                  </div>

                  {/* CBS 2027 com Sinalização Permanente */}
                  <div className="space-y-1.5 pt-1 border-t border-slate-100">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-800">
                        CBS 2027 (Por Fora):
                      </label>
                      <span className="text-[10px] font-mono font-bold text-emerald-800 bg-emerald-50 border border-emerald-300 rounded px-1.5 py-0.5">
                        Fixada pelo Senado
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                      <div className="sm:col-span-7">
                        <MoneyInput
                          value={cbsRateInput}
                          onChange={(val) => setCbsRateInput(val)}
                          decimals={2}
                          placeholder="10,40"
                          className="h-9 text-xs font-mono font-bold field-input-brown text-[#261502]"
                          suffix="%"
                        />
                      </div>
                      <div className="sm:col-span-5 text-right sm:text-left">
                        <span className="text-xs font-mono text-slate-500 font-semibold block">
                          Ref. {formatPercentBR(REFERENCIAS_MARKUP_POS.CBS_REFERENCIA_PCT)} · Padrão{' '}
                          {formatPercentBR(REFERENCIAS_MARKUP_POS.CBS_PADRAO_PCT)}
                        </span>
                      </div>
                    </div>
                    <span className="text-[10px] text-slate-400 font-mono block leading-tight">
                      Incidência por fora (LC 214 art. 12 §2º I). Vazio usa a alíquota fixada 10,40%
                      (PRS 76/2026 — art. 349, §14, LC 214/2025).
                    </span>
                  </div>

                  {/* IBS na Venda */}
                  <div className="space-y-1.5 pt-1 border-t border-slate-100">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-800">
                        IBS na Venda (Por Fora):
                      </label>
                      <span className="text-[10px] font-mono font-bold text-emerald-800 bg-emerald-50 border border-emerald-300 rounded px-1.5 py-0.5">
                        Alíquota-teste (art. 346)
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                      <div className="sm:col-span-7">
                        <MoneyInput
                          value={ibsRateInput}
                          onChange={(val) => setIbsRateInput(val)}
                          decimals={2}
                          placeholder="0,10"
                          className="h-9 text-xs font-mono font-bold field-input-brown text-[#261502]"
                          suffix="%"
                        />
                      </div>
                      <div className="sm:col-span-5 text-right sm:text-left">
                        <span className="text-xs font-mono text-slate-500 font-semibold block">
                          Ref. {formatPercentBR(REFERENCIAS_MARKUP_POS.IBS_PADRAO_PCT)}
                        </span>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Sinalização Permanente chancelada pela Adri */}
            <div className="rounded-xl border border-amber-400/80 bg-amber-50/80 p-2.5 space-y-1 mt-2">
              <div className="flex items-center gap-1.5 text-[#3b2405] text-[11px] font-bold">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                <span>Sinalização Legal Permanente (LC 214/2025):</span>
              </div>
              <p className="text-[10px] text-slate-700 leading-relaxed font-mono">
                Alíquota da CBS fixada pelo Senado Federal (PRS 76/2026, de 09/12/2026): referência
                10,5% em 2027 — alíquota-padrão 10,4% (redução de 0,1 p.p. que compensa o IBS de
                0,1% em 2027-2028), nos termos do art. 349, §14, da LC 214/2025. PIS e COFINS 100%
                extintos em 2027 (art. 334, II). IBS com alíquota-teste de 0,10% por fora (art.
                346).
              </p>
            </div>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* PREÇO DE VENDA SIMULADO — 4 COLUNAS LADO A LADO PARA O CLIENTE SELECIONADO */}
        {/* ========================================================================= */}
        {temComprasAtivas ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#b87c14]" />
                <h3 className="text-sm font-black uppercase text-[#261502] tracking-wider">
                  Preço de Venda Derivado para o Cliente {clienteMetaAtiva.rotulo} (4 Fornecedores):
                </h3>
              </div>
              <span className="text-xs font-mono text-slate-500">
                Formação de Preço Conforme Regime do Cliente · Exercício 2027
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
              {simulacaoQuatroColunas.map((col) => {
                const isSelected = fornecedorSelecionado === col.key
                const qtdCardEfetiva =
                  quantidadePorCard[col.key] !== undefined &&
                  (quantidadePorCard[col.key] as number) > 0
                    ? Math.round(quantidadePorCard[col.key] as number)
                    : quantidadeReferencia
                // Célula LP × SNP: exibição 100% vinda do espelho do motor (leituraCard03Compras),
                // sem nenhum recálculo paralelo. Parcela creditável = Nota − Compras Líquidas do
                // espelho (831,60 = ICMS 571,20 + CBS 257,544 + IBS 2,856, chancela Adri).
                const isCelulaLpXSnp = clienteRegime === 'lp' && col.key === 'snp'
                const parcelaCreditavelSnp = isCelulaLpXSnp
                  ? roundHalfUp(col.notaCompraTotal - col.comprasLiquidasTotal, 2)
                  : 0
                const linhaCreditoSnp = isCelulaLpXSnp
                  ? col.custoInfo?.linhasMemoriaCusto?.find((l) => l.label.startsWith('(−)'))
                  : undefined
                const creditoPorUnidadeSnp =
                  isCelulaLpXSnp && col.custoUnitario > 0
                    ? roundHalfUp(
                        parcelaCreditavelSnp /
                          Math.max(1, Math.round(col.comprasLiquidasTotal / col.custoUnitario)),
                        2,
                      )
                    : 0
                return (
                  <div
                    key={col.key}
                    className={`rounded-2xl border transition-all flex flex-col justify-between overflow-hidden ${
                      isSelected
                        ? 'border-[#b87c14] bg-white shadow-xl ring-2 ring-[#b87c14]/50'
                        : 'border-slate-200 bg-white shadow-xs hover:border-amber-300 hover:shadow-md'
                    }`}
                  >
                    {/* Topo do Card */}
                    <div className="p-4 border-b border-amber-900/10 bg-gradient-to-b from-amber-50/50 to-transparent space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="px-2 py-0.5 rounded text-[11px] font-mono font-black uppercase bg-[#261502] text-amber-200">
                          {col.meta.sigla}
                        </span>
                        <span
                          className="text-[9px] font-mono font-bold text-[#5c3e06] bg-amber-50 border border-amber-300 rounded px-1.5 py-0.5"
                          title="Sistemática vigente a partir de 2027: CBS integral, PIS/COFINS extintos (LC 214/2025 art. 334, II)"
                        >
                          Vigência {ANO_VIGENCIA_MARKUP_POS}+
                        </span>
                        {isSelected && (
                          <span className="text-[10px] font-mono font-bold text-amber-800 bg-amber-100 border border-amber-300 rounded px-1.5 py-0.5">
                            Ativo no Foco
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-black text-[#261502] uppercase tracking-wide leading-tight">
                        {col.meta.tituloCard || 'CUSTOS DE ENTRADA'}
                      </h3>
                      <h4 className="text-xs font-black text-[#5c3e06] uppercase leading-tight">
                        {col.meta.subtituloAquisicao || col.meta.rotulo}
                      </h4>
                      <p className="text-[10px] text-slate-500 font-mono leading-tight">
                        {col.custoInfo?.rotuloMotor ?? col.meta.descricao}
                      </p>
                      {itemLidoNumeroNaTela !== null && (
                        <span
                          className="inline-flex items-center gap-1 self-start rounded-full bg-[#261502] px-2 py-0.5 text-[9px] font-mono font-bold text-amber-200 border border-amber-500/40 max-w-full"
                          title={`Fonte do custo: Card 03 da Calculadora de Compras, Item ${itemLidoNumeroNaTela}${itemLidoNome ? ` (${itemLidoNome})` : ''}`}
                        >
                          <span aria-hidden>📦</span>
                          <span className="truncate">
                            Card 03 · Item {itemLidoNumeroNaTela}
                            {itemLidoNome ? ` — ${itemLidoNome}` : ''}
                          </span>
                        </span>
                      )}
                    </div>

                    {/* Corpo do Card */}
                    <div className="p-4 space-y-3.5 flex-1 flex flex-col justify-between">
                      {/* 1. Custo Unitário de Aquisição Lido do Card 03 Compras */}
                      <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-2.5 space-y-2">
                        <div className="space-y-0.5">
                          <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
                            <span>Custo de Hoje:</span>
                            <span className="line-through text-slate-400">
                              {formatBRL(col.custoHoje)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-[10px] font-mono text-[#5c3e06]">
                            <span className="font-bold">Custo Card 03 (2027):</span>
                          </div>
                          <div className="flex items-baseline justify-between">
                            <span className="text-sm font-black font-mono text-[#261502]">
                              {formatBRL(col.custoUnitario)}
                              <span className="text-[10px] text-slate-500 font-normal">/un</span>
                            </span>
                            <span
                              className={`text-[10px] font-mono font-bold ${
                                col.deltaCustoPct >= 0 ? 'text-rose-700' : 'text-emerald-700'
                              }`}
                            >
                              {col.deltaCustoPct >= 0 ? '+' : ''}
                              {formatNumberBR(col.deltaCustoPct)}%
                            </span>
                          </div>

                          {/* LP × SNP: compras líquidas, parcela creditável e crédito/un — espelho do motor */}
                          {isCelulaLpXSnp && (
                            <div className="pt-1.5 border-t border-slate-200/80 space-y-0.5">
                              <div className="flex items-center justify-between text-[10px] font-mono text-[#5c3e06]">
                                <span>Compras Líquidas (Card 03):</span>
                                <span className="font-bold">
                                  {formatBRL(col.comprasLiquidasTotal)}
                                </span>
                              </div>
                              <div className="flex items-center justify-between text-[10px] font-mono text-slate-600">
                                <span>Parcela Creditável (art. 23):</span>
                                <span className="font-semibold">
                                  {formatBRL(parcelaCreditavelSnp)}
                                </span>
                              </div>
                              {/* Percentuais da parcela creditável do DAS — lidos da SESSÃO VIVA
                                  do Card 03 (mesma chamada do cano). Sem sessão gravada, nada
                                  aparece aqui (regra Adri: campos nascem vazios/zerados). */}
                              {percentuaisParcelaCreditavelSnp && (
                                <div className="pt-1 border-t border-slate-100 space-y-0.5">
                                  <div className="text-[9px] font-mono font-bold uppercase tracking-wide text-slate-500">
                                    Percentuais da Parcela Creditável · DAS da Sessão SN
                                    <span className="ml-1 normal-case font-semibold text-[#b87c14]">
                                      (origem: {percentuaisParcelaCreditavelSnp.origemRotulo})
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-700">
                                    <span>
                                      ICMS{' '}
                                      <span className="text-slate-400">
                                        ({percentuaisParcelaCreditavelSnp.origemRotulo})
                                      </span>
                                      :
                                    </span>
                                    <span className="font-bold">
                                      {pct4br(percentuaisParcelaCreditavelSnp.icmsPct)}
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-700">
                                    <span>
                                      CBS{' '}
                                      <span className="text-slate-400">
                                        ({percentuaisParcelaCreditavelSnp.origemRotulo})
                                      </span>
                                      :
                                    </span>
                                    <span className="font-bold">
                                      {pct4br(percentuaisParcelaCreditavelSnp.cbsPct)}
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-700">
                                    <span>
                                      IBS{' '}
                                      <span className="text-slate-400">
                                        ({percentuaisParcelaCreditavelSnp.origemRotulo})
                                      </span>
                                      :
                                    </span>
                                    <span className="font-bold">
                                      {pct4br(percentuaisParcelaCreditavelSnp.ibsPct)}
                                    </span>
                                  </div>
                                  <div className="text-[9px] text-slate-500 font-mono leading-tight">
                                    Memória: {pct4br(percentuaisParcelaCreditavelSnp.icmsPct)} ×{' '}
                                    {formatBRL(percentuaisParcelaCreditavelSnp.base)} ={' '}
                                    {formatBRL(percentuaisParcelaCreditavelSnp.icmsValor)} ·{' '}
                                    {pct4br(percentuaisParcelaCreditavelSnp.cbsPct)} ×{' '}
                                    {formatBRL(percentuaisParcelaCreditavelSnp.base)} ={' '}
                                    {formatBRL(percentuaisParcelaCreditavelSnp.cbsValor)} ·{' '}
                                    {pct4br(percentuaisParcelaCreditavelSnp.ibsPct)} ×{' '}
                                    {formatBRL(percentuaisParcelaCreditavelSnp.base)} ={' '}
                                    {formatBRL(percentuaisParcelaCreditavelSnp.ibsValor)} →{' '}
                                    {formatBRL(percentuaisParcelaCreditavelSnp.parcelaTotal)}
                                  </div>
                                </div>
                              )}
                              {linhaCreditoSnp && (
                                <div className="text-[9px] text-slate-500 font-mono leading-tight">
                                  {linhaCreditoSnp.formula}
                                </div>
                              )}
                              <div className="flex items-center justify-between text-[10px] font-mono text-emerald-800">
                                <span>Crédito por unidade:</span>
                                <span className="font-bold">{formatBRL(creditoPorUnidadeSnp)}</span>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Campos individuais por card: Margem de Lucro Desejada e Quantidade Vendida */}
                        <div className="pt-2 border-t border-slate-200/80 space-y-2.5 font-sans">
                          {/* Margem individual */}
                          <div className="space-y-1">
                            <div className="flex items-center justify-between">
                              <label className="text-[11px] font-bold text-slate-800">
                                Margem de Lucro Desejada (%):
                              </label>
                              <span className="text-[10px] font-mono font-semibold text-[#5c3e06]">
                                Fator:{' '}
                                {(1 - (margemPorCard[col.key] ?? margemReferencia) / 100).toFixed(
                                  4,
                                )}
                              </span>
                            </div>
                            <div className="grid grid-cols-12 gap-1.5 items-center">
                              <div className="col-span-7">
                                <MoneyInput
                                  value={margemPorCard[col.key]}
                                  onChange={(val) => handleUpdateMargemCard(col.key, val)}
                                  decimals={2}
                                  placeholder={formatNumberBR(margemReferencia, 2)}
                                  className="h-8 text-xs font-mono font-bold field-input-brown text-[#261502]"
                                  suffix="%"
                                />
                              </div>
                              <div className="col-span-5 text-right">
                                <span className="text-[10px] font-mono text-slate-500 font-semibold block whitespace-nowrap">
                                  Ref. {formatPercentBR(margemReferencia)}
                                </span>
                              </div>
                            </div>
                            <span className="text-[9px] text-slate-400 font-mono block leading-tight">
                              Margem de contribuição desejada sobre o preço final — é o que sobra da
                              venda depois de cobrir mercadoria, tributos e despesas variáveis.
                              Régua de referência {formatPercentBR(margemReferencia)}. Vazio mantém
                              a referência sem zerar.
                            </span>
                          </div>

                          {/* Quantidade individual */}
                          <div className="space-y-1 pt-1 border-t border-slate-100">
                            <div className="flex items-center justify-between">
                              <label className="text-[11px] font-bold text-slate-800">
                                Quantidade Vendida (un.):
                              </label>
                              <span className="text-[10px] font-mono text-slate-500 font-semibold">
                                Ref. {quantidadeReferencia} un.
                              </span>
                            </div>
                            <div className="grid grid-cols-12 gap-1.5 items-center">
                              <div className="col-span-7">
                                <MoneyInput
                                  value={quantidadePorCard[col.key]}
                                  onChange={(val) => handleUpdateQuantidadeCard(col.key, val)}
                                  decimals={0}
                                  className="h-8 text-xs font-mono font-bold field-input-brown text-[#261502]"
                                  placeholder={String(quantidadeReferencia)}
                                  suffix="un."
                                />
                              </div>
                              <div className="col-span-5 text-right">
                                <span className="text-[10px] text-slate-400 font-mono block whitespace-nowrap">
                                  Lote operação
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Divisor do card */}
                          <div className="rounded-lg bg-amber-50/80 border border-amber-200/70 p-1.5 flex items-center justify-between text-[10px] font-mono">
                            <span className="font-semibold text-slate-700">Divisor Efetivo:</span>
                            <span className="font-bold text-[#261502]">
                              {col.divisorPrincipal.toFixed(6)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* 2. Total da Nota Fiscal e Lote */}
                      <div className="rounded-xl border border-amber-300/80 bg-slate-50/90 p-3 space-y-2 text-xs font-mono shadow-xs">
                        <div className="flex items-baseline justify-between text-[#261502] font-black text-sm">
                          <span className="text-xs uppercase tracking-tight text-slate-700">
                            Nota Fiscal = Total:
                          </span>
                          <span className="text-base text-[#261502] font-black">
                            {formatBRL(col.totalNotaUnitario)}
                          </span>
                        </div>
                        <div className="flex justify-between text-xs text-slate-600 pt-1.5 border-t border-slate-200">
                          <span>Total Lote ({qtdCardEfetiva} un.):</span>
                          <span className="font-bold text-slate-800">
                            {formatBRL(col.totalNotaLote)}
                          </span>
                        </div>
                      </div>

                      {/* Botão para Ver Memória de Cálculo Completa */}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setModalMemoriaFornecedor(col.key)}
                        className="w-full text-xs font-bold border-amber-300/80 text-[#3b2405] hover:bg-amber-100 hover:text-[#261502] h-8 cursor-pointer mt-1"
                      >
                        <FileText className="w-3.5 h-3.5 mr-1 text-[#b87c14]" />
                        Ver Memória Linha a Linha
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        ) : (
          /* ========================================================================= */
          /* ESTADO VAZIO COERENTE — SEM DADOS FIXOS NOS CARDS DE RESULTADO             */
          /* ========================================================================= */
          <div className="space-y-4">
            <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white p-8 text-center space-y-4 shadow-2xs">
              <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 text-[#b87c14] flex items-center justify-center shadow-xs">
                <Calculator className="w-7 h-7 text-[#8f5204]" />
              </div>
              <div className="max-w-xl mx-auto space-y-1.5">
                <h3 className="text-base font-black uppercase tracking-tight text-[#261502]">
                  Nenhum Preço Derivado Disponível no Momento
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed font-sans">
                  A formação de preço do <strong>Markup Pós-Reforma</strong> depende da entrada do
                  novo custo de aquisição apurado no{' '}
                  <strong>Card 03 da Calculadora de Compras</strong>. Como a sessão foi limpa ou não
                  possui notas fiscais de entrada cadastradas, os 4 cards de fornecedores aguardam a
                  alimentação dos dados para calcular com precisão.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <Button
                  asChild
                  className="bg-gradient-to-b from-[#ffd966] via-[#f5b014] to-[#8f5204] text-[#1a0c01] font-bold text-xs shadow-xs hover:brightness-110 cursor-pointer"
                >
                  <Link to="/demo/reforma">
                    <ShoppingBag className="w-4 h-4 mr-1.5" /> Cadastrar Operação em Compras
                  </Link>
                </Button>
              </div>

              {/* Cards representativos vazios (Placeholders com traços) */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5 pt-4 text-left">
                {(['lp', 'lr', 'snp', 'snh'] as const).map((key) => {
                  const meta = CLIENTES_REGIME_META[key]
                  return (
                    <div
                      key={key}
                      className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono font-black uppercase bg-slate-200 text-slate-700">
                          {meta.sigla}
                        </span>
                        <span className="text-[10px] font-mono font-bold text-slate-400">
                          Aguardando
                        </span>
                      </div>
                      <div>
                        <h5 className="text-xs font-black text-slate-700 uppercase">
                          Fornecedor {meta.sigla}
                        </h5>
                        <p className="text-[10px] text-amber-800/90 font-mono mt-0.5 flex items-center gap-1">
                          <span aria-hidden>📦</span>
                          <span className="font-bold">Custo pendente</span>
                          <span className="text-slate-500 font-normal">
                            — vínculo com Card 03 sem valor
                          </span>
                        </p>
                      </div>
                      <div className="pt-2 border-t border-slate-200/80 flex items-baseline justify-between text-xs font-mono">
                        <span className="text-slate-500 text-[11px]">Preço Derivado:</span>
                        <span className="font-black text-slate-400 text-sm">—</span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* COMPOSIÇÃO DOS TRIBUTOS COM FUNDAMENTAÇÃO LEGAL                           */}
        {/* ========================================================================= */}
        <div className="rounded-2xl border border-amber-300/70 bg-white p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-2 border-b border-amber-900/10 pb-2.5">
            <Layers className="w-4 h-4 text-[#b87c14]" />
            <h4 className="text-xs font-black uppercase text-[#261502] tracking-wider">
              Composição dos Tributos & Fundamentação Legal por Regime do Cliente
            </h4>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs font-mono text-slate-700">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1">
              <span className="text-[10px] font-bold uppercase text-[#b87c14] block">
                1. Cliente Lucro Presumido (LP)
              </span>
              <p className="text-[11px] leading-relaxed">
                LC 214/2025, art. 12 §2º V: o IBS e a CBS incidem sobre a base limpa. ICMS fora da
                base; CBS e IBS por fora. ICMS desembaraçado por último com base incluindo CBS/IBS
                (Sefaz-SP RC 32303/2025).
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1">
              <span className="text-[10px] font-bold uppercase text-[#b87c14] block">
                2. Cliente Lucro Real (LR)
              </span>
              <p className="text-[11px] leading-relaxed">
                EC 132/2023 art. 22 I c/c LC 214/2025 art. 12: extinção de PIS/COFINS em 2027 iguala
                a composição de preço na saída ao Lucro Presumido.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1">
              <span className="text-[10px] font-bold uppercase text-orange-800 block">
                3. Cliente Simples Nacional Puro (SNP)
              </span>
              <p className="text-[11px] leading-relaxed">
                LC 123/2006 art. 18: recolhimento 100% unificado no DAS por dentro. NUNCA alíquota
                cheia de ICMS (18%). Preço = Custo ÷ Divisor Simples Puro.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1">
              <span className="text-[10px] font-bold uppercase text-emerald-800 block">
                4. Cliente Simples Híbrido (SNH)
              </span>
              <p className="text-[11px] leading-relaxed">
                LC 214/2025 art. 41: opt-in CBS/IBS no regime regular. DAS híbrido por dentro
                (fração ICMS + federais da alíquota efetiva do anexo); o IBS e a CBS incidem sobre a
                base limpa de ICMS, por fora.
              </p>
            </div>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* MODAL / DIALOG — MEMÓRIA DE CÁLCULO LINHA A LINHA                         */}
        {/* ========================================================================= */}
        <Dialog
          open={modalMemoriaFornecedor !== null}
          onOpenChange={(open) => {
            if (!open) setModalMemoriaFornecedor(null)
          }}
        >
          <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto bg-white border border-amber-300 text-slate-900 p-6 shadow-2xl">
            <DialogHeader>
              <div className="flex items-center gap-2 border-b border-amber-900/10 pb-3">
                <div className="p-2 rounded-lg bg-gradient-to-b from-[#ffd966] to-[#f5b014] text-[#1a0c01]">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <DialogTitle className="text-base font-black text-[#261502] uppercase tracking-wide">
                    Memória de Cálculo Completa — Fornecedor {itemMemoriaAtivo?.meta.sigla} ×
                    Cliente {clienteMetaAtiva.sigla} (Vigência 2027+)
                  </DialogTitle>
                  <DialogDescription className="text-xs text-slate-500 font-mono">
                    {itemMemoriaAtivo?.key === 'snp'
                      ? 'Régua do Fator DAS por dentro — parcela creditável da sessão do Card 03 Compras, com origem rotulada (LC 123/2006 art. 23 §1º/§2º c/c LC 214/2025 art. 47 §9º II)'
                      : 'Abertura em 12 blocos — markup aditivo sem tributos, CBS/IBS por fora e ICMS por último (LC 214/2025 art. 12 §2º I e V; RC Sefaz-SP 32303/2025 e 32931/2026)'}
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>

            {itemMemoriaAtivo && (
              <div className="space-y-4 pt-2 font-mono text-xs">
                {/* Resumo do Cenário */}
                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] uppercase text-slate-500 block">Operação</span>
                    <span className="font-bold text-[#261502]">
                      Fornecedor {itemMemoriaAtivo.meta.rotulo} × Cliente {clienteMetaAtiva.rotulo}
                    </span>
                    <span className="text-[10px] text-slate-500 block font-mono">
                      Motor de Custo: {itemMemoriaAtivo.custoInfo?.rotuloMotor}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] uppercase text-slate-500 block">
                      Lote Simulado
                    </span>
                    <span className="font-bold text-[#261502]">
                      {itemMemoriaAtivo &&
                      quantidadePorCard[itemMemoriaAtivo.key] !== undefined &&
                      (quantidadePorCard[itemMemoriaAtivo.key] as number) > 0
                        ? Math.round(quantidadePorCard[itemMemoriaAtivo.key] as number)
                        : quantidadeReferencia}{' '}
                      unidades
                    </span>
                  </div>
                </div>

                {/* Tabela de Passos Linha a Linha */}
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full border-collapse text-left">
                    <thead className="bg-[#261502] text-amber-200 text-[11px] uppercase tracking-wider">
                      <tr>
                        <th className="py-2.5 px-3">Passo</th>
                        <th className="py-2.5 px-3">Etapa / Linha</th>
                        <th className="py-2.5 px-3">Fundamentação Legal & Fórmula</th>
                        <th className="py-2.5 px-3 text-right">Valor / Fator</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-slate-800">
                      {/* Passo 0: Custo do Card 03 da Compras */}
                      <tr className="bg-amber-50/40 font-bold text-[#261502]">
                        <td className="py-2 px-3">0º</td>
                        <td className="py-2 px-3">Custo de Aquisição (Card 03 Compras)</td>
                        <td className="py-2 px-3 text-slate-600 font-normal">
                          {itemMemoriaAtivo.custoInfo?.fundamentoLegal ??
                            'Lido diretamente do Card 03 da Calculadora de Compras Pós Reforma'}
                        </td>
                        <td className="py-2 px-3 text-right">
                          {formatBRL(itemMemoriaAtivo.custoUnitario)}
                        </td>
                      </tr>

                      {/* RÉGUA CHANCELA ADRI — Célula LP × SNP: memória do custo vem do espelho do motor (Card 03) */}
                      {memoriaReguaSnp &&
                        memoriaReguaSnp.linhas.map((linha, idx) => (
                          <tr
                            key={`regua-snp-${idx}`}
                            className={
                              linha.destaque
                                ? 'bg-amber-50/60 font-semibold text-[#261502]'
                                : 'text-slate-600 text-[11px]'
                            }
                          >
                            <td className="py-1.5 px-3 text-slate-400 pl-6">0.{idx + 1}</td>
                            <td className="py-1.5 px-3">{linha.label}</td>
                            <td className="py-1.5 px-3 text-slate-500 text-[11px]">
                              {linha.formula}
                              {linha.fundamento ? ` — ${linha.fundamento}` : ''}
                            </td>
                            <td className="py-1.5 px-3 text-right font-mono">
                              {formatBRL(linha.valor)}
                            </td>
                          </tr>
                        ))}
                      {memoriaReguaSnp && (
                        <tr className="text-slate-600 text-[11px]">
                          <td className="py-1.5 px-3 text-slate-400 pl-6">
                            0.{memoriaReguaSnp.linhas.length + 1}
                          </td>
                          <td className="py-1.5 px-3">(÷) Crédito por unidade</td>
                          <td className="py-1.5 px-3 text-slate-500">
                            Parcela creditável ({formatBRL(memoriaReguaSnp.parcela)}) ÷{' '}
                            {memoriaReguaSnp.qtdCompra} un. da compra — mesmo valor do Card 03
                          </td>
                          <td className="py-1.5 px-3 text-right font-mono font-semibold text-emerald-800">
                            {formatBRL(memoriaReguaSnp.creditoUn)}
                          </td>
                        </tr>
                      )}

                      {/* BLOCO 1 — Markup divisor aditivo sem tributos (chancela Adri) */}
                      <tr className="bg-slate-50">
                        <td className="py-2 px-3 font-bold text-[#261502]">1º</td>
                        <td className="py-2 px-3 font-semibold text-slate-800">
                          {itemMemoriaAtivo.isSimples
                            ? itemMemoriaAtivo.key === 'snp'
                              ? 'Markup Divisor Aditivo + Fator DAS da Sessão do Card 03 (fornecedor SN Puro)'
                              : itemMemoriaAtivo.clienteRegime === 'snp'
                                ? 'Markup Divisor Aditivo + Fator DAS do Simples (SN Puro)'
                                : 'Markup Divisor Aditivo + Fator DAS do Simples (SN Híbrido)'
                            : 'Markup Divisor Aditivo da Operação (sem tributos)'}
                        </td>
                        <td className="py-2 px-3 text-slate-600 text-[11px]">
                          {(() => {
                            const margemCardAtivo =
                              itemMemoriaAtivo.margemInputPct ??
                              margemPorCard[itemMemoriaAtivo.key] ??
                              margemReferencia
                            const somaDvPctAtiva = itemMemoriaAtivo.somaDvPct ?? somaDvPct
                            return itemMemoriaAtivo.isSimples ? (
                              <>
                                <strong>LC 123/2006 c/c LC 214/2025:</strong> Empresa do Simples
                                Nacional não usa ICMS 18% cheia. Markup divisor aditivo sem tributos
                                (nenhum tributo dentro do divisor).
                                {itemMemoriaAtivo.origemFatorDasSessao ? (
                                  <>
                                    {' '}
                                    O Fator por dentro usa o percentual do DAS da SESSÃO do Card 03
                                    Compras (parcela creditável ICMS{' '}
                                    {formatPercentBR(
                                      itemMemoriaAtivo.origemFatorDasSessao.icmsPct,
                                    )}{' '}
                                    + CBS{' '}
                                    {formatPercentBR(itemMemoriaAtivo.origemFatorDasSessao.cbsPct)}{' '}
                                    + IBS{' '}
                                    {formatPercentBR(itemMemoriaAtivo.origemFatorDasSessao.ibsPct)}{' '}
                                    ={' '}
                                    {formatPercentBR(
                                      itemMemoriaAtivo.origemFatorDasSessao.parcelaCreditavelPct,
                                    )}
                                    ; origem:{' '}
                                    <em>
                                      {itemMemoriaAtivo.origemFatorDasSessao.origemRotulo ===
                                      'da nota'
                                        ? 'da nota'
                                        : 'estimativa da tabela'}
                                    </em>{' '}
                                    — art. 23 §1º/§2º LC 123 c/c art. 47 §9º II LC 214/2025), nunca
                                    o ICMS 18% nem o Fator LP/LR 1,34756098.
                                  </>
                                ) : (
                                  <>
                                    {' '}
                                    Sem sessão do Card 03 gravada, o Fator usa a alíquota efetiva do
                                    anexo do Simples (origem: estimativa da tabela do anexo).
                                  </>
                                )}
                                <br />
                                Camada 2 — Divisor = [1 − (DV {formatPercentBR(somaDvPctAtiva)} +{' '}
                                Margem {formatPercentBR(margemCardAtivo)})] × Fator DAS por dentro ={' '}
                                {itemMemoriaAtivo.divisorSemIcms.toFixed(8)} ×{' '}
                                {itemMemoriaAtivo.fatorTributarioEfetivo.toFixed(8)} ={' '}
                                {itemMemoriaAtivo.divisorPrincipal.toFixed(6)}.
                              </>
                            ) : (
                              <>
                                <strong>LC 214/2025, art. 12, caput e §2º:</strong> Divisor aditivo
                                sem tributos (PIS/COFINS extintos em 2027; ICMS entra por último no
                                gross-up). DV e a Margem incidem sobre o PREÇO FINAL — o Fator
                                converte a soma dos percentuais para a proporção equivalente sobre a
                                base limpa.
                                <br />
                                Divisor = 1 − (DV {formatPercentBR(somaDvPctAtiva)} + Margem{' '}
                                {formatPercentBR(margemCardAtivo)}) × Fator{' '}
                                {itemMemoriaAtivo.fatorTributarioEfetivo.toFixed(8)} ={' '}
                                {itemMemoriaAtivo.divisorPrincipal.toFixed(8)}.
                              </>
                            )
                          })()}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-[#b87c14]">
                          {itemMemoriaAtivo.divisorPrincipal.toFixed(6)}
                        </td>
                      </tr>

                      {/* Linhas de DV */}
                      {despesasVariaveis.map((dv, idx) => {
                        const aliq = dv.aliquota ?? 0
                        return (
                          <tr key={dv.id} className="text-slate-600 text-[11px]">
                            <td className="py-1.5 px-3 text-slate-400 pl-6">1.{idx + 1}</td>
                            <td className="py-1.5 px-3">DV: {dv.descricao || 'Despesa'}</td>
                            <td className="py-1.5 px-3 text-slate-500">
                              Componente aditivo do divisor: {formatPercentBR(aliq)} —{' '}
                              {itemMemoriaAtivo.isSimples
                                ? 'entra no fator [1 − (DV + Margem)] multiplicado pelo Fator DAS por dentro (incidência sobre o preço final)'
                                : 'entra na soma 1 − (DV + Margem) × Fator (incidência sobre o preço final)'}
                            </td>
                            <td className="py-1.5 px-3 text-right font-mono">
                              {formatBRL(
                                roundHalfUp(itemMemoriaAtivo.precoVendaUnitario * (aliq / 100), 2),
                              )}
                            </td>
                          </tr>
                        )
                      })}

                      {/* CLIENTE SIMPLES NACIONAL PURO (SNP) — apenas fornecedor NÃO SNP
                          (células com fornecedor SNP usam a régua do Fator DAS mais abaixo) */}
                      {itemMemoriaAtivo.clienteRegime === 'snp' &&
                        itemMemoriaAtivo.key !== 'snp' && (
                          <>
                            <tr className="bg-amber-50/70 font-semibold text-slate-900">
                              <td className="py-2 px-3 font-bold text-[#261502]">2º</td>
                              <td className="py-2 px-3">Preço de Venda Unitário P</td>
                              <td className="py-2 px-3 text-slate-600 text-[11px]">
                                Custo de Aquisição ÷ Divisor do Simples Puro (tudo por dentro).
                                <br />
                                Fórmula: {formatBRL(itemMemoriaAtivo.custoUnitario)} ÷{' '}
                                {itemMemoriaAtivo.divisorPrincipal.toFixed(6)}
                              </td>
                              <td className="py-2 px-3 text-right font-mono font-black text-[#261502]">
                                {formatBRL(itemMemoriaAtivo.precoVendaUnitario)}
                              </td>
                            </tr>

                            <tr className="bg-slate-50">
                              <td className="py-2 px-3 font-bold text-[#261502]">3º</td>
                              <td className="py-2 px-3 font-semibold text-slate-800">
                                DAS do Simples Puro (
                                {formatPercentBR(itemMemoriaAtivo.fatiasDas?.aliquotaTotalPct ?? 4)}
                                %)
                              </td>
                              <td className="py-2 px-3 text-slate-600 text-[11px]">
                                <strong>LC 123/2006, art. 18:</strong> Recolhimento unificado no DAS
                                sem alíquota cheia (sem ICMS 18%).
                                <br />
                                Preço {formatBRL(itemMemoriaAtivo.precoVendaUnitario)} ×{' '}
                                {formatPercentBR(itemMemoriaAtivo.fatiasDas?.aliquotaTotalPct ?? 4)}
                                %
                              </td>
                              <td className="py-2 px-3 text-right font-mono font-black text-[#261502]">
                                {formatBRL(itemMemoriaAtivo.fatiasDas?.dasTotal ?? 0)}
                              </td>
                            </tr>

                            <tr className="text-slate-600 text-[11px]">
                              <td className="py-1.5 px-3 text-slate-400 pl-6">3.1</td>
                              <td className="py-1.5 px-3">
                                Fatia ICMS no DAS (
                                {formatPercentBR(itemMemoriaAtivo.fatiasDas?.icmsPct ?? 34, 1)})
                              </td>
                              <td className="py-1.5 px-3 text-slate-500">
                                Parcela de ICMS unificada no DAS (art. 23 LC 123)
                              </td>
                              <td className="py-1.5 px-3 text-right font-mono font-semibold">
                                {formatBRL(itemMemoriaAtivo.fatiasDas?.icmsValor ?? 0)}
                              </td>
                            </tr>
                            <tr className="text-slate-600 text-[11px]">
                              <td className="py-1.5 px-3 text-slate-400 pl-6">3.2</td>
                              <td className="py-1.5 px-3">
                                Fatia CBS no DAS (
                                {formatPercentBR(itemMemoriaAtivo.fatiasDas?.cbsPct ?? 15.33, 2)})
                              </td>
                              <td className="py-1.5 px-3 text-slate-500">
                                Parcela federal unificada da CBS no DAS (transição 2027)
                              </td>
                              <td className="py-1.5 px-3 text-right font-mono font-semibold text-[#b87c14]">
                                {formatBRL(itemMemoriaAtivo.fatiasDas?.cbsValor ?? 0)}
                              </td>
                            </tr>
                            <tr className="text-slate-600 text-[11px]">
                              <td className="py-1.5 px-3 text-slate-400 pl-6">3.3</td>
                              <td className="py-1.5 px-3">
                                Fatia IBS no DAS (
                                {formatPercentBR(itemMemoriaAtivo.fatiasDas?.ibsPct ?? 0.17, 2)})
                              </td>
                              <td className="py-1.5 px-3 text-slate-500">
                                Parcela estadual/municipal unificada do IBS no DAS (transição 2027)
                              </td>
                              <td className="py-1.5 px-3 text-right font-mono font-semibold text-emerald-800">
                                {formatBRL(itemMemoriaAtivo.fatiasDas?.ibsValor ?? 0)}
                              </td>
                            </tr>
                            <tr className="text-slate-600 text-[11px]">
                              <td className="py-1.5 px-3 text-slate-400 pl-6">3.4</td>
                              <td className="py-1.5 px-3">
                                Fatia Federais IRPJ/CSLL/CPP (
                                {formatPercentBR(
                                  itemMemoriaAtivo.fatiasDas?.federaisPct ?? 50.5,
                                  2,
                                )}
                                )
                              </td>
                              <td className="py-1.5 px-3 text-slate-500">
                                Tributos federais unificados no DAS
                              </td>
                              <td className="py-1.5 px-3 text-right font-mono font-semibold">
                                {formatBRL(itemMemoriaAtivo.fatiasDas?.federaisValor ?? 0)}
                              </td>
                            </tr>
                          </>
                        )}

                      {/* CLIENTE SIMPLES NACIONAL HÍBRIDO (SNH) — apenas fornecedor NÃO SNP
                          (células com fornecedor SNP usam a régua do Fator DAS mais abaixo) */}
                      {itemMemoriaAtivo.clienteRegime === 'snh' &&
                        itemMemoriaAtivo.key !== 'snp' && (
                          <>
                            <tr className="bg-amber-50/70 font-semibold text-slate-900">
                              <td className="py-2 px-3 font-bold text-[#261502]">2º</td>
                              <td className="py-2 px-3">Preço Unitário Base P</td>
                              <td className="py-2 px-3 text-slate-600 text-[11px]">
                                Custo de Aquisição ÷ Divisor SNH (com DAS híbrido por dentro).
                                <br />
                                Fórmula: {formatBRL(itemMemoriaAtivo.custoUnitario)} ÷{' '}
                                {itemMemoriaAtivo.divisorPrincipal.toFixed(6)}
                              </td>
                              <td className="py-2 px-3 text-right font-mono font-black text-[#261502]">
                                {formatBRL(itemMemoriaAtivo.precoVendaUnitario)}
                              </td>
                            </tr>

                            <tr className="bg-slate-50">
                              <td className="py-2 px-3 font-bold text-[#261502]">3º</td>
                              <td className="py-2 px-3 font-semibold text-slate-800">
                                DAS Híbrido por Dentro (
                                {formatPercentBR(
                                  itemMemoriaAtivo.fatiasDas?.aliquotaTotalPct ?? 3.38,
                                )}
                                %)
                              </td>
                              <td className="py-2 px-3 text-slate-600 text-[11px]">
                                Apenas ICMS (
                                {formatPercentBR(itemMemoriaAtivo.fatiasDas?.icmsPct ?? 34, 1)}) +
                                Federais (
                                {formatPercentBR(
                                  itemMemoriaAtivo.fatiasDas?.federaisPct ?? 50.5,
                                  2,
                                )}
                                ). CBS e IBS por fora (art. 41 LC 214).
                              </td>
                              <td className="py-2 px-3 text-right font-mono font-black text-[#261502]">
                                {formatBRL(itemMemoriaAtivo.fatiasDas?.dasTotal ?? 0)}
                              </td>
                            </tr>

                            <tr className="bg-amber-50/50">
                              <td className="py-2 px-3 font-bold text-[#261502]">4º</td>
                              <td className="py-2 px-3 font-semibold text-slate-800">
                                Base de Cálculo CBS / IBS (Sem ICMS)
                              </td>
                              <td className="py-2 px-3 text-slate-600 text-[11px]">
                                <strong>LC 214/2025, art. 12, §2º, V:</strong> o IBS e a CBS incidem
                                sobre a base limpa (fora ficam o ICMS e os próprios IBS/CBS). Preço
                                P − ICMS do DAS = {formatBRL(itemMemoriaAtivo.precoVendaUnitario)} −{' '}
                                {formatBRL(itemMemoriaAtivo.fatiasDas?.icmsValor ?? 0)}
                              </td>
                              <td className="py-2 px-3 text-right font-mono font-black text-[#261502]">
                                {formatBRL(itemMemoriaAtivo.baseCalculoIbsCbs)}
                              </td>
                            </tr>

                            <tr>
                              <td className="py-2 px-3 font-bold text-[#261502]">5º</td>
                              <td className="py-2 px-3 font-semibold text-slate-800">
                                CBS por Fora ({formatPercentBR(cbsRateEfetivo)})
                              </td>
                              <td className="py-2 px-3 text-slate-600 text-[11px]">
                                BC ({formatBRL(itemMemoriaAtivo.baseCalculoIbsCbs)}) ×{' '}
                                {formatPercentBR(cbsRateEfetivo)}%
                                <br />
                                <span className="text-[10px] text-slate-500">
                                  CBS 2027: {formatPercentBR(cbsRateEfetivo)} — alíquota-padrão;
                                  referência 10,5% fixada pelo Senado (PRS 76/2026, LC 214/2025 art.
                                  349 §14)
                                </span>
                              </td>
                              <td className="py-2 px-3 text-right font-mono font-bold text-[#b87c14]">
                                {formatBRL(itemMemoriaAtivo.cbsUnitario)}
                              </td>
                            </tr>

                            <tr>
                              <td className="py-2 px-3 font-bold text-[#261502]">6º</td>
                              <td className="py-2 px-3 font-semibold text-slate-800">
                                IBS por Fora ({formatPercentBR(ibsRateEfetivo)})
                              </td>
                              <td className="py-2 px-3 text-slate-600 text-[11px]">
                                BC ({formatBRL(itemMemoriaAtivo.baseCalculoIbsCbs)}) ×{' '}
                                {formatPercentBR(ibsRateEfetivo)}%
                              </td>
                              <td className="py-2 px-3 text-right font-mono font-bold text-emerald-800">
                                {formatBRL(itemMemoriaAtivo.ibsUnitario)}
                              </td>
                            </tr>
                          </>
                        )}

                      {/* FORNECEDOR SNP — Células SNP × LP / SNP × LR / SNP × SNP / SNP × SNH
                          (Etapa 2, chancela Adri): a memória ecoa a RÉGUA DO FATOR DAS por dentro
                          do ramo SN do motor (key === 'snp') — Fator = 1 − parcela creditável da
                          SESSÃO do Card 03 (origem rotulada), Divisor = divisorSemIcms × Fator e
                          6º passo recompondo PV final = Base limpa × Fator DAS, batendo ao centavo
                          com o preço da célula. NUNCA a régua LP/LR (ICMS 18% / Fator 1,34756098)
                          como cálculo aplicado — só como negação didática. */}
                      {itemMemoriaAtivo.key === 'snp' &&
                        (() => {
                          const sessaoDas = itemMemoriaAtivo.origemFatorDasSessao
                          const fatorDasSnp = itemMemoriaAtivo.fatorTributarioEfetivo
                          const grossUpDasSnp = 1 / fatorDasSnp
                          const divisorSemFatorSnp = itemMemoriaAtivo.divisorSemIcms
                          const baseLimpaSnp = roundHalfUp(
                            itemMemoriaAtivo.custoUnitario / divisorSemFatorSnp,
                            2,
                          )
                          const rotuloOrigem =
                            sessaoDas?.origemRotulo === 'da nota'
                              ? 'da nota'
                              : 'estimativa da tabela'
                          return (
                            <>
                              <tr className="bg-amber-50/70 font-semibold text-slate-900">
                                <td className="py-2 px-3 font-bold text-[#261502]">2º</td>
                                <td className="py-2 px-3">Camada 1 — Fator DAS por dentro</td>
                                <td className="py-2 px-3 text-slate-600 text-[11px]">
                                  <strong>
                                    Régua do Fator DAS (chancela Adri) — LC 123/2006, art. 23,
                                    §1º/§2º c/c LC 214/2025, art. 47, §9º, II:
                                  </strong>{' '}
                                  o Fator por dentro usa a parcela creditável do DAS da SESSÃO viva
                                  do Card 03 Compras — cada percentual com origem rotulada ("da
                                  nota" × "estimativa da tabela").
                                  {sessaoDas ? (
                                    <>
                                      <br />
                                      Fator = 1 − Parcela creditável = 1 − (ICMS{' '}
                                      {formatPercentBR(sessaoDas.icmsPct)} [{rotuloOrigem}] + CBS{' '}
                                      {formatPercentBR(sessaoDas.cbsPct)} [{rotuloOrigem}] + IBS{' '}
                                      {formatPercentBR(sessaoDas.ibsPct)} [{rotuloOrigem}] ={' '}
                                      {formatPercentBR(sessaoDas.parcelaCreditavelPct)} [
                                      {rotuloOrigem}]) = <strong>{fatorDasSnp.toFixed(8)}</strong>
                                      <br />
                                      <span className="text-[10px] text-slate-500">
                                        Gross-up equivalente (visão por fora): 1 ÷ (1 −{' '}
                                        {formatPercentBR(sessaoDas.parcelaCreditavelPct)}) ={' '}
                                        {grossUpDasSnp.toFixed(8)} — nunca o ICMS 18% cheio nem o
                                        Fator LP/LR 1,34756098.
                                      </span>
                                    </>
                                  ) : (
                                    <>
                                      <br />
                                      <span className="text-[10px] text-slate-500">
                                        Sem sessão do Card 03 gravada: sem valores exemplo — o Fator
                                        usa a alíquota efetiva do anexo do Simples (origem:
                                        estimativa da tabela do anexo).
                                      </span>
                                    </>
                                  )}
                                </td>
                                <td className="py-2 px-3 text-right font-mono font-black text-[#261502]">
                                  {fatorDasSnp.toFixed(8)}
                                </td>
                              </tr>

                              <tr className="bg-slate-50">
                                <td className="py-2 px-3 font-bold text-[#261502]">3º</td>
                                <td className="py-2 px-3 font-semibold text-slate-800">
                                  Camada 2 — Divisor do Simples Puro
                                </td>
                                <td className="py-2 px-3 text-slate-600 text-[11px]">
                                  DV e Margem incidem sobre o PREÇO FINAL (régua chancelada Adri): o
                                  Fator DAS entra multiplicando o divisor aditivo.
                                  <br />
                                  Fórmula: Divisor = [1 − (DV + Margem)] × Fator DAS por dentro ={' '}
                                  {divisorSemFatorSnp.toFixed(8)} × {fatorDasSnp.toFixed(8)} ={' '}
                                  <strong>{itemMemoriaAtivo.divisorPrincipal.toFixed(8)}</strong>
                                </td>
                                <td className="py-2 px-3 text-right font-mono font-black text-[#261502]">
                                  {itemMemoriaAtivo.divisorPrincipal.toFixed(8)}
                                </td>
                              </tr>

                              <tr className="bg-amber-50/50">
                                <td className="py-2 px-3 font-bold text-[#261502]">4º</td>
                                <td className="py-2 px-3 font-semibold text-slate-800">
                                  Base Limpa (antes do gross-up do DAS)
                                </td>
                                <td className="py-2 px-3 text-slate-600 text-[11px]">
                                  Base que sofre o gross-up do DAS por dentro (nenhum tributo da
                                  venda dentro dela).
                                  <br />
                                  Fórmula: Base limpa = Custo de Aquisição ÷ Divisor sem Fator ={' '}
                                  {formatBRL(itemMemoriaAtivo.custoUnitario)} ÷{' '}
                                  {divisorSemFatorSnp.toFixed(8)}
                                </td>
                                <td className="py-2 px-3 text-right font-mono font-black text-[#261502]">
                                  {formatBRL(baseLimpaSnp)}
                                </td>
                              </tr>

                              <tr className="bg-slate-50">
                                <td className="py-2 px-3 font-bold text-[#261502]">5º</td>
                                <td className="py-2 px-3 font-semibold text-slate-800">
                                  DAS do Simples Puro (
                                  {formatPercentBR(
                                    itemMemoriaAtivo.fatiasDas?.aliquotaTotalPct ?? 4,
                                  )}
                                  %)
                                </td>
                                <td className="py-2 px-3 text-slate-600 text-[11px]">
                                  <strong>LC 123/2006, art. 18:</strong> recolhimento unificado no
                                  DAS, apurado sobre o PV final (6º passo) — sem alíquota cheia de
                                  ICMS.
                                  <br />
                                  Preço {formatBRL(itemMemoriaAtivo.precoVendaUnitario)} ×{' '}
                                  {formatPercentBR(
                                    itemMemoriaAtivo.fatiasDas?.aliquotaTotalPct ?? 4,
                                  )}
                                  %
                                </td>
                                <td className="py-2 px-3 text-right font-mono font-black text-[#261502]">
                                  {formatBRL(itemMemoriaAtivo.fatiasDas?.dasTotal ?? 0)}
                                </td>
                              </tr>
                              <tr className="text-slate-600 text-[11px]">
                                <td className="py-1.5 px-3 text-slate-400 pl-6">5.1</td>
                                <td className="py-1.5 px-3">
                                  Fatia ICMS no DAS (
                                  {formatPercentBR(itemMemoriaAtivo.fatiasDas?.icmsPct ?? 34, 1)})
                                </td>
                                <td className="py-1.5 px-3 text-slate-500">
                                  Parcela de ICMS unificada no DAS (art. 23 LC 123)
                                </td>
                                <td className="py-1.5 px-3 text-right font-mono font-semibold">
                                  {formatBRL(itemMemoriaAtivo.fatiasDas?.icmsValor ?? 0)}
                                </td>
                              </tr>
                              <tr className="text-slate-600 text-[11px]">
                                <td className="py-1.5 px-3 text-slate-400 pl-6">5.2</td>
                                <td className="py-1.5 px-3">
                                  Fatia CBS no DAS (
                                  {formatPercentBR(itemMemoriaAtivo.fatiasDas?.cbsPct ?? 15.33, 2)})
                                </td>
                                <td className="py-1.5 px-3 text-slate-500">
                                  Parcela federal unificada da CBS no DAS (transição 2027)
                                </td>
                                <td className="py-1.5 px-3 text-right font-mono font-semibold text-[#b87c14]">
                                  {formatBRL(itemMemoriaAtivo.fatiasDas?.cbsValor ?? 0)}
                                </td>
                              </tr>
                              <tr className="text-slate-600 text-[11px]">
                                <td className="py-1.5 px-3 text-slate-400 pl-6">5.3</td>
                                <td className="py-1.5 px-3">
                                  Fatia IBS no DAS (
                                  {formatPercentBR(itemMemoriaAtivo.fatiasDas?.ibsPct ?? 0.17, 2)})
                                </td>
                                <td className="py-1.5 px-3 text-slate-500">
                                  Parcela estadual/municipal unificada do IBS no DAS (transição
                                  2027)
                                </td>
                                <td className="py-1.5 px-3 text-right font-mono font-semibold text-emerald-800">
                                  {formatBRL(itemMemoriaAtivo.fatiasDas?.ibsValor ?? 0)}
                                </td>
                              </tr>
                              <tr className="text-slate-600 text-[11px]">
                                <td className="py-1.5 px-3 text-slate-400 pl-6">5.4</td>
                                <td className="py-1.5 px-3">
                                  Fatia Federais IRPJ/CSLL/CPP (
                                  {formatPercentBR(
                                    itemMemoriaAtivo.fatiasDas?.federaisPct ?? 50.5,
                                    2,
                                  )}
                                  )
                                </td>
                                <td className="py-1.5 px-3 text-slate-500">
                                  Tributos federais unificados no DAS
                                </td>
                                <td className="py-1.5 px-3 text-right font-mono font-semibold">
                                  {formatBRL(itemMemoriaAtivo.fatiasDas?.federaisValor ?? 0)}
                                </td>
                              </tr>

                              <tr className="bg-amber-50/40">
                                <td className="py-2 px-3 font-bold text-[#261502]">6º</td>
                                <td className="py-2 px-3 font-semibold text-slate-800">
                                  Gross-up do DAS — PV Final
                                </td>
                                <td className="py-2 px-3 text-slate-600 text-[11px]">
                                  <strong>Régua do Fator DAS (chancela Adri):</strong> PV final =
                                  Base limpa × Fator DAS por dentro (gross-up = 1 ÷ (1 − parcela
                                  creditável%)).
                                  <br />
                                  Fórmula: {formatBRL(baseLimpaSnp)} × {grossUpDasSnp.toFixed(8)} ={' '}
                                  <strong>{formatBRL(itemMemoriaAtivo.precoVendaUnitario)}</strong>{' '}
                                  — bate ao centavo com o preço da célula.
                                  <br />
                                  <span className="text-[10px] text-slate-500">
                                    Equivalente por dentro (como o motor calcula): Custo ÷ Divisor ={' '}
                                    {formatBRL(itemMemoriaAtivo.custoUnitario)} ÷{' '}
                                    {itemMemoriaAtivo.divisorPrincipal.toFixed(8)}.
                                  </span>
                                </td>
                                <td className="py-2 px-3 text-right font-mono font-bold text-slate-800">
                                  {formatBRL(itemMemoriaAtivo.precoVendaUnitario)}
                                </td>
                              </tr>
                            </>
                          )
                        })()}

                      {/* CLIENTE LUCRO PRESUMIDO OU LUCRO REAL (fornecedor NÃO SNP — as células
                          com fornecedor SNP usam a régua do Fator DAS acima) */}
                      {(itemMemoriaAtivo.clienteRegime === 'lp' ||
                        itemMemoriaAtivo.clienteRegime === 'lr') &&
                        itemMemoriaAtivo.key !== 'snp' && (
                          <>
                            <tr className="bg-amber-50/70 font-semibold text-slate-900">
                              <td className="py-2 px-3 font-bold text-[#261502]">2º</td>
                              <td className="py-2 px-3">
                                Base Limpa — Divisor em Duas Camadas (Base IBS/CBS)
                              </td>
                              <td className="py-2 px-3 text-slate-600 text-[11px]">
                                <strong>
                                  Régua do preço final (chancela Adri) — LC 214/2025, art. 12, §2º,
                                  I e V:
                                </strong>{' '}
                                DV e a margem de contribuição desejada incidem sobre o PREÇO FINAL
                                (faturamento bruto da nota) — a margem desejada é o que sobra da
                                venda depois de cobrir mercadoria, tributos e despesas variáveis.
                                <br />
                                Camada 1 — Fator = (1 + CBS + IBS) ÷ (1 − ICMS) ={' '}
                                {(1 + (cbsRateEfetivo + ibsRateEfetivo) / 100).toFixed(6)} ÷{' '}
                                {(1 - icmsRateEfetivo / 100).toFixed(6)} ={' '}
                                <strong>
                                  {itemMemoriaAtivo.fatorTributarioEfetivo.toFixed(8)}
                                </strong>
                                <br />
                                Camada 2 — Divisor = 1 − (DV + Margem) × Fator ={' '}
                                <strong>{itemMemoriaAtivo.divisorPrincipal.toFixed(8)}</strong>
                                {itemMemoriaAtivo.composicaoDivisor
                                  ? ` (${itemMemoriaAtivo.composicaoDivisor})`
                                  : ''}
                                <br />
                                Fórmula: Base limpa = {formatBRL(
                                  itemMemoriaAtivo.custoUnitario,
                                )} ÷{' '}
                                {itemMemoriaAtivo.divisorPrincipal.toFixed(8)}
                                <br />
                                <span className="text-[10px] text-slate-500">
                                  Sobre essa base limpa que o IBS e a CBS incidem — ICMS e os
                                  próprios IBS/CBS ficam fora dela (LC 214/2025, art. 12, §2º, I e
                                  V).
                                </span>
                              </td>
                              <td className="py-2 px-3 text-right font-mono font-black text-[#261502]">
                                {formatBRL(itemMemoriaAtivo.baseCalculoIbsCbs)}
                              </td>
                            </tr>

                            <tr>
                              <td className="py-2 px-3 font-bold text-[#261502]">3º</td>
                              <td className="py-2 px-3 font-semibold text-slate-800">
                                CBS 2027 (Por Fora)
                              </td>
                              <td className="py-2 px-3 text-slate-600 text-[11px]">
                                <strong>LC 214/2025, art. 12, §2º, I:</strong> CBS não integra a
                                própria base.
                                <br />
                                Fórmula: BC ({formatBRL(itemMemoriaAtivo.baseCalculoIbsCbs)}) ×
                                Alíquota CBS ({formatPercentBR(cbsRateEfetivo)})
                                <br />
                                <span className="text-[10px] text-slate-500">
                                  CBS 2027: {formatPercentBR(cbsRateEfetivo)} — alíquota-padrão;
                                  referência 10,5% fixada pelo Senado (PRS 76/2026, LC 214/2025 art.
                                  349 §14)
                                </span>
                              </td>
                              <td className="py-2 px-3 text-right font-mono font-bold text-[#b87c14]">
                                {formatBRL(itemMemoriaAtivo.cbsUnitario)}
                              </td>
                            </tr>

                            <tr>
                              <td className="py-2 px-3 font-bold text-[#261502]">4º</td>
                              <td className="py-2 px-3 font-semibold text-slate-800">
                                IBS na Venda (Por Fora)
                              </td>
                              <td className="py-2 px-3 text-slate-600 text-[11px]">
                                <strong>LC 214/2025, art. 12, §2º, I c/c art. 346:</strong> IBS não
                                integra a própria base (alíquota-teste).
                                <br />
                                Fórmula: BC ({formatBRL(itemMemoriaAtivo.baseCalculoIbsCbs)}) ×
                                Alíquota IBS ({formatPercentBR(ibsRateEfetivo)})
                              </td>
                              <td className="py-2 px-3 text-right font-mono font-bold text-emerald-800">
                                {formatBRL(itemMemoriaAtivo.ibsUnitario)}
                              </td>
                            </tr>

                            <tr className="bg-slate-50 font-semibold text-slate-900">
                              <td className="py-2 px-3 font-bold text-[#261502]">5º</td>
                              <td className="py-2 px-3 font-semibold text-slate-800">
                                Base ICMS = Valor da Operação + CBS + IBS
                              </td>
                              <td className="py-2 px-3 text-slate-600 text-[11px]">
                                <strong>RC Sefaz-SP 32303/2025 e 32931/2026:</strong> IBS/CBS
                                compõem o valor da operação para fins de ICMS (LC 214/2025, art. 12,
                                §2º, V — ICMS fora da base IBS/CBS). O subtotal (base limpa + IBS +
                                CBS) equivale a 82% do preço final — LC 87/1996, art. 13, §1º, I.
                                <br />
                                Fórmula: Base limpa ({formatBRL(itemMemoriaAtivo.baseCalculoIbsCbs)}
                                ) + CBS ({formatBRL(itemMemoriaAtivo.cbsUnitario)}) + IBS (
                                {formatBRL(itemMemoriaAtivo.ibsUnitario)})
                              </td>
                              <td className="py-2 px-3 text-right font-mono font-black text-slate-900">
                                {formatBRL(itemMemoriaAtivo.valorSemIcms)}
                              </td>
                            </tr>

                            <tr className="bg-amber-50/40">
                              <td className="py-2 px-3 font-bold text-[#261502]">6º</td>
                              <td className="py-2 px-3 font-semibold text-slate-800">
                                Gross-up do ICMS — PV Final
                              </td>
                              <td className="py-2 px-3 text-slate-600 text-[11px]">
                                <strong>Sefaz-SP RC 32303/2025 e RC 32931/2026:</strong> ICMS
                                calculado por último, por dentro, com gross-up (Camada 1 do Fator).
                                O subtotal (base limpa + IBS + CBS) equivale a 82% do preço final —
                                LC 87/1996, art. 13, §1º, I, complementando a RC Sefaz-SP
                                32931/2026.
                                <br />
                                PV final = Base limpa × Fator ={' '}
                                {formatBRL(itemMemoriaAtivo.baseCalculoIbsCbs)} ×{' '}
                                {itemMemoriaAtivo.fatorTributarioEfetivo.toFixed(8)}.
                              </td>
                              <td className="py-2 px-3 text-right font-mono font-bold text-slate-800">
                                {formatBRL(itemMemoriaAtivo.precoVendaUnitario)}
                              </td>
                            </tr>

                            <tr className="bg-amber-50/40">
                              <td className="py-2 px-3 font-bold text-[#261502]">6º-b</td>
                              <td className="py-2 px-3 font-semibold text-slate-800">
                                ICMS Devido (Sobre o PV Final)
                              </td>
                              <td className="py-2 px-3 text-slate-600 text-[11px]">
                                <strong>CE 196/2022 anexo único XXVII — 18%:</strong> ICMS = PV
                                final × alíquota ICMS.
                                <br />
                                Fórmula: {formatBRL(itemMemoriaAtivo.precoVendaUnitario)} ×{' '}
                                {formatPercentBR(icmsRateEfetivo)}.
                              </td>
                              <td className="py-2 px-3 text-right font-mono font-bold text-slate-800">
                                {formatBRL(itemMemoriaAtivo.icmsUnitario)}
                              </td>
                            </tr>
                          </>
                        )}

                      {/* NOTA FISCAL = TOTAL */}
                      <tr className="bg-[#fdedc3]/80 font-black text-[#261502] text-sm">
                        <td className="py-2.5 px-3">
                          {itemMemoriaAtivo.key === 'snp'
                            ? '7º'
                            : itemMemoriaAtivo.clienteRegime === 'snp'
                              ? '4º'
                              : '7º'}
                        </td>
                        <td className="py-2.5 px-3">Nota Fiscal = Total Cobrado (Unitário)</td>
                        <td className="py-2.5 px-3 text-xs font-normal">
                          {itemMemoriaAtivo.clienteRegime === 'snh' &&
                          itemMemoriaAtivo.key !== 'snp'
                            ? 'Preço P + CBS por fora + IBS por fora destacados na nota fiscal.'
                            : 'Valor total faturado na nota fiscal ao adquirente.'}
                        </td>
                        <td className="py-2.5 px-3 text-right text-base">
                          {formatBRL(itemMemoriaAtivo.totalNotaUnitario)}
                        </td>
                      </tr>

                      {/* TOTAL DO LOTE */}
                      {(() => {
                        const qtdAtivaModal =
                          quantidadePorCard[itemMemoriaAtivo.key] !== undefined &&
                          (quantidadePorCard[itemMemoriaAtivo.key] as number) > 0
                            ? Math.round(quantidadePorCard[itemMemoriaAtivo.key] as number)
                            : quantidadeReferencia
                        return (
                          <tr className="bg-[#fff9eb] font-bold text-[#261502] text-xs">
                            <td className="py-2 px-3">
                              {itemMemoriaAtivo.key === 'snp'
                                ? '8º'
                                : itemMemoriaAtivo.clienteRegime === 'snp'
                                  ? '5º'
                                  : '8º'}
                            </td>
                            <td className="py-2 px-3">
                              Total do Lote Simulado ({qtdAtivaModal} un.)
                            </td>
                            <td className="py-2 px-3 text-slate-600 text-[11px] font-normal">
                              Nota Fiscal Total ({formatBRL(itemMemoriaAtivo.totalNotaUnitario)}) ×
                              Quantidade ({qtdAtivaModal} un.)
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-black text-[#261502]">
                              {formatBRL(itemMemoriaAtivo.totalNotaLote)}
                            </td>
                          </tr>
                        )
                      })()}

                      {/* Lucro e Margem Efetiva Realizada */}
                      <tr className="bg-emerald-50/60 font-semibold text-emerald-950">
                        <td className="py-2 px-3 font-bold text-emerald-800">(=)</td>
                        <td className="py-2 px-3">Margem Líquida Realizada</td>
                        <td className="py-2 px-3 text-emerald-800 text-[11px] font-normal">
                          Preço ({formatBRL(itemMemoriaAtivo.precoVendaUnitario)}) − Custo (
                          {formatBRL(itemMemoriaAtivo.custoUnitario)}) − Tributos (
                          {formatBRL(
                            itemMemoriaAtivo.isSimples
                              ? (itemMemoriaAtivo.fatiasDas?.dasTotal ?? 0)
                              : itemMemoriaAtivo.icmsUnitario +
                                  itemMemoriaAtivo.cbsUnitario +
                                  itemMemoriaAtivo.ibsUnitario,
                          )}
                          ) − Σ DV ({formatBRL(itemMemoriaAtivo.dvUnitarioTotal)})
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-black text-emerald-700">
                          {formatBRL(itemMemoriaAtivo.lucroUnitarioRealizado)} (
                          {formatPercentBR(itemMemoriaAtivo.margemEfetivaPct)})
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* FECHAMENTO DA MEMÓRIA — etapas chanceladas: custo → base limpa → preço final */}
                <div className="rounded-xl border border-[#b87c14]/50 bg-[#fff9eb]/60 p-3 space-y-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#261502]">
                    <Layers className="w-3.5 h-3.5 text-[#b87c14]" />
                    <span>Fechamento da Memória — Custo → Base Limpa → Preço Final</span>
                  </div>
                  <table className="w-full border-collapse text-left text-[11px]">
                    <thead className="bg-[#261502] text-amber-200 text-[10px] uppercase tracking-wider">
                      <tr>
                        <th className="py-1.5 px-2.5">Etapa</th>
                        <th className="py-1.5 px-2.5">Como se chega lá</th>
                        <th className="py-1.5 px-2.5 text-right">Valor</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-slate-800">
                      <tr>
                        <td className="py-1.5 px-2.5 font-semibold">1. Custo</td>
                        <td className="py-1.5 px-2.5 text-slate-600">
                          Custo de aquisição lido do Card 03 da Calculadora de Compras
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono font-bold">
                          {formatBRL(itemMemoriaAtivo.custoUnitario)}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-1.5 px-2.5 font-semibold">2. Base limpa</td>
                        <td className="py-1.5 px-2.5 text-slate-600">
                          {itemMemoriaAtivo.isSimples && !itemMemoriaAtivo.isSimplesHibrido ? (
                            <>
                              Não se aplica — no SN puro não há CBS/IBS por fora: recolhimento
                              unificado no DAS (LC 123/2006, art. 18).
                            </>
                          ) : itemMemoriaAtivo.isSimplesHibrido ? (
                            <>
                              BC do IBS/CBS = Preço − ICMS do DAS; o IBS e a CBS incidem sobre a
                              base limpa (LC 214/2025, art. 12, §2º, V).
                            </>
                          ) : (
                            <>
                              Base limpa = Custo ÷ Divisor em duas camadas; o IBS e a CBS incidem
                              sobre a base limpa — ICMS e os próprios IBS/CBS ficam fora dessa base
                              (LC 214/2025, art. 12, §2º, I e V).
                            </>
                          )}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono font-bold">
                          {itemMemoriaAtivo.isSimples && !itemMemoriaAtivo.isSimplesHibrido
                            ? '—'
                            : formatBRL(itemMemoriaAtivo.baseCalculoIbsCbs)}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-1.5 px-2.5 font-semibold">3. Preço final</td>
                        <td className="py-1.5 px-2.5 text-slate-600">
                          {itemMemoriaAtivo.isSimples ? (
                            itemMemoriaAtivo.isSimplesHibrido ? (
                              <>
                                Preço final = Base limpa − DAS híbrido; recomposto por dentro com o
                                Fator DAS da sessão do Card 03 (Divisor = [1 − (DV + Margem)] ×
                                Fator).
                              </>
                            ) : (
                              <>
                                Preço final = Base limpa × Fator DAS por dentro (1 − parcela
                                creditável da sessão do Card 03; LC 123/2006, art. 18).
                              </>
                            )
                          ) : itemMemoriaAtivo.clienteRegime === 'lp' ||
                            itemMemoriaAtivo.clienteRegime === 'lr' ? (
                            <>
                              Preço final = Base limpa × Fator (gross-up do ICMS por dentro — LC
                              87/1996, art. 13, §1º, I).
                            </>
                          ) : (
                            <>Preço final = Custo ÷ Divisor (DAS por dentro).</>
                          )}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono font-black text-[#261502]">
                          {formatBRL(itemMemoriaAtivo.precoVendaUnitario)}
                        </td>
                      </tr>
                      <tr className="bg-amber-50/60">
                        <td className="py-1.5 px-2.5 font-semibold">= Nota Fiscal</td>
                        <td className="py-1.5 px-2.5 text-slate-600">
                          {itemMemoriaAtivo.isSimples && !itemMemoriaAtivo.isSimplesHibrido
                            ? 'Total cobrado do adquirente (DAS unificado por dentro).'
                            : 'Total cobrado com CBS e IBS por fora destacados na nota.'}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono font-black text-[#261502]">
                          {formatBRL(itemMemoriaAtivo.totalNotaUnitario)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Rodapé com Fundamentação Legal */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-slate-800 text-[11px]">
                    <Info className="w-3.5 h-3.5 text-[#b87c14]" />
                    <span>Dispositivos Legais Aplicáveis ao Cliente {clienteMetaAtiva.sigla}:</span>
                  </div>
                  <p className="text-[10px] text-slate-600 leading-relaxed">
                    {clienteMetaAtiva.fundamento}
                  </p>
                  <p className="text-[10px] text-slate-700 font-semibold leading-relaxed pt-1 border-t border-slate-200">
                    Fundamentação Legal: LC 214/2025 art. 12 §2º V (ICMS fora da base do IBS/CBS em
                    2026–2032); art. 12 §2º I (CBS e IBS por fora da própria base); Sefaz-SP
                    Respostas a Consultas 32303/2025 e 32931/2026 (IBS e CBS compõem a base de
                    cálculo do ICMS); LC 123/2006 art. 18 (Simples Nacional unificado). CBS 2027
                    fixada pelo Senado — PRS 76/2026 (art. 349, §14, LC 214/2025): referência 10,5%,
                    alíquota-padrão 10,4%.
                  </p>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </DemoLayout>
  )
}

export default MarkupPosPage
