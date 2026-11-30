// Regras da aba "Livros" do Treinamento: estante de livros recomendados e resolução da capa.
export const BOOK_BUCKET = 'treinamentos';
export const BOOK_COVER_MAX_BYTES = 5 * 1024 * 1024;
export const BOOK_CATEGORIES = ['Vendas', 'Negociação', 'Persuasão', 'Liderança'] as const;
export type BookCategory = (typeof BOOK_CATEGORIES)[number];

export interface Book {
  id: string; titulo: string; titulo_original: string | null; autor: string | null; categoria: string | null;
  resumo: string | null; por_que_ler: string | null; capa_url: string | null; busca_capa: string | null; ordem: number | null;
}

/** Caminho fixo da capa enviada pelo admin dentro do bucket público. */
export const bookCoverPath = (bookId: string) => `livros/${bookId}.jpg`;

export const googleBooksUrl = (search: string) =>
  `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(search.trim())}&maxResults=5&printType=books`;

/** Miniatura do primeiro resultado com imagem, dando preferência a edições em português. */
export function pickGoogleThumbnail(items: any[] | null | undefined): string | null {
  const withCover = (items ?? []).filter(i => typeof i?.volumeInfo?.imageLinks?.thumbnail === 'string' && i.volumeInfo.imageLinks.thumbnail);
  const best = withCover.find(i => i.volumeInfo.language === 'pt') ?? withCover[0];
  return best ? best.volumeInfo.imageLinks.thumbnail.replace(/^http:\/\//i, 'https://') : null;
}

/** Endereços a tentar, em ordem: a versão em maior resolução (zoom=0) e depois a original (zoom=1). */
export function coverCandidates(thumbnail: string | null | undefined): string[] {
  if (!thumbnail) return [];
  const safe = thumbnail.replace(/^http:\/\//i, 'https://');
  if (!/([?&])zoom=1(?=&|$)/.test(safe)) return [safe];
  return [safe.replace(/([?&])zoom=1(?=&|$)/, '$1zoom=0'), safe];
}

export const filterBooks = <T extends { categoria: string | null }>(books: T[], category: string | null) =>
  category ? books.filter(b => b.categoria === category) : books;

/** Devolve a mensagem de erro da imagem, ou null quando ela pode ser enviada. */
export function bookCoverFileError(file: { type?: string; size: number } | null | undefined): string | null {
  if (!file) return 'Escolha uma imagem.';
  if (!/^image\/(jpeg|png|webp)$/.test(file.type ?? '')) return 'A capa precisa ser uma imagem JPG, PNG ou WebP.';
  if (file.size > BOOK_COVER_MAX_BYTES) return 'A imagem precisa ter até 5 MB.';
  return null;
}

export function bookCoverUrlError(url: string): string | null {
  return /^https:\/\/\S+$/i.test(url.trim()) ? null : 'Cole um endereço de imagem começando com https://';
}
