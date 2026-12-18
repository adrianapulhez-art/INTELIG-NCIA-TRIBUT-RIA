import type { ReactNode } from 'react'
import type { MarkupPosColunaResultado } from '@/lib/markupPosCalculations'

/**
 * PASSO A PASSO "FÓRMULA PRIMEIRO" DA MEMÓRIA DE CÁLCULO — Markup Pós-Reforma
 *
 * Pedido da Adri (v0.0.537): reconstruir a memória seguindo o modelo do print —
 * cada passo abre com a FÓRMULA EM DESTAQUE (fração matemática estilizada:
 * numerador sobre denominador com traço horizontal, em CSS puro, sem libs
 * novas) e a explicação didática vem LOGO ABAIXO, com a citação legal em linha
 * azul no rodapé do passo.
 *
 * Linha de raciocínio do markup: fator → divisor da base limpa → base limpa →
 * preço final. NENHUM valor novo: tudo vem do MarkupPosColunaResultado do motor
 * vivo (mesmo objeto que a página já exibe); zero recálculo, zero mudança de
 * valores — apenas a forma de exibição.
 */

const fator8 = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 8 })
const fator6 = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 6 })
const pct = (v: number, casas = 2) =>
  `${v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })}%`
const fmtBRL = (v: number) => `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`

/** Número em destaque com caixa (resultado do passo), padrão do print (R$ 3.519,88). */
export function ValorCaixa({ children }: { children: ReactNode }) {
  return (
    <span className="inline-block border border-slate-700 rounded px-1.5 py-0.5 font-mono font-bold text-slate-900 bg-white">
      {children}
    </span>
  )
}

/** Fração estilizada sem lib: numerador sobre traço sobre denominador. */
export function Fracao({ num, den }: { num: ReactNode; den: ReactNode }) {
  return (
    <span className="inline-flex flex-col items-center align-middle mx-1 leading-tight">
      <span className="px-1">{num}</span>
      <span className="w-full border-t border-current" />
      <span className="px-1">{den}</span>
    </span>
  )
}

/** Fórmula em destaque — linha centrada, quebra horizontal quando apertada. */
function FormulaDestaque({ children }: { children: ReactNode }) {
  return (
    <div className="my-2 overflow-x-auto py-1">
      <div className="inline-flex min-w-full flex-wrap items-center justify-center gap-x-1 gap-y-2 text-center text-sm text-slate-900">
        {children}
      </div>
    </div>
  )
}

export interface PassoFormulaProps {
  numero: string
  titulo: string
  /** Fórmula em destaque que ABRE o passo (modelo da Adri) */
  formula: ReactNode
  /** Explicação didática — vem DEPOIS da fórmula */
  explicacao: ReactNode
  /** Citação legal em linha azul no rodapé do passo */
  fundamento?: ReactNode
}

function PassoFormula({ numero, titulo, formula, explicacao, fundamento }: PassoFormulaProps) {
  return (
    <div className="py-2.5">
      <p className="text-xs font-bold text-[#261502] mb-0.5">
        {numero}. {titulo}
      </p>
      {formula}
      <div className="text-xs leading-relaxed text-slate-700 space-y-1.5">{explicacao}</div>
      {fundamento && <p className="mt-1.5 text-[10px] font-medium text-blue-700">{fundamento}</p>}
    </div>
  )
}

export interface PassoPronto {
  numero: string
  titulo: string
  formula: ReactNode
  explicacao: ReactNode
  fundamento?: ReactNode
}

function BlocoPassos({ passos }: { passos: PassoPronto[] }) {
  return (
    <div className="divide-y divide-slate-100">
      {passos.map((p) => (
        <PassoFormula
          key={p.numero}
          numero={p.numero}
          titulo={p.titulo}
          formula={p.formula}
          explicacao={p.explicacao}
          fundamento={p.fundamento}
        />
      ))}
    </div>
  )
}

interface LinhaCustoRegua {
  label: string
  formula: string
  valor: number
  destaque?: boolean
  fundamento?: string
}

interface MarkupPosPassosProps {
  item: MarkupPosColunaResultado
  margemAtivaPct: number
  somaDvPctAtiva: number
  /** Composição do custo (régua do espelho do motor, Card 03) — fornecedor SNP */
  linhasReguaSnp?: LinhaCustoRegua[]
  creditoUnReguaSnp?: number
  qtdCompraReguaSnp?: number
  /** Taxas efetivas lidas do estado da página (mesmas usadas no card) */
  icmsRateEfetivo: number
  cbsRateEfetivo: number
  ibsRateEfetivo: number
  /** Despesas variáveis ativas da sessão (para listar DVs do divisor) */
  despesasVariaveis: { id: string; descricao: string; aliquota?: number }[]
}

/**
 * PASSO A PASSO no formato "fórmula primeiro" (modelo do print da Adri),
 * adaptado por regime do ADQUIRENTE:
 * - LP/LR: fator → divisor → base limpa → preço final (composição ICMS da transição)
 * - SNP: régua SN do adquirente — fator por dentro do DAS unificado + fatias
 * - SNH: régua SN híbrida — DAS por dentro + CBS/IBS por fora (art. 41)
 */
export function MarkupPosPassosMemoria({
  item,
  margemAtivaPct,
  somaDvPctAtiva,
  linhasReguaSnp,
  creditoUnReguaSnp,
  qtdCompraReguaSnp,
  icmsRateEfetivo,
  cbsRateEfetivo,
  ibsRateEfetivo,
  despesasVariaveis,
}: MarkupPosPassosProps) {
  const isClienteLpLr = item.clienteRegime === 'lp' || item.clienteRegime === 'lr'
  const isSnh = item.clienteRegime === 'snh'
  const isSnp = item.clienteRegime === 'snp'

  // ————— Valores lidos do motor (mesmo objeto exibido pela página) —————
  const fator = item.fatorTributarioEfetivo
  const divisor = item.divisorPrincipal
  const divisorSemIcms = item.divisorSemIcms
  const custo = item.custoUnitario
  const baseLimpa = item.baseCalculoIbsCbs
  const preco = item.precoVendaUnitario
  const das = item.fatiasDas

  const listaDvs = despesasVariaveis.map(
    (dv) => `${dv.descricao || 'Despesa'} ${pct(dv.aliquota ?? 0)}`,
  )
  const fraseDvs =
    listaDvs.length > 0 ? <> Despesas variáveis desta simulação: {listaDvs.join('; ')}.</> : null

  // ————— BLOCO 0 — Composição do custo (régua do espelho do motor, Card 03) —————
  const blocoCusto = linhasReguaSnp ? (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <p className="text-[10px] font-black uppercase tracking-wider text-[#b87c14] mb-1">
        Passo 0 — Composição do custo (espelho do motor, Card 03 Compras)
      </p>
      <BlocoPassos
        passos={[
          ...linhasReguaSnp.map<PassoPronto>((linha, idx) => ({
            numero: `0.${idx + 1}`,
            titulo: linha.label,
            formula: (
              <FormulaDestaque>
                <span>{linha.formula}</span>
                {' = '}
                <ValorCaixa>{fmtBRL(linha.valor)}</ValorCaixa>
              </FormulaDestaque>
            ),
            explicacao: (
              <>
                Composição do custo de aquisição — espelho do motor (Card 03 Compras), sem
                recálculo.
              </>
            ),
          })),
          ...(creditoUnReguaSnp !== undefined
            ? [
                {
                  numero: `0.${linhasReguaSnp.length + 1}`,
                  titulo: '(−) Crédito por unidade',
                  formula: (
                    <FormulaDestaque>
                      <span>
                        Crédito por unidade = Parcela creditável ÷ {qtdCompraReguaSnp ?? '—'} un. da
                        compra
                      </span>
                      {' = '}
                      <ValorCaixa>{fmtBRL(creditoUnReguaSnp)}</ValorCaixa>
                    </FormulaDestaque>
                  ),
                  explicacao: (
                    <>
                      Parcela creditável da nota do fornecedor SN dividida pela quantidade da
                      compra.
                    </>
                  ),
                },
              ]
            : []),
        ]}
      />
    </div>
  ) : null

  // ————— BLOCO LP/LR — composição ICMS da transição (fator → divisor → base → preço) —————
  const passosLpLr: PassoPronto[] = [
    {
      numero: '1',
      titulo: 'Calcule o fator que transforma a base limpa em preço final',
      formula: (
        <FormulaDestaque>
          <span>Fator =</span>
          <Fracao num="1 + CBS + IBS" den="1 − ICMS" />
          <span>=</span>
          <Fracao
            num={`1 + ${pct(cbsRateEfetivo)} + ${pct(ibsRateEfetivo)}`}
            den={`1 − ${pct(icmsRateEfetivo)}`}
          />
          <span>= {fator8(fator)}</span>
        </FormulaDestaque>
      ),
      explicacao: (
        <>
          Isso significa que{' '}
          <strong>R$ 1,00 de base limpa gera R$ {fator8(fator)} de preço final</strong>. O numerador
          acrescenta CBS e IBS à base limpa. O denominador insere o ICMS por dentro, conforme a
          premissa paulista usada na sua simulação.
        </>
      ),
      fundamento: 'LC 214/2025, art. 12, §2º, I e V · Sefaz-SP RC 32931/2025',
    },
    {
      numero: '2',
      titulo: 'Calcule o divisor da base limpa',
      formula: (
        <FormulaDestaque>
          <span>
            Divisor da base limpa = 1 − ({pct(somaDvPctAtiva)} + {pct(margemAtivaPct)}) ×{' '}
            {fator8(fator)} = {fator8(divisor)}
          </span>
        </FormulaDestaque>
      ),
      explicacao: (
        <>
          As despesas variáveis de {pct(somaDvPctAtiva)} e a margem de {pct(margemAtivaPct)} incidem
          sobre o <strong>preço final</strong>. Para descobrir quanto elas consomem de cada real da
          base limpa, multiplique a soma dos percentuais pelo fator acima.
          {fraseDvs}
        </>
      ),
      fundamento: 'LC 214/2025, art. 12, caput e §2º — DV e margem incidem sobre o preço final',
    },
    {
      numero: '3',
      titulo: 'Encontre a base limpa (base de cálculo do IBS/CBS)',
      formula: (
        <FormulaDestaque>
          <span>Base limpa =</span>
          <Fracao num="Custo líquido" den="Divisor da base limpa" />
          <span>=</span>
          <Fracao
            num={custo.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            den={fator8(divisor)}
          />
          <span>
            ≈ <ValorCaixa>{fmtBRL(baseLimpa)}</ValorCaixa>
          </span>
        </FormulaDestaque>
      ),
      explicacao: (
        <>
          Assim, {fator6(divisor * 100)}% da base limpa ficam disponíveis para cobrir o custo da
          mercadoria. É sobre essa base que o IBS e a CBS incidem — o ICMS e os próprios IBS/CBS
          ficam fora dela.
        </>
      ),
      fundamento: 'LC 214/2025, art. 12, §2º, I e V',
    },
    {
      numero: '4',
      titulo: 'Encontre o preço final',
      formula: (
        <FormulaDestaque>
          <span>
            Preço final = Base limpa × Fator ≈ <ValorCaixa>{fmtBRL(preco)}</ValorCaixa>
          </span>
        </FormulaDestaque>
      ),
      explicacao: (
        <>
          A base limpa multiplicada pelo fator devolve o preço que o cliente paga — com o ICMS por
          dentro e CBS/IBS por fora. É o valor faturado na nota.
        </>
      ),
      fundamento: 'LC 87/1996, art. 13, §1º, I · Sefaz-SP RC 32303/2025',
    },
  ]

  // ————— BLOCO SNP — régua SN do adquirente (DAS unificado por dentro) —————
  const passosSnp: PassoPronto[] = [
    {
      numero: '1',
      titulo: 'Calcule o fator por dentro do DAS do Simples',
      formula: (
        <FormulaDestaque>
          <span>
            Fator = 1 − {pct(das?.aliquotaTotalPct ?? 0)} = {fator8(fator)}
          </span>
        </FormulaDestaque>
      ),
      explicacao: (
        <>
          Isso significa que <strong>R$ 1,00 de base gera R$ {fator8(fator)} após o DAS</strong>. No
          Simples puro, o DAS unificado carrega todos os tributos — nunca a alíquota cheia de ICMS
          (18%).
        </>
      ),
      fundamento: 'LC 123/2006, art. 18 c/c LC 214/2025, art. 139',
    },
    {
      numero: '2',
      titulo: 'Calcule o divisor da base',
      formula: (
        <FormulaDestaque>
          <span>
            Divisor = [1 − ({pct(somaDvPctAtiva)} + {pct(margemAtivaPct)})] × {fator8(fator)} ={' '}
            {fator8(divisorSemIcms)} × {fator8(fator)} = {fator8(divisor)}
          </span>
        </FormulaDestaque>
      ),
      explicacao: (
        <>
          As despesas variáveis de {pct(somaDvPctAtiva)} e a margem de {pct(margemAtivaPct)} incidem
          sobre o <strong>preço final</strong> — por isso entram multiplicadas pelo fator por dentro
          do DAS.
          {fraseDvs}
        </>
      ),
      fundamento: 'LC 123/2006, art. 18',
    },
    {
      numero: '3',
      titulo: 'Encontre o preço final',
      formula: (
        <FormulaDestaque>
          <span>Preço final =</span>
          <Fracao num="Custo" den="Divisor" />
          <span>=</span>
          <Fracao
            num={custo.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            den={fator8(divisor)}
          />
          <span>
            ≈ <ValorCaixa>{fmtBRL(preco)}</ValorCaixa>
          </span>
        </FormulaDestaque>
      ),
      explicacao: (
        <>
          O custo dividido pelo divisor devolve o preço que o cliente paga — com o DAS por dentro. É
          o valor cobrado do cliente.
        </>
      ),
      fundamento: 'LC 123/2006, art. 18',
    },
    {
      numero: '4',
      titulo: 'Calcule o DAS sobre o preço final',
      formula: (
        <FormulaDestaque>
          <span>
            DAS = Preço final × {pct(das?.aliquotaTotalPct ?? 0)} ={' '}
            <ValorCaixa>{fmtBRL(das?.dasTotal ?? 0)}</ValorCaixa>
          </span>
        </FormulaDestaque>
      ),
      explicacao: <>Recolhimento unificado no DAS — sem alíquota cheia de ICMS (18%).</>,
      fundamento: 'LC 123/2006, art. 18',
    },
    {
      numero: '5',
      titulo: 'Abra o DAS em fatias (partilha do anexo)',
      formula: (
        <FormulaDestaque>
          <span>
            ICMS {pct(das?.icmsPct ?? 0)} = <ValorCaixa>{fmtBRL(das?.icmsValor ?? 0)}</ValorCaixa>
          </span>
          {(das?.cbsPct ?? 0) > 0 && (
            <span>
              CBS {pct(das?.cbsPct ?? 0)} = <ValorCaixa>{fmtBRL(das?.cbsValor ?? 0)}</ValorCaixa>
            </span>
          )}
          {(das?.ibsPct ?? 0) > 0 && (
            <span>
              IBS {pct(das?.ibsPct ?? 0)} = <ValorCaixa>{fmtBRL(das?.ibsValor ?? 0)}</ValorCaixa>
            </span>
          )}
          <span>
            IRPJ/CSLL/CPP {pct(das?.federaisPct ?? 0)} ={' '}
            <ValorCaixa>{fmtBRL(das?.federaisValor ?? 0)}</ValorCaixa>
          </span>
        </FormulaDestaque>
      ),
      explicacao: (
        <>
          Partilha 2027 do anexo do Simples: cada fatia é a fração do DAS que corresponde a cada
          tributo — o ICMS fica unificado dentro do DAS, nunca destacado a 18% (LC 123, art. 23).
        </>
      ),
      fundamento: 'LC 123/2006, art. 23 c/c LC 214/2025, art. 139',
    },
  ]

  // ————— BLOCO SNH — DAS híbrido por dentro + CBS/IBS por fora (art. 41) —————
  const passosSnh: PassoPronto[] = [
    {
      numero: '1',
      titulo: 'Calcule o fator por dentro do DAS híbrido',
      formula: (
        <FormulaDestaque>
          <span>
            Fator = 1 − {pct(das?.aliquotaTotalPct ?? 0)} = {fator8(fator)}
          </span>
        </FormulaDestaque>
      ),
      explicacao: (
        <>
          Isso significa que <strong>R$ 1,00 de base gera R$ {fator8(fator)} após o DAS</strong>. No
          híbrido, o DAS por dentro carrega apenas a fração de ICMS e a fração de IRPJ/CSLL/CPP do
          anexo — CBS e IBS ficam por fora (opt-in do art. 41).
        </>
      ),
      fundamento: 'LC 214/2025, art. 41 c/c art. 12, §2º, V',
    },
    {
      numero: '2',
      titulo: 'Calcule o divisor da base',
      formula: (
        <FormulaDestaque>
          <span>
            Divisor = [1 − ({pct(somaDvPctAtiva)} + {pct(margemAtivaPct)})] × {fator8(fator)} ={' '}
            {fator8(divisorSemIcms)} × {fator8(fator)} = {fator8(divisor)}
          </span>
        </FormulaDestaque>
      ),
      explicacao: (
        <>
          As despesas variáveis de {pct(somaDvPctAtiva)} e a margem de {pct(margemAtivaPct)} incidem
          sobre o <strong>preço final</strong> — por isso entram multiplicadas pelo fator por dentro
          do DAS.
          {fraseDvs}
        </>
      ),
      fundamento: 'LC 214/2025, art. 41 c/c LC 123/2006, art. 18',
    },
    {
      numero: '3',
      titulo: 'Encontre o preço final',
      formula: (
        <FormulaDestaque>
          <span>Preço final =</span>
          <Fracao num="Custo" den="Divisor" />
          <span>=</span>
          <Fracao
            num={custo.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            den={fator8(divisor)}
          />
          <span>
            ≈ <ValorCaixa>{fmtBRL(preco)}</ValorCaixa>
          </span>
        </FormulaDestaque>
      ),
      explicacao: (
        <>
          O custo dividido pelo divisor devolve o preço que o cliente paga — com o DAS híbrido por
          dentro. É o valor cobrado do cliente.
        </>
      ),
      fundamento: 'LC 214/2025, art. 41',
    },
    {
      numero: '4',
      titulo: 'Calcule o DAS híbrido sobre o preço final',
      formula: (
        <FormulaDestaque>
          <span>
            DAS = Preço final × {pct(das?.aliquotaTotalPct ?? 0)} ={' '}
            <ValorCaixa>{fmtBRL(das?.dasTotal ?? 0)}</ValorCaixa>
          </span>
        </FormulaDestaque>
      ),
      explicacao: (
        <>
          No híbrido, o DAS por dentro carrega apenas ICMS ({pct(das?.icmsPct ?? 0)}) + federais
          IRPJ/CSLL/CPP ({pct(das?.federaisPct ?? 0)}). CBS e IBS ficam por fora.
        </>
      ),
      fundamento: 'LC 214/2025, art. 41',
    },
    {
      numero: '5',
      titulo: 'Encontre a base de cálculo do IBS/CBS (preço sem o ICMS do DAS)',
      formula: (
        <FormulaDestaque>
          <span>
            Base IBS/CBS = Preço final − ICMS do DAS = {fmtBRL(preco)} −{' '}
            {fmtBRL(das?.icmsValor ?? 0)} = <ValorCaixa>{fmtBRL(baseLimpa)}</ValorCaixa>
          </span>
        </FormulaDestaque>
      ),
      explicacao: (
        <>
          O IBS e a CBS incidem sobre a base limpa de ICMS — o ICMS e os próprios IBS/CBS ficam fora
          dessa base.
        </>
      ),
      fundamento: 'LC 214/2025, art. 12, §2º, V',
    },
    {
      numero: '6',
      titulo: 'Acrescente CBS e IBS por fora (compondo a nota fiscal)',
      formula: (
        <FormulaDestaque>
          <span>
            CBS = {fmtBRL(baseLimpa)} × {pct(cbsRateEfetivo)} ={' '}
            <ValorCaixa>{fmtBRL(item.cbsUnitario)}</ValorCaixa>
          </span>
          <span>
            IBS = {fmtBRL(baseLimpa)} × {pct(ibsRateEfetivo)} ={' '}
            <ValorCaixa>{fmtBRL(item.ibsUnitario)}</ValorCaixa>
          </span>
          <span>
            Nota fiscal = {fmtBRL(preco)} + {fmtBRL(item.cbsUnitario)} + {fmtBRL(item.ibsUnitario)}{' '}
            = <ValorCaixa>{fmtBRL(item.totalNotaUnitario)}</ValorCaixa>
          </span>
        </FormulaDestaque>
      ),
      explicacao: (
        <>
          CBS e IBS saem por fora, sobre a base sem ICMS — o cliente paga preço + CBS + IBS, e essa
          é a nota fiscal completa.
        </>
      ),
      fundamento: 'LC 214/2025, art. 12, §2º, I e V',
    },
  ]

  const passos = isClienteLpLr ? passosLpLr : isSnh ? passosSnh : passosSnp

  return (
    <div className="space-y-3">
      {blocoCusto}
      <div className="rounded-xl border border-slate-200 bg-white p-3">
        <p className="text-[10px] font-black uppercase tracking-wider text-[#b87c14] mb-1">
          {isClienteLpLr
            ? 'Linha de raciocínio do markup — fator → divisor → base limpa → preço final'
            : isSnh
              ? 'Linha de raciocínio do markup — fator SNH → divisor → preço final → nota'
              : 'Linha de raciocínio do markup — fator SNP → divisor → preço final → DAS'}
        </p>
        <BlocoPassos passos={passos} />
      </div>
    </div>
  )
}
