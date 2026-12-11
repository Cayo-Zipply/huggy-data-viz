import { Link, Navigate, useLocation } from "react-router-dom";
import capa from "@/assets/corrida-capa.jpg";
import { corridaAtalho } from "@/lib/loginReturn";

export default function CorridaCapa() {
  const location = useLocation();
  const atalho = corridaAtalho(location.search);
  if (atalho) return <Navigate to={atalho} replace />;

  return (
    <div className="relative h-screen w-full overflow-hidden" style={{ background: "#141028" }}>
      <img
        src={capa}
        alt="Luka e Fillipe na largada da Corrida PQA"
        width={1536}
        height={1024}
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          objectFit: "cover",
          objectPosition: "center top",
        }}
      />
      <div
        aria-hidden
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: "35%",
          background: "linear-gradient(to top, rgba(20,16,40,.85) 0%, rgba(20,16,40,0) 100%)",
        }}
      />
      <div
        className="absolute inset-x-0 flex flex-col items-center gap-4 px-4 text-center"
        style={{ bottom: "5vh" }}
      >
        <p
          className="font-bold"
          style={{
            color: "#F3E9D7",
            fontSize: "clamp(18px, 2vw, 30px)",
            textShadow: "0 2px 8px rgba(0,0,0,.85), 0 0 2px rgba(0,0,0,.9)",
          }}
        >
          01 A 31/12 · Quem chega primeiro a 100% da meta vence
        </p>
        <Link
          to="/vendas/corrida"
          className="inline-block font-bold uppercase transition-transform duration-200 hover:scale-[1.04] focus-visible:scale-[1.04]"
          style={{
            background: "#E9B23A",
            color: "#2A1E0A",
            fontSize: "clamp(16px, 1.6vw, 24px)",
            padding: "1.1em 2.4em",
            borderRadius: 16,
            outline: "2px dashed rgba(255,255,255,.55)",
            outlineOffset: -8,
            boxShadow: "0 10px 30px rgba(0,0,0,.45)",
            letterSpacing: ".04em",
          }}
        >
          Ir para a corrida
        </Link>
      </div>
    </div>
  );
}
