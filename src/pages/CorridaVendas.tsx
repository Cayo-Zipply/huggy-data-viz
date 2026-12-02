import { useEffect, useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import corridaHtml from "@/assets/corrida-vendas.html?raw";

const PARAMS_REPASSADOS = ["tv", "modo", "camera"];

function montarSrcdoc(qs: string) {
  const shim = `<script>(function(){
  window.__FAROL_QS = ${JSON.stringify(qs)};
  var of = window.fetch.bind(window);
  window.fetch = async function(input, init){
    var url = typeof input === "string" ? input : (input && input.url) || "";
    if (url.indexOf("/functions/v1/corrida-vendas") === -1) return of(input, init);
    var t = null;
    try { t = await window.parent.__farolGetToken(); } catch(e) {}
    if (t) {
      try {
        var u = new URL(url, location.href); u.searchParams.delete("k");
        var h = new Headers((init && init.headers) || {}); h.set("Authorization", "Bearer " + t);
        var r = await of(u.toString(), Object.assign({}, init, { headers: h }));
        if (r.ok) return r;
      } catch(e) {}
    }
    return of(input, init); // fallback: chave k (temporário)
  };
})();<\/script>`;
  // a página lê os parâmetros por location.search; aponta para a variável acima
  let html = corridaHtml.split("location.search").join("window.__FAROL_QS");
  html = html.replace(/<head[^>]*>/i, (m) => m + shim);
  return html;
}

export default function CorridaVendas() {
  const [sp] = useSearchParams();
  const tv = sp.get("tv") === "1";

  const qs = useMemo(() => {
    const p = new URLSearchParams();
    PARAMS_REPASSADOS.forEach((k) => { const v = sp.get(k); if (v) p.set(k, v); });
    const s = p.toString();
    return s ? "?" + s : "";
  }, [sp]);

  const srcdoc = useMemo(() => montarSrcdoc(qs), [qs]);

  useEffect(() => {
    // a página (mesma origem) pede o token aqui a cada busca; getSession já renova sozinho
    (window as any).__farolGetToken = async () =>
      (await supabase.auth.getSession()).data.session?.access_token ?? null;
    return () => { delete (window as any).__farolGetToken; };
  }, []);

  const iframe = (
    <iframe
      title="Corrida de Vendas"
      srcDoc={srcdoc}
      allow="fullscreen"
      allowFullScreen
      style={tv
        ? { position: "fixed", inset: 0, width: "100vw", height: "100vh", border: 0, display: "block" }
        : { width: "100%", height: "100%", border: 0, display: "block" }}
    />
  );

  if (tv) return iframe;

  return (
    <div className="h-screen w-full overflow-hidden flex flex-col" style={{ background: "#0e0c1a" }}>
      <div className="shrink-0 px-3 py-1">
        <Link to="/vendas" className="text-xs text-white/60 hover:text-white">← Capa</Link>
      </div>
      <div className="flex-1 min-h-0">{iframe}</div>
    </div>
  );
}
