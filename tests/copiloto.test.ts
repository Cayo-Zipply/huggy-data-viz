import { describe, expect, test } from 'bun:test';
import { countWords, gatilhoCasa, matchObjecoes, uniqueCodigo, maskToken, mergeUsoTime, msToSeconds, normalizeGatilho, normalizeGatilhos, pctUtil, reorderEtapas } from '../src/lib/copiloto';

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
  test('frase de objeção casa no começo de palavra', () => {
    expect(gatilhoCasa('apertad', 'Tá meio apertado esse mês')).toBe(true);
    expect(gatilhoCasa('apertad', 'a situação é apertada')).toBe(true);
    expect(gatilhoCasa('apertad', 'ficou reapertado')).toBe(false);
  });
  test('* pula até 3 palavras', () => {
    expect(gatilhoCasa('falar com * socio', 'Preciso falar com o meu sócio.')).toBe(true);
    expect(gatilhoCasa('falar com * socio', 'falar com sócio')).toBe(true);
    expect(gatilhoCasa('falar com * socio', 'falar com o meu querido e velho sócio')).toBe(false);
  });
  test('teste de fala: só ativas, menor prioridade primeiro', () => {
    const objs = [
      { nome: 'Preço', ativo: true, gatilhos: ['caro'], prioridade: 30, ordem: 1 },
      { nome: 'Decisor', ativo: true, gatilhos: ['falar com * socio'], prioridade: 10, ordem: 2 },
      { nome: 'Inativa', ativo: false, gatilhos: ['caro'], prioridade: 5, ordem: 3 },
    ];
    expect(matchObjecoes(objs, 'Achei caro, vou falar com meu sócio').map(m => m.objecao.nome)).toEqual(['Decisor', 'Preço']);
    expect(matchObjecoes(objs, '   ')).toEqual([]);
  });
  test('código vem do nome, sem espaço e único', () => {
    expect(uniqueCodigo('Preciso falar com o sócio', [])).toBe('preciso_falar_com_o_socio');
    expect(uniqueCodigo('Está caro', ['esta_caro', 'esta_caro_2'])).toBe('esta_caro_3');
  });
  test('contador de palavras', () => {
    expect(countWords('  Entendo,  faz sentido ')).toBe(3);
    expect(countWords('')).toBe(0);
  });
});
