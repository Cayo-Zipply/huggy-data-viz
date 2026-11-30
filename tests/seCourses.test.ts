import { describe, expect, test } from 'bun:test';
import { certificateFileError, certificatePath, commercialUserIds, courseCost, courseDeadline, courseHours, isOverdue, teamCourseGroups, type TeamCourseStatus } from '../src/lib/seCourses';

const row = (o: Partial<TeamCourseStatus>): TeamCourseStatus => ({ curso_id: 'c1', curso: 'Inbound', obrigatorio: true, prazo: null, user_id: 'u1', nome: 'Ana', email: null, status: 'nao_enviado', enviado_em: null, data_conclusao: null, storage_path: null, observacao: null, ...o });

describe('certificado', () => {
  test('fica na pasta do próprio usuário', () => expect(certificatePath('uid', 'curso')).toBe('uid/curso.pdf'));
  test('aceita só PDF de até 10 MB', () => {
    expect(certificateFileError({ name: 'c.pdf', type: 'application/pdf', size: 10 * 1024 * 1024 })).toBeNull();
    expect(certificateFileError({ name: 'c.pdf', type: 'application/pdf', size: 10 * 1024 * 1024 + 1 })).toMatch(/10 MB/);
    expect(certificateFileError({ name: 'c.png', type: 'image/png', size: 100 })).toMatch(/PDF/);
    expect(certificateFileError({ name: 'c.pdf', type: 'image/png', size: 100 })).toMatch(/PDF/);
    expect(certificateFileError(null)).toBeTruthy();
  });
});

describe('dados do curso', () => {
  test('custo zero vira Gratuito', () => { expect(courseCost(0)).toBe('Gratuito'); expect(courseCost('Gratuito')).toBe('Gratuito'); expect(courseCost(null)).toBeNull(); });
  test('carga horária e prazo', () => {
    expect(courseHours(8)).toBe('8h');
    expect(courseDeadline('2026-12-15')).toBe('até 15/12/2026');
    expect(courseDeadline(30)).toBe('em até 30 dias');
  });
});

describe('visão do gestor', () => {
  test('vencido só para obrigatório, não enviado e com prazo passado', () => {
    expect(isOverdue(row({ prazo: '2026-11-29' }), '2026-11-30')).toBe(true);
    expect(isOverdue(row({ prazo: '2026-11-30' }), '2026-11-30')).toBe(false);
    expect(isOverdue(row({ prazo: '2026-11-29', status: 'pendente' }), '2026-11-30')).toBe(false);
    expect(isOverdue(row({ prazo: '2026-11-29', obrigatorio: false }), '2026-11-30')).toBe(false);
    expect(isOverdue(row({ prazo: null }), '2026-11-30')).toBe(false);
  });
  test('mostra só o time comercial e conta aprovados', () => {
    const team = commercialUserIds([{ user_id: 'u1', role: 'closer' }, { user_id: 'u2', role: 'admin', funcoes: ['sdr'] }, { user_id: 'u3', role: 'admin' }, { user_id: null, role: 'sdr' }]);
    expect([...team].sort()).toEqual(['u1', 'u2']);
    const [g] = teamCourseGroups([row({ user_id: 'u1', status: 'aprovado' }), row({ user_id: 'u2', nome: 'Bia', status: 'pendente' }), row({ user_id: 'u3', nome: 'Chefe', status: 'aprovado' })], team);
    expect(g.concluidos).toBe(1); expect(g.total).toBe(2);
    expect(g.rows.map(r => r.user_id)).toEqual(['u1', 'u2']);
  });
});
