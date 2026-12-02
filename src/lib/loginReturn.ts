// Caminho para voltar depois do login. Só rotas da Corrida de Vendas são aceitas,
// para nunca redirecionar para um destino arbitrário.
const KEY = "farol_login_return";

export function isReturnablePath(path: string | null | undefined): boolean {
  if (!path) return false;
  return /^\/vendas(\/corrida)?(\?[^#]*)?$/.test(path);
}

export function saveLoginReturn(pathname: string, search: string) {
  const full = pathname + (search || "");
  if (!isReturnablePath(full)) return;
  try { sessionStorage.setItem(KEY, full); } catch { /* sem storage */ }
}

/** Lê e apaga o destino salvo; devolve null se não houver um destino válido. */
export function takeLoginReturn(): string | null {
  try {
    const v = sessionStorage.getItem(KEY);
    if (v) sessionStorage.removeItem(KEY);
    return isReturnablePath(v) ? v : null;
  } catch {
    return null;
  }
}

const PARAMS_TV = ["tv", "modo", "camera"];

/** /vendas com tv, modo ou camera pula a capa e vai direto para a corrida. */
export function corridaAtalho(search: string): string | null {
  const sp = new URLSearchParams(search);
  if (!PARAMS_TV.some((k) => sp.get(k))) return null;
  const s = sp.toString();
  return "/vendas/corrida" + (s ? "?" + s : "");
}
