import { describe, expect, test } from 'bun:test';
import { dominio, fichaTexto, lerCampos, matchesBusca, parseScript, sortMateriais, splitChaves, statusEdital } from '../src/lib/materialApoio';

describe('material de apoio', () => {
  test('fixados vêm primeiro, depois pela ordem', () => {
    const r = sortMateriais([
      { titulo: 'c', fixado: false, ordem: 1 },
      { titulo: 'b', fixado: true, ordem: 9 },
      { titulo: 'a', fixado: false, ordem: 0 },
      { titulo: 'd', fixado: true, ordem: 2 },
    ]);
    expect(r.map(m => m.titulo)).toEqual(['d', 'b', 'a', 'c']);
  });

  test('busca olha título, descrição e conteúdo', () => {
    const m = { titulo: 'Script de Ligação', descricao: 'Primeiro contato', conteudo: 'Olá, falo da PQA' };
    expect(matchesBusca(m, 'ligacao')).toBe(true);
    expect(matchesBusca(m, 'CONTATO')).toBe(true);
    expect(matchesBusca(m, 'pqa')).toBe(true);
    expect(matchesBusca(m, 'edital')).toBe(false);
    expect(matchesBusca(m, '  ')).toBe(true);
  });

  test('selo do edital: vigente, vencido e conferir prazo', () => {
    expect(statusEdital('2026-12-15', '2026-11-30')).toEqual({ status: 'vigente', label: 'Vigente até 15/12' });
    expect(statusEdital('2026-11-30', '2026-11-30').status).toBe('vigente');
    expect(statusEdital('2026-11-29', '2026-11-30')).toEqual({ status: 'vencido', label: 'Vencido' });
    expect(statusEdital(null, '2026-11-30')).toEqual({ status: 'conferir', label: 'Conferir prazo' });
  });

  test('linhas que começam com ETAPA viram subtítulos', () => {
    const b = parseScript('Abertura\nlinha 2\nETAPA 1 - Rapport\nfale assim\n\nETAPA 2 - Dor\noutra');
    expect(b.map(x => x.tipo)).toEqual(['texto', 'etapa', 'texto', 'etapa', 'texto']);
    expect(b[0]).toEqual({ tipo: 'texto', texto: 'Abertura\nlinha 2' });
    expect(b[1]).toEqual({ tipo: 'etapa', texto: 'ETAPA 1 - Rapport', id: 'etapa-1' });
    expect(b[3]).toEqual({ tipo: 'etapa', texto: 'ETAPA 2 - Dor', id: 'etapa-2' });
  });

  test('trechos entre chaves são destacados', () => {
    expect(splitChaves('Olá {nome}, da {nome da empresa}!')).toEqual([
      { texto: 'Olá ', chave: false },
      { texto: '{nome}', chave: true },
      { texto: ', da ', chave: false },
      { texto: '{nome da empresa}', chave: true },
      { texto: '!', chave: false },
    ]);
  });

  test('copiar tudo da ficha usa "Rótulo: valor"', () => {
    const campos = lerCampos([{ rotulo: 'CNPJ', valor: '12.345.678/0001-90' }, { rotulo: '', valor: '' }, { rotulo: 'Pix', valor: 'financeiro@pqa.com' }]);
    expect(fichaTexto(campos)).toBe('CNPJ: 12.345.678/0001-90\nPix: financeiro@pqa.com');
    expect(lerCampos(null)).toEqual([]);
  });

  test('domínio do link', () => {
    expect(dominio('https://www.gov.br/pgfn/edital')).toBe('gov.br');
    expect(dominio('regularize.pgfn.gov.br/x')).toBe('regularize.pgfn.gov.br');
    expect(dominio('')).toBe('');
  });
});
