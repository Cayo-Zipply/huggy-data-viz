import { describe, expect, test } from 'bun:test';
import { bookCoverFileError, bookCoverPath, bookCoverUrlError, coverCandidates, filterBooks, googleBooksUrl, pickGoogleThumbnail } from '../src/lib/seBooks';

const item = (thumbnail: string | undefined, language = 'en') => ({ volumeInfo: { language, imageLinks: thumbnail ? { thumbnail } : undefined } });

describe('capa pelo Google Books', () => {
  test('codifica a busca na URL', () => {
    expect(googleBooksUrl('SPIN Selling Rackham')).toBe('https://www.googleapis.com/books/v1/volumes?q=SPIN%20Selling%20Rackham&maxResults=5&printType=books');
  });
  test('pega o primeiro resultado que tem miniatura', () => {
    expect(pickGoogleThumbnail([item(undefined), item('http://books.google.com/a?zoom=1'), item('http://books.google.com/b?zoom=1')])).toBe('https://books.google.com/a?zoom=1');
  });
  test('prioriza edição em português', () => {
    expect(pickGoogleThumbnail([item('http://g/en?zoom=1'), item('http://g/pt?zoom=1', 'pt')])).toBe('https://g/pt?zoom=1');
  });
  test('sem miniatura devolve null', () => {
    expect(pickGoogleThumbnail([item(undefined)])).toBeNull();
    expect(pickGoogleThumbnail(undefined)).toBeNull();
  });
  test('tenta zoom=0 e volta para zoom=1', () => {
    expect(coverCandidates('http://g/x?id=1&zoom=1&source=gbs_api')).toEqual(['https://g/x?id=1&zoom=0&source=gbs_api', 'https://g/x?id=1&zoom=1&source=gbs_api']);
    expect(coverCandidates('https://site.com/capa.jpg')).toEqual(['https://site.com/capa.jpg']);
    expect(coverCandidates(null)).toEqual([]);
  });
});

describe('estante', () => {
  const books = [{ categoria: 'Vendas' }, { categoria: 'Liderança' }, { categoria: 'Vendas' }];
  test('filtro por categoria e "Todos"', () => {
    expect(filterBooks(books, 'Vendas')).toHaveLength(2);
    expect(filterBooks(books, null)).toHaveLength(3);
    expect(filterBooks(books, 'Persuasão')).toHaveLength(0);
  });
  test('capa enviada vai para livros/{id}.jpg', () => {
    expect(bookCoverPath('abc')).toBe('livros/abc.jpg');
  });
  test('valida imagem e URL da capa', () => {
    expect(bookCoverFileError({ type: 'image/jpeg', size: 1000 })).toBeNull();
    expect(bookCoverFileError({ type: 'application/pdf', size: 1000 })).not.toBeNull();
    expect(bookCoverFileError({ type: 'image/png', size: 6 * 1024 * 1024 })).not.toBeNull();
    expect(bookCoverUrlError('https://site.com/capa.jpg')).toBeNull();
    expect(bookCoverUrlError('site.com/capa.jpg')).not.toBeNull();
  });
});
