import { describe, expect, test } from 'bun:test';
import { maskToken, mergeUsoTime, msToSeconds, normalizeGatilho, normalizeGatilhos, pctUtil, reorderEtapas } from '../src/lib/copiloto';

describe('copiloto', () => {
  test('frase-chave vira minúscula, sem acento e sem espaços nas pontas', () => {
    expect(normalizeGatilho('Quem decide com você')).toBe('quem decide com voce');
    expect(normalizeGatilho('  Não É Caro ')).toBe('nao e caro');
    expect(normalizeGatilhos(['Você', 'voce', '  ', '997'])).toEqual(['voce', '997']);
  });
  test('código mascarado mostra só os 4 últimos', () => {
    expect(maskToken('cp_abcdef123456')).toBe('cp_••••••••3456');
    expect(maskToken(null)).toBe('');
  });
  test('% útil = 👍 / (👍+👎)', () => {
    expect(pctUtil(3, 1)).toBe(75);
    expect(pctUtil(0, 0)).toBeNull();
    expect(pctUtil(null, null)).toBeNull();
  });
  test('tempo da IA em segundos com 1 casa', () => {
    expect(msToSeconds(2345)).toBe('2,3 s');
    expect(msToSeconds(null)).toBe('—');
  });
  test('reordenar regrava ordem 1..N', () => {
    const r = reorderEtapas([{ id: 'a', ordem: 1 }, { id: 'b', ordem: 2 }, { id: 'c', ordem: 3 }], 2, 0);
    expect(r.map(e => [e.id, e.ordem])).toEqual([['c', 1], ['a', 2], ['b', 3]]);
  });
  test('uso do time inclui quem só tem configuração', () => {
    const uso = [{ user_id: 'u1', nome: 'Luka', reunioes: 2, cards: 1, uteis: 1, inuteis: 0, etapas_marcadas: 5, ms_ia_medio: 1000, ultimo_uso: null }];
    const r = mergeUsoTime(uso, [{ user_id: 'u1', modo: 'completo' }, { user_id: 'u2', modo: 'checklist' }], { u2: 'Fillipe' });
    expect(r.map(x => [x.nome, x.modo, x.reunioes])).toEqual([['Fillipe', 'checklist', 0], ['Luka', 'completo', 2]]);
  });
});
