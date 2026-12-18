import { Layers } from 'lucide-react'
import { formatBRL } from '@/lib/taxCalculations'
import type { MarkupPosColunaResultado } from '@/lib/markupPosCalculations'
import { ValorCaixa, Fracao } from '@/components/demo/MarkupPosMemoriaPassos'

/**
 * CAMADA 1 DA MEMÓRIA DE CÁLCULO — RESUMO ENXUTO (pedido Adri)
 *
 * Sempre visível no topo do modal, agora no MODELO FÓRMULA-PRIMEIRO do print
 * (v0.0.537): cada passo abre com a fórmula em destaque e a explicação curta
 * vem abaixo. Mesmo MarkupPosColunaResultado do motor vivo — zero recálculo.
 * Os detalhes ficam nas camadas recolhíveis da página.
 */

interface MarkupPosMemoriaResumoProps {
  item: MarkupPosColunaResultado
  margemAtivaPct: number
  somaDvPctAtiva: number
  /** Linhas da régua do custo (fornecedor SNP — espelho do motor, Card 03) */
  linhasReguaSnp?: { label: string; valor: number }[]
  creditoUnReguaSnp?: number
  qtdCompraReguaSnp?: number
}

const fator8 = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 8 })
const pctBr = (v: number) => `${v.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`

interface PassoResumo {
  numero: string
  titulo: string
  formula: React.ReactNode
  explicacao: React.ReactNode
  forte?: boolean
}

export function MarkupPosMemoriaResumo({
  item,
  margemAtivaPct,
  somaDvPctAtiva,
  linhasReguaSnp,
  creditoUnReguaSnp,
  qtdCompraReguaSnp,
}: MarkupPosMemoriaResumoProps) {
  const isClienteLpLr = item.clienteRegime === 'lp' || item.clienteRegime === 'lr'
  const isSnhCliente = item.clienteRegime === 'snh'

  const passos: PassoResumo[] = []

  // Composição do custo quando o fornecedor é SNP (régua do espelho do motor)
  if (linhasReguaSnp) {
    for (const linha of linhasReguaSnp) {
      passos.push({
        numero: '0',
        titulo: linha.label,
        formula: (
          <>
            <span>{linha.label}</span>
            {' = '}
            <ValorCaixa>{formatBRL(linha.valor)}</ValorCaixa>
          </>
        ),
        explicacao: <>Espelho do motor (Card 03 Compras) — sem recálculo.</>,
      })
    }
    if (creditoUnReguaSnp !== undefined) {
      passos.push({
        numero: '0',
        titulo: '(−) Crédito por unidade',
        formula: (
          <>
            <span>Crédito = Parcela creditável ÷ {qtdCompraReguaSnp ?? '—'} un.</span>
            {' = '}
            <ValorCaixa>{formatBRL(creditoUnReguaSnp)}</ValorCaixa>
          </>
        ),
        explicacao: <>Mesmo valor do Card 03 da Calculadora de Compras.</>,
      })
    }
  }

  if (isClienteLpLr) {
    passos.push(
      {
        numero: '1',
        titulo: 'Fator que transforma a base limpa em preço final',
        formula: (
          <>
            <span>Fator =</span>
            <Fracao num="1 + CBS + IBS" den="1 − ICMS" />
            <span>= {fator8(item.fatorTributarioEfetivo)}</span>
          </>
        ),
        explicacao: (
          <>
            R$ 1,00 de base limpa gera R$ {fator8(item.fatorTributarioEfetivo)} de preço final —
            ICMS por dentro, CBS/IBS por fora.
          </>
        ),
      },
      {
        numero: '2',
        titulo: 'Divisor da base limpa',
        formula: (
          <>
            <span>
              Divisor = 1 − ({pctBr(somaDvPctAtiva)} + {pctBr(margemAtivaPct)}) ×{' '}
              {fator8(item.fatorTributarioEfetivo)} = {fator8(item.divisorPrincipal)}
            </span>
          </>
        ),
        explicacao: <>DV e margem incidem sobre o preço final (modelo agente).</>,
      },
      {
        numero: '3',
        titulo: 'Base limpa (base de cálculo do IBS/CBS)',
        formula: (
          <>
            <span>Base limpa =</span>
            <Fracao num="Custo líquido" den="Divisor da base limpa" />
            <span>
              ≈ <ValorCaixa>{formatBRL(item.baseCalculoIbsCbs)}</ValorCaixa>
            </span>
          </>
        ),
        explicacao: <>O custo dividido pelo divisor revela quanto da venda cobre a mercadoria.</>,
      },
      {
        numero: '4',
        titulo: 'Preço final',
        formula: (
          <>
            <span>
              Preço final = Base limpa × Fator ≈{' '}
              <ValorCaixa>{formatBRL(item.precoVendaUnitario)}</ValorCaixa>
            </span>
          </>
        ),
        explicacao: <>Custo {formatBRL(item.custoUnitario)} lido do Card 03 Compras.</>,
        forte: true,
      },
      {
        numero: '5',
        titulo: 'Nota fiscal',
        formula: (
          <>
            <span>
              Nota fiscal = <ValorCaixa>{formatBRL(item.totalNotaUnitario)}</ValorCaixa>
            </span>
          </>
        ),
        explicacao: <>Total cobrado do cliente (CBS e IBS destacados por fora).</>,
      },
    )
  } else if (isSnhCliente) {
    const das = item.fatiasDas
    passos.push(
      {
        numero: '1',
        titulo: 'Fator por dentro do DAS híbrido',
        formula: (
          <>
            <span>
              Fator = 1 − {pctBr(das?.aliquotaTotalPct ?? 0)} ={' '}
              {fator8(item.fatorTributarioEfetivo)}
            </span>
          </>
        ),
        explicacao: <>DAS por dentro só com ICMS + federais; CBS e IBS ficam por fora.</>,
      },
      {
        numero: '2',
        titulo: 'Divisor da base',
        formula: (
          <>
            <span>
              Divisor = [1 − ({pctBr(somaDvPctAtiva)} + {pctBr(margemAtivaPct)})] ×{' '}
              {fator8(item.fatorTributarioEfetivo)} = {fator8(item.divisorPrincipal)}
            </span>
          </>
        ),
        explicacao: <>DV e margem incidem sobre o preço final.</>,
      },
      {
        numero: '3',
        titulo: 'Preço final',
        formula: (
          <>
            <span>Preço final =</span>
            <Fracao num="Custo" den="Divisor" />
            <span>
              ≈ <ValorCaixa>{formatBRL(item.precoVendaUnitario)}</ValorCaixa>
            </span>
          </>
        ),
        explicacao: <>Custo {formatBRL(item.custoUnitario)} lido do Card 03 Compras.</>,
        forte: true,
      },
      {
        numero: '4',
        titulo: 'Base CBS/IBS (preço sem o ICMS do DAS)',
        formula: (
          <>
            <span>
              Base IBS/CBS = {formatBRL(item.precoVendaUnitario)} − {formatBRL(das?.icmsValor ?? 0)}{' '}
              = <ValorCaixa>{formatBRL(item.baseCalculoIbsCbs)}</ValorCaixa>
            </span>
          </>
        ),
        explicacao: <>O IBS e a CBS incidem sobre a base limpa de ICMS.</>,
      },
      {
        numero: '5',
        titulo: 'Nota fiscal',
        formula: (
          <>
            <span>
              Nota fiscal = <ValorCaixa>{formatBRL(item.totalNotaUnitario)}</ValorCaixa>
            </span>
          </>
        ),
        explicacao: <>Preço + CBS por fora + IBS por fora.</>,
      },
    )
  } else {
    const das = item.fatiasDas
    passos.push(
      {
        numero: '1',
        titulo: 'Fator por dentro do DAS do Simples',
        formula: (
          <>
            <span>
              Fator = 1 − {pctBr(das?.aliquotaTotalPct ?? 0)} ={' '}
              {fator8(item.fatorTributarioEfetivo)}
            </span>
          </>
        ),
        explicacao: <>DAS unificado — nunca a alíquota cheia de ICMS (18%).</>,
      },
      {
        numero: '2',
        titulo: 'Divisor da base',
        formula: (
          <>
            <span>
              Divisor = [1 − ({pctBr(somaDvPctAtiva)} + {pctBr(margemAtivaPct)})] ×{' '}
              {fator8(item.fatorTributarioEfetivo)} = {fator8(item.divisorPrincipal)}
            </span>
          </>
        ),
        explicacao: <>DV e margem incidem sobre o preço final.</>,
      },
      {
        numero: '3',
        titulo: 'Preço final',
        formula: (
          <>
            <span>Preço final =</span>
            <Fracao num="Custo" den="Divisor" />
            <span>
              ≈ <ValorCaixa>{formatBRL(item.precoVendaUnitario)}</ValorCaixa>
            </span>
          </>
        ),
        explicacao: <>Custo {formatBRL(item.custoUnitario)} lido do Card 03 Compras.</>,
        forte: true,
      },
      {
        numero: '4',
        titulo: 'DAS sobre o preço final',
        formula: (
          <>
            <span>
              DAS = {formatBRL(item.precoVendaUnitario)} × {pctBr(das?.aliquotaTotalPct ?? 0)} ={' '}
              <ValorCaixa>{formatBRL(das?.dasTotal ?? 0)}</ValorCaixa>
            </span>
          </>
        ),
        explicacao: <>Recolhimento unificado no DAS (LC 123/2006, art. 18).</>,
      },
      {
        numero: '5',
        titulo: 'Nota fiscal',
        formula: (
          <>
            <span>
              Nota fiscal = <ValorCaixa>{formatBRL(item.totalNotaUnitario)}</ValorCaixa>
            </span>
          </>
        ),
        explicacao: <>Total cobrado do cliente (DAS unificado por dentro).</>,
      },
    )
  }

  return (
    <div className="rounded-xl border border-[#b87c14]/50 bg-[#fff9eb]/70 p-3 font-mono">
      <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#261502] mb-2">
        <Layers className="w-3.5 h-3.5 text-[#b87c14]" />
        <span>Resumo — linha de raciocínio do markup (fórmula primeiro)</span>
      </div>
      <div className="divide-y divide-amber-900/10">
        {passos.map((p, i) => (
          <div key={i} className="py-1.5">
            <p className={`text-[11px] font-bold ${p.forte ? 'text-[#261502]' : 'text-slate-700'}`}>
              {p.numero === '0' ? '' : `${p.numero}. `}
              {p.titulo}
            </p>
            <div className="my-0.5 flex flex-wrap items-center gap-x-1 gap-y-1 text-center text-[11px] text-slate-900">
              {p.formula}
            </div>
            <p className="text-[10px] leading-snug text-slate-600">{p.explicacao}</p>
          </div>
        ))}
      </div>
    </div>
  )
}
