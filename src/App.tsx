import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation, useNavigate } from "react-router-dom";
import { useEffect } from "react";
import { KinuAIProvider, useKinuAI } from "@/contexts/KinuAIContext";
import { KinuAIButton, KinuAIChat } from "@/components/ai";
import { TopNav } from "@/components/shared/TopNav";
import { VoltarAoAssistente } from "@/components/shared/VoltarAoAssistente";
import Assistente from "./pages/Assistente";
import { ROTA_ASSISTENTE } from "@/lib/modoApp";
import { FeedbackButton } from "@/components/shared/FeedbackButton";
import Login from "./pages/Login";
import Inicio, { RedirectInicio } from "./pages/Inicio";
import Cla from "./pages/Cla";
import Conta from "./pages/Conta";
import DestinationDetail from "./pages/DestinationDetail";
import NotFound from "./pages/NotFound";
import Privacidade from "./pages/Privacidade";
import RedefinirSenha from "./pages/RedefinirSenha";
import SmokeTest from "./pages/SmokeTest";
import Onda from "./pages/Onda";
import { TripAdoptionDialog } from "@/components/shared/TripAdoptionDialog";
import { migrateLegacyTripIds } from "@/lib/tripIdMigration";
import { startSession } from "@/lib/session";
import { startTripSync } from "@/lib/tripSync";
import { startTripAdoption } from "@/lib/tripAdoption";
import { startTripHydration } from "@/lib/tripHydration";
import { startTripCompletion } from "@/lib/tripEvents";
import { startAchievements } from "@/lib/achievementEngine";
import { ClaSuggestHost } from "@/components/cla/ClaSuggestHost";
import { AchievementCelebration } from "@/components/conquistas/AchievementCelebration";
import { isAuthScreen } from "@/lib/publicRoutes";

// Boot, no escopo do módulo: roda uma vez na avaliação de App.tsx, portanto ANTES do
// `createRoot(...).render()` do main.tsx — nenhum componente que lê trips chegou a montar.
// Idempotente: na segunda carga não existe id legado e ela não escreve nada.
migrateLegacyTripIds();

// DEPOIS da migração, de propósito: o espelho abaixo já encontra todo id em uuid.
// startSession() não bloqueia nem devolve promessa — só assina o GoTrue e dispara o
// getSession inicial. Idempotente.
startSession();

// DEPOIS do startSession(), de propósito: o espelho semeia o snapshot aqui e pergunta pela
// sessão via session.ts. Sem sessão resolvida com userId ele é no-op total — o /planejar
// anônimo não muda. Ainda não LÊ do banco (4f).
startTripSync();

// DEPOIS do espelho, de propósito: a adoção enfileira pela porta dele (`enqueueUpserts`) e
// conta com o snapshot já semeado. Nada é perguntado aqui — este start só assina a sessão. O
// diálogo aparece se, e só se, a sessão resolver com usuário, houver viagem local e ninguém
// tiver decidido ainda neste navegador. Idempotente.
startTripAdoption();

// POR ÚLTIMO, de propósito: a hidratação (4f) só age quando o marcador da adoção já diz de quem
// é este navegador, e absorve a própria escrita pelo `absorbLocalWrite` do espelho — que precisa
// estar ligado antes. Nenhuma leitura acontece aqui: o gate exige sessão resolvida com usuário.
startTripHydration();

// DEPOIS de tudo, de propósito: a varredura de viagem concluída lê a lista local e exige
// sessão com usuário, então só tem o que fazer quando a hidratação já pôde trazer o que
// falta. Ela também assina o sino do store — o que chegar depois deste boot é varrido na
// hora. Idempotente, síncrona, não emite nada para quem está anônimo.
startTripCompletion();

// DEPOIS da varredura, de propósito: o motor de conquistas assina o emissor, e a conclusão que a
// varredura acabar de emitir já o acorda. Ele não lê nada sem sessão resolvida com usuário e não
// grava nada sem antes ler da tabela o que já está destravado. Idempotente, síncrona.
startAchievements();

const queryClient = new QueryClient();

function KinuAIWrapper() {
  const location = useLocation();
  const navigate = useNavigate();
  const { pendingNavigation, clearPendingNavigation, wizardPrefill } = useKinuAI();

  useEffect(() => {
    if (!pendingNavigation) return;
    const { destino, tripId } = pendingNavigation;
    if (tripId) {
      navigate(`/inicio?trip=${tripId}`);
    } else {
      navigate('/inicio');
    }
    // A tela da viagem lê a aba do pendingNavigation antes de limpar.
    // Small delay so consumers on the destination route can read it.
    const t = setTimeout(() => clearPendingNavigation(), 300);
    return () => clearTimeout(t);
  }, [pendingNavigation, navigate, clearPendingNavigation]);

  useEffect(() => {
    if (wizardPrefill && location.pathname !== '/inicio') {
      navigate('/inicio');
    }
  }, [wizardPrefill, location.pathname, navigate]);

  if (isAuthScreen(location.pathname)) return null;
  // M36c: em /assistente a tela JÁ é o chat — nem botão, nem folha por baixo.
  if (location.pathname === ROTA_ASSISTENTE) return null;
  return (
    <>
      <KinuAIButton />
      <KinuAIChat />
    </>
  );
}

function BetaFeedbackWrapper() {
  const location = useLocation();
  if (isAuthScreen(location.pathname)) return null;
  return <FeedbackButton semAba={location.pathname === ROTA_ASSISTENTE} />;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <KinuAIProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          {/* TopNav some em /assistente (ver TopNav) */}
          <TopNav />
          <KinuAIWrapper />
          <BetaFeedbackWrapper />
          <VoltarAoAssistente />
          <TripAdoptionDialog />
          <AchievementCelebration />
          <ClaSuggestHost />
          <div className="min-h-screen bg-background">
            <div className="lg:max-w-5xl xl:max-w-6xl lg:mx-auto">
            <Routes>
              <Route path="/" element={<Login />} />
              <Route path="/privacidade" element={<Privacidade />} />
              <Route path="/redefinir-senha" element={<RedefinirSenha />} />
              <Route path="/inicio" element={<Inicio />} />
              <Route path="/assistente" element={<Assistente />} />
              <Route path="/dashboard" element={<RedirectInicio />} />
              <Route path="/viagens" element={<RedirectInicio />} />
              <Route path="/planejar" element={<RedirectInicio />} />
              <Route path="/cla" element={<Cla />} />
              <Route path="/conta" element={<Conta />} />
              <Route path="/destino/:id" element={<DestinationDetail />} />
              <Route path="/smoke" element={<SmokeTest />} />
              <Route path="/onda" element={<Onda />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
            </div>
          </div>
        </BrowserRouter>
      </KinuAIProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
