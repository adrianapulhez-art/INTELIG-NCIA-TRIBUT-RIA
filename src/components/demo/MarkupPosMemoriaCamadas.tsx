import { Layers } from 'lucide-react'
import { formatBRL } from '@/lib/taxCalculations'
import type { MarkupPosColunaResultado } from '@/lib/markupPosCalculations'

/**
 * CAMADA 1 DA MEMÓRIA DE CÁLCULO — RESUMO ENXUTO (pedido Adri)
 *
 * Sempre visível no topo do modal: custo → divisor → preço final, com os
 * valores que a página já exibe (mesmo MarkupPosColunaResultado do motor vivo).
 * Os detalhes (fundamentação, tabela completa, fechamento) ficam nas camadas
 * recolhíveis da página — nada aqui recalcula nada.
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

const pctBr = (v: number) => `${v.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`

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

  const linhas: { rotulo: string; detalhe: string; valor: string; forte?: boolean }[] = []

  // Composição do custo quando o fornecedor é SNP (régua do espelho do motor)
  if (linhasReguaSnp) {
    for (const linha of linhasReguaSnp) {
      linhas.push({
        rotulo: linha.label,
        detalhe: 'Composição do custo — espelho do motor (Card 03)',
        valor: formatBRL(linha.valor),
      })
    }
    if (creditoUnReguaSnp !== undefined) {
      linhas.push({
        rotulo: '(−) Crédito por unidade',
        detalhe: `Parcela creditável ÷ ${qtdCompraReguaSnp ?? '—'} un. da compra`,
        valor: formatBRL(creditoUnReguaSnp),
      })
    }
  }

  linhas.push({
    rotulo: '1. Custo',
    detalhe: 'Lido do Card 03 da Calculadora de Compras',
    valor: formatBRL(item.custoUnitario),
    forte: true,
  })

  if (isClienteLpLr) {
    linhas.push(
      {
        rotulo: '2. Divisor',
        detalhe: `1 − (DV ${pctBr(somaDvPctAtiva)} + Margem ${pctBr(margemAtivaPct)}) × Fator ${item.fatorTributarioEfetivo.toFixed(4)}`,
        valor: item.divisorPrincipal.toFixed(6),
      },
      {
        rotulo: '3. Preço final',
        detalhe: 'Custo ÷ Divisor, com gross-up do ICMS por dentro',
        valor: formatBRL(item.precoVendaUnitario),
        forte: true,
      },
      {
        rotulo: 'Nota fiscal',
        detalhe: 'Total cobrado do cliente (CBS e IBS destacados por fora)',
        valor: formatBRL(item.totalNotaUnitario),
      },
    )
  } else if (isSnhCliente) {
    linhas.push(
      {
        rotulo: '2. Divisor SNH',
        detalhe: `[1 − (DV ${pctBr(somaDvPctAtiva)} + Margem ${pctBr(margemAtivaPct)})] × Fator por dentro do DAS híbrido = ${item.divisorPrincipal.toFixed(6)}`,
        valor: item.divisorPrincipal.toFixed(6),
      },
      {
        rotulo: '3. Base CBS/IBS',
        detalhe: 'Preço − ICMS do DAS (LC 214/2025, art. 12, §2º, V)',
        valor: formatBRL(item.baseCalculoIbsCbs),
      },
      {
        rotulo: '4. Preço final',
        detalhe: 'Custo ÷ Divisor, com DAS híbrido por dentro',
        valor: formatBRL(item.precoVendaUnitario),
        forte: true,
      },
      {
        rotulo: 'Nota fiscal',
        detalhe: 'Preço + CBS por fora + IBS por fora',
        valor: formatBRL(item.totalNotaUnitario),
      },
    )
  } else {
    linhas.push(
      {
        rotulo: '2. Divisor SNP',
        detalhe: `[1 − (DV ${pctBr(somaDvPctAtiva)} + Margem ${pctBr(margemAtivaPct)})] × Fator por dentro do Simples = ${item.divisorPrincipal.toFixed(6)}`,
        valor: item.divisorPrincipal.toFixed(6),
      },
      {
        rotulo: '3. Preço final',
        detalhe: 'Custo ÷ Divisor, com DAS por dentro (LC 123/2006, art. 18)',
        valor: formatBRL(item.precoVendaUnitario),
        forte: true,
      },
      {
        rotulo: 'Nota fiscal',
        detalhe: 'Total cobrado do cliente (DAS unificado por dentro)',
        valor: formatBRL(item.totalNotaUnitario),
      },
    )
  }

  return (
    <div className="rounded-xl border border-[#b87c14]/50 bg-[#fff9eb]/70 p-3">
      <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#261502] mb-2">
        <Layers className="w-3.5 h-3.5 text-[#b87c14]" />
        <span>Resumo — Custo → Divisor → Preço final</span>
      </div>
      <table className="w-full border-collapse text-left text-xs">
        <tbody className="text-slate-800">
          {linhas.map((l, i) => (
            <tr key={i} className={l.forte ? 'font-semibold text-[#261502]' : ''}>
              <td className="py-1 pr-2 align-top w-1/3">{l.rotulo}</td>
              <td className="py-1 pr-2 align-top text-slate-600 text-[11px]">{l.detalhe}</td>
              <td className="py-1 align-top text-right font-mono font-bold whitespace-nowrap">
                {l.valor}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
