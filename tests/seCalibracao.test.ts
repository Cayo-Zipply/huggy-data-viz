import { describe, expect, test } from 'bun:test';
import { alternarVeredito, lerNota, nomeCriterio, proximoPendente, resumoMedidor, rotuloFalta, rotuloQuem, type MedidorSemana } from '../src/lib/seCalibracao';

const semana = (s: string, pct: number): MedidorSemana => ({ semana: s, pct_concordo: pct, pontos_avaliados: 1, dif_media_ponto: 1, reunioes_calibradas: 1, dif_media_nota: 1 });

describe('Black Ops — Calibrar', () => {
  test('critérios e tipos de falta aparecem em português', () => {
    expect(nomeCriterio('abertura_investigacao')).toBe('Abertura e investigação');
    expect(nomeCriterio('contorno_objecao')).toBe('Contorno de objeção');
    expect(nomeCriterio('faltas_graves')).toBe('Falta grave');
    expect(nomeCriterio('novo_criterio')).toBe('novo_criterio');
    expect(rotuloFalta(3)).toBe('tipo 3 · Culpou o cliente');
    expect(rotuloFalta('7')).toBe('tipo 7 · Explicação contraditória/foco em desconto');
    expect(rotuloFalta(null)).toBeNull();
    expect([rotuloQuem('closer'), rotuloQuem('cliente'), rotuloQuem(null)]).toEqual(['Closer', 'Cliente', null]);
  });
  test('clicar de novo em Concordo/Discordo desmarca; clicar no outro troca', () => {
    expect(alternarVeredito(null, 'concordo')).toBe('concordo');
    expect(alternarVeredito('concordo', 'concordo')).toBeNull();
    expect(alternarVeredito('concordo', 'discordo')).toBe('discordo');
  });
  test('nota é opcional, de 0 ao máximo, e aceita vírgula', () => {
    expect(lerNota('', 10)).toEqual({ ok: true, valor: null });
    expect(lerNota(' 7,5 ', 10)).toEqual({ ok: true, valor: 7.5 });
    expect(lerNota('0', 10)).toEqual({ ok: true, valor: 0 });
    expect(lerNota('10', 10)).toEqual({ ok: true, valor: 10 });
    expect(lerNota('11', 10)).toEqual({ ok: false });
    expect(lerNota('55', 100)).toEqual({ ok: true, valor: 55 });
    expect(lerNota('101', 100)).toEqual({ ok: false });
    expect(lerNota('-1', 10)).toEqual({ ok: false });
    expect(lerNota('abc', 10)).toEqual({ ok: false });
  });
  test('ao concluir vai para o próximo pendente da fila, dando a volta', () => {
    const fila = [{ id: 'a', status: 'pendente' }, { id: 'b', status: 'pendente' }, { id: 'c', status: 'calibrado' }, { id: 'd', status: 'pendente' }];
    expect(proximoPendente(fila, 'b')?.id).toBe('d');
    expect(proximoPendente(fila, 'd')?.id).toBe('a');
    expect(proximoPendente([{ id: 'a', status: 'pendente' }], 'a')).toBeNull();
    expect(proximoPendente([{ id: 'a', status: 'pendente' }, { id: 'c', status: 'ignorado' }], 'a')).toBeNull();
  });
  test('medidor usa a semana mais recente e só as últimas 8, em ordem', () => {
    const rows = Array.from({ length: 10 }, (_, i) => semana(`2026-${String(i + 1).padStart(2, '0')}-05`, i)).reverse();
    const r = resumoMedidor(rows);
    expect(r.atual?.semana).toBe('2026-10-05');
    expect(r.serie.map(s => s.pct_concordo)).toEqual([2, 3, 4, 5, 6, 7, 8, 9]);
    expect(resumoMedidor([])).toEqual({ atual: null, serie: [] });
  });
});
