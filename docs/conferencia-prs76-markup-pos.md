# Conferência da sinalização PRS 76/2026 — Calculadora Markup Pós-Reforma (`/demo/markup-pos`)

**Tarefa 4 (final) do plano em etapas chancelado pela Adri · 09/12/2026 (data da PRS) · conferência executada após as tarefas 1–3** (régua do preço final v0.0.516, ouros regravados v0.0.519/520, memórias de cálculo auditadas v0.0.521).

## Escopo conferido

`src/pages/demo/MarkupPosPage.tsx` (página) e `src/lib/markupPosCalculations.ts` (motor).

## Resultado: 100% INTEGRA — nenhuma correção necessária, nenhum cálculo/valor/teste alterado

| Ponto verificado                                                                                                                                                                                                                                                   | Onde                                                           | Estado                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- | ---------------------- |
| Badge **"Fixada pelo Senado"** junto ao campo CBS 2027 (Por Fora)                                                                                                                                                                                                  | MarkupPosPage.tsx, bloco "CBS 2027 com Sinalização Permanente" | ✔ intacto              |
| Constantes `CBS_REFERENCIA_PCT: 10.5` / `CBS_PADRAO_PCT: 10.4` com citação PRS 76/2026 de 09/12/2026                                                                                                                                                               | MarkupPosPage.tsx (referências de ouro do arquivo)             | ✔ intactas             |
| Box **"Sinalização Legal Permanente (LC 214/2025)"**: referência 10,5% em 2027, alíquota-padrão 10,4% (redução de 0,1 p.p. que compensa o IBS de 0,1% em 2027–2028, art. 349 §14), PIS/COFINS extintos em 2027 (art. 334, II), IBS 0,10% alíquota-teste (art. 346) | MarkupPosPage.tsx                                              | ✔ intacto              |
| Memórias de cálculo (linhas "CBS 2027: … — alíquota-padrão; referência 10,5% fixada pelo Senado (PRS 76/2026, LC 214/2025 art. 349 §14)")                                                                                                                          | MarkupPosPage.tsx, memória LP/LR                               | ✔ intactas             |
| Rodapé "Fundamentação Legal": "CBS 2027 fixada pelo Senado — PRS 76/2026 (art. 349, §14, LC 214/2025): referência 10,5%, alíquota-padrão 10,4%"                                                                                                                    | MarkupPosPage.tsx, modal de memória                            | ✔ intacto              |
| Motor: `CBS_PADRAO_PCT: 10.4` — "referência 10,5% fixada pelo Senado, PRS 76/2026; LC 214 art. 349 §14"                                                                                                                                                            | markupPosCalculations.ts, `REFERENCIAS_MARKUP_POS`             | ✔ intacto              |
| Motor: `IBS_PADRAO_PCT: 0.1` — alíquota-teste LC 214 art. 346                                                                                                                                                                                                      | markupPosCalculations.ts                                       | ✔ intacto              |
| Remanescentes de estimativa antiga (`11,3` / `11.3` / `11,30` / "Estimativa Senado") na página ou no motor                                                                                                                                                         | grep em ambos os arquivos                                      | ✔ **zero ocorrências** |

Nota: os únicos `11.3` do projeto estão no cronograma de transição 2029–2032 de `src/lib/art12Calculations.ts` (módulo CmvArt12, fora do escopo desta página) — valores pós-2028 que a fonte não atualizou; não são remanescentes da Markup Pós.

## Conclusão

A sinalização legal da fixação do Senado sobreviveu íntegra às reescritas das tarefas 1–3 (régua do preço final, ouros, memórias). Nos termos da tarefa ("Se tudo estiver íntegro, NÃO alterar nada"), **nada foi alterado** em cálculo, fórmula, ouro ou teste; este arquivo registra apenas a conferência. Plano de 4 tarefas **encerrado**.
