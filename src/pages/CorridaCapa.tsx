import { Navigate, useLocation, useNavigate } from "react-router-dom";
import capa from "@/assets/corrida-capa.jpg";
import { corridaAtalho } from "@/lib/loginReturn";

export default function CorridaCapa() {
  const location = useLocation();
  const navigate = useNavigate();
  const atalho = corridaAtalho(location.search);
  if (atalho) return <Navigate to={atalho} replace />;

  return (
    <div
      className="h-screen w-full overflow-hidden flex items-center justify-center"
      style={{ background: "#2a2350" }}
    >
      <button
        type="button"
        onClick={() => navigate("/vendas/corrida")}
        style={{ maxWidth: "min(720px, 100%)" }}
        className="block cursor-pointer border-0 bg-transparent p-0 transition-transform duration-200 hover:scale-[1.02] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white rounded-lg"
      >
        <img
          src={capa}
          alt="Corrida PQA de 02/12 a 18/12 — ir para a corrida"
          width={1101}
          height={960}
          className="block mx-auto rounded-lg"
          style={{ maxWidth: "100%", maxHeight: "90vh", width: "auto", height: "auto", objectFit: "contain" }}
        />
      </button>
    </div>
  );
}
