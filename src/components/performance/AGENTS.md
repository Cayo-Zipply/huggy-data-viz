# Performance page

- /performance (admin only) is read-only towards Meta: it reads fn_perf_mes, fn_perf_anuncios and mkt_atribuicao_cobertura and writes only mkt_perf_config (upsert by `mes`, 'padrao' = default); never recompute backend figures in the frontend except the table total row. Period math, formatting, totals, sorting, coverage and percent↔fraction conversion live in src/lib/performance with unit tests, so the page stays presentation-only.
