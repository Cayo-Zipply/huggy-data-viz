import { useState, lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { get as idbGet, set as idbSet, del as idbDel } from "idb-keyval";
import { APP_CACHE_BUSTER, CACHE_MAX_AGE } from "@/lib/persistCache";
import { SCREEN_PERSISTED_KEYS, SE_VIEW_KEYS, SE_STALE_TIME } from "@/lib/screenCache";
import { BrowserRouter, Routes, Route, Navigate, useLocation, Outlet } from "react-router-dom";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import Login from "@/pages/Login";
import ResetPassword from "@/pages/ResetPassword";
import Index from "@/pages/Index";
import NotFound from "@/pages/NotFound";
const UserManagement = lazy(() => import("@/pages/UserManagement"));
const Settings = lazy(() => import("@/pages/Settings"));
const Contratos = lazy(() => import("@/pages/Contratos"));
const Feedbacks = lazy(() => import("@/pages/Feedbacks"));
const MaterialApoio = lazy(() => import("@/pages/MaterialApoio"));
const SalesEnablement = lazy(() => import("@/pages/SalesEnablement"));
const Treinamento = lazy(() => import("@/pages/Treinamento"));
const Copiloto = lazy(() => import("@/pages/Copiloto"));
const Pool = lazy(() => import("@/pages/Pool"));
const PendenciasPosVenda = lazy(() => import("@/pages/PendenciasPosVenda"));
const Esquadrao = lazy(() => import("@/pages/Esquadrao"));
const Criativos = lazy(() => import("@/pages/Criativos"));
const Performance = lazy(() => import("@/pages/Performance"));
const EquipeOnline = lazy(() => import("@/pages/EquipeOnline"));
const CampanhasDisparo = lazy(() => import("@/pages/CampanhasDisparo"));
const CampanhasMeta = lazy(() => import("@/pages/CampanhasMeta"));
const Perdas = lazy(() => import("@/pages/Perdas"));
const CorridaCapa = lazy(() => import("@/pages/CorridaCapa"));
const CorridaVendas = lazy(() => import("@/pages/CorridaVendas"));
const HorariosAtendimentoPage = lazy(() => import("@/pages/HorariosAtendimento"));
import { AgentesProvider } from "@/components/agentes/AgentesContext";
import { AgentFab } from "@/components/agentes/AgentFab";
import { AppSidebar } from "@/components/AppSidebar";
import { FeedbackWidget } from "@/components/FeedbackWidget";
import { NovidadesModal } from "@/components/NovidadesModal";
import { Users, UserCheck } from "lucide-react";
import { usePresenceHeartbeat } from "@/hooks/usePresenceHeartbeat";
import { useAppVersion } from "@/hooks/useAppVersion";
import { saveLoginReturn } from "@/lib/loginReturn";
import { ConfiraHorariosSemana } from "@/components/horarios/ConfiraHorariosSemana";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      refetchOnMount: false,
      refetchIntervalInBackground: false,
      staleTime: 60_000,
      gcTime: 30 * 60_000,
      retry: 1,
    },
  },
});

// Cache persistente (IndexedDB) só de dados de tela do Farol — nunca tokens.
const PERSISTED_KEYS = new Set(["farol_metricas_time", "farol_metricas_sdr", "user_profiles", ...SCREEN_PERSISTED_KEYS]);
// Views vw_se_* só mudam a cada 5 min no banco.
SE_VIEW_KEYS.forEach((k) => queryClient.setQueryDefaults([k], { staleTime: SE_STALE_TIME }));
const persister = createAsyncStoragePersister({
  storage: { getItem: (k) => idbGet(k), setItem: (k, v) => idbSet(k, v), removeItem: (k) => idbDel(k) },
  key: "rq-farol-cache",
  throttleTime: 2000,
});
const persistOptions = {
  persister,
  maxAge: CACHE_MAX_AGE,
  buster: APP_CACHE_BUSTER,
  dehydrateOptions: {
    shouldDehydrateQuery: (q: any) => q.state.status === "success" && PERSISTED_KEYS.has(String(q.queryKey[0])),
  },
};

const TAB_ROUTES = new Set(["pipeline", "marketing", "comercial", "comparativo", "rentabilidade", "consolidado", "ajuda", "farol"]);
const ADMIN_TABS = new Set(["marketing", "comercial", "comparativo", "rentabilidade", "consolidado"]);

function AuthLayout() {
  const { user, profile, loading, signOut, setRole } = useAuth();
  const [selecting, setSelecting] = useState(false);
  const location = useLocation();
  usePresenceHeartbeat(
    !loading && profile?.role ? user?.id : undefined,
  );
  useAppVersion(!loading && profile?.role ? user?.id : undefined);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!user) {
    saveLoginReturn(location.pathname, location.search);
    return <Navigate to="/login" replace />;
  }

  if (!profile || profile.role === null) {
    if (profile && profile.role === null) {
      const handleSelect = async (role: "sdr" | "closer") => {
        setSelecting(true);
        await setRole(role);
        setSelecting(false);
      };

      return (
        <div className="min-h-screen flex items-center justify-center bg-background">
          <div className="bg-card border border-border rounded-2xl p-8 max-w-md w-full mx-4 text-center space-y-6">
            <div className="w-16 h-16 bg-primary rounded-2xl flex items-center justify-center mx-auto text-primary-foreground text-2xl font-bold">
              PQ
            </div>
            <h1 className="text-xl font-bold text-foreground">Bem-vindo ao CRM!</h1>
            <p className="text-muted-foreground text-sm">
              Selecione seu papel para continuar:
            </p>
            <div className="grid grid-cols-2 gap-4">
              <button
                onClick={() => handleSelect("sdr")}
                disabled={selecting}
                className="flex flex-col items-center gap-3 p-6 rounded-xl border border-border hover:border-primary hover:bg-primary/5 transition-all disabled:opacity-50"
              >
                <Users className="h-8 w-8 text-blue-500" />
                <span className="text-sm font-semibold text-foreground">SDR</span>
                <span className="text-xs text-muted-foreground">Pré-vendas</span>
              </button>
              <button
                onClick={() => handleSelect("closer")}
                disabled={selecting}
                className="flex flex-col items-center gap-3 p-6 rounded-xl border border-border hover:border-primary hover:bg-primary/5 transition-all disabled:opacity-50"
              >
                <UserCheck className="h-8 w-8 text-green-500" />
                <span className="text-sm font-semibold text-foreground">Closer</span>
                <span className="text-xs text-muted-foreground">Fechamento</span>
              </button>
            </div>
            <button
              onClick={() => signOut()}
              className="text-xs text-muted-foreground hover:underline"
            >
              Sair
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="bg-card border border-border rounded-2xl p-8 max-w-md w-full mx-4 text-center space-y-4">
          <h1 className="text-xl font-bold text-foreground">Acesso Negado</h1>
          <p className="text-muted-foreground text-sm">
            Perfil não encontrado. Solicite acesso ao administrador.
          </p>
          <button
            onClick={() => signOut()}
            className="text-sm text-primary hover:underline"
          >
            Sair e tentar novamente
          </button>
        </div>
      </div>
    );
  }

  const currentTab = location.pathname.replace("/", "") || "pipeline";
  const isTabRoute = TAB_ROUTES.has(currentTab) || location.pathname.startsWith("/lead/");
  const isAdminTab = ADMIN_TABS.has(currentTab);

  if (isAdminTab && profile.role !== "admin") {
    return <Navigate to="/pipeline" replace />;
  }

  // Corrida de Vendas em modo TV: tela cheia, sem menu lateral nem widgets do Farol.
  if (location.pathname === "/vendas/corrida" && new URLSearchParams(location.search).get("tv") === "1") {
    return (
      <Suspense fallback={null}>
        <Outlet />
      </Suspense>
    );
  }

  return (
    <AgentesProvider>
    <div className="min-h-screen flex w-full">
      <AppSidebar />
      <main className="flex-1 min-w-0">
        {/* Index stays mounted — tabs switch via CSS visibility */}
        <div className={isTabRoute ? "" : "hidden"}>
          <Index />
        </div>
        {/* Non-tab pages render via Outlet */}
        {!isTabRoute && (
          <Suspense fallback={<div className="p-8 text-sm text-muted-foreground">Carregando…</div>}>
            <Outlet />
          </Suspense>
        )}
      </main>
      <FeedbackWidget />
      <ConfiraHorariosSemana />
      <NovidadesModal />
      <AgentFab />
    </div>
    </AgentesProvider>
  );
}

function RoleGuard({
  roles,
  children,
}: {
  roles: string[];
  children: React.ReactNode;
}) {
  const { profile } = useAuth();
  if (!profile || !roles.includes(profile.role)) {
    return <Navigate to="/pipeline" replace />;
  }
  return <>{children}</>;
}

const App = () => (
  <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/reset-password" element={<ResetPassword />} />

            <Route element={<AuthLayout />}>
              <Route path="/pipeline" element={null} />
              <Route path="/marketing" element={null} />
              <Route path="/comercial" element={<Navigate to="/marketing" replace />} />
              <Route path="/comparativo" element={null} />
              <Route path="/rentabilidade" element={null} />
              <Route path="/consolidado" element={null} />
              <Route path="/ajuda" element={null} />
              <Route path="/farol" element={null} />
              <Route path="/lead/:id" element={null} />

              <Route path="/usuarios" element={<RoleGuard roles={["admin"]}><UserManagement /></RoleGuard>} />
              <Route path="/equipe-online" element={<RoleGuard roles={["admin"]}><EquipeOnline /></RoleGuard>} />
              <Route path="/campanhas-disparo" element={<RoleGuard roles={["admin"]}><CampanhasDisparo /></RoleGuard>} />
              <Route path="/contratos" element={<Contratos />} />
              <Route path="/configuracoes" element={<RoleGuard roles={["admin"]}><Settings /></RoleGuard>} />
              <Route path="/feedbacks" element={<RoleGuard roles={["admin"]}><Feedbacks /></RoleGuard>} />
              <Route path="/material-apoio" element={<MaterialApoio />} />
              <Route path="/sales-enablement" element={<SalesEnablement />} />
              <Route path="/treinamento" element={<Treinamento />} />
              <Route path="/copiloto" element={<Copiloto />} />
              <Route path="/campanhas" element={<RoleGuard roles={["admin"]}><CampanhasMeta /></RoleGuard>} />
              <Route path="/criativos" element={<RoleGuard roles={["admin"]}><Criativos /></RoleGuard>} />
              <Route path="/performance" element={<RoleGuard roles={["admin"]}><Performance /></RoleGuard>} />
              <Route path="/esquadrao" element={<Esquadrao />} />
              <Route path="/perdas" element={<Perdas />} />
              <Route path="/pool" element={<Pool />} />
              <Route path="/horarios-atendimento" element={<HorariosAtendimentoPage />} />
              <Route path="/vendas" element={<CorridaCapa />} />
              <Route path="/vendas/corrida" element={<CorridaVendas />} />
              <Route path="/pendencias-pos-venda" element={<PendenciasPosVenda />} />
            </Route>

            <Route path="/" element={<Navigate to="/pipeline" replace />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </PersistQueryClientProvider>
);

export default App;
