// M36c — nas telas clássicas, enquanto o modo escolhido for assistente. Canto inferior ESQUERDO, acima da barra de abas:
// não cobre a BottomNav, nem o Feedback e o botão do chat (à direita).
import { useLocation, useNavigate } from "react-router-dom";
import { isAuthScreen } from "@/lib/publicRoutes";
import { ROTA_ASSISTENTE, useModoApp } from "@/lib/modoApp";

export const VoltarAoAssistente = () => {
  const modo = useModoApp();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  if (modo !== "assistente" || isAuthScreen(pathname) || pathname === ROTA_ASSISTENTE) return null;
  return (
    <button
      type="button"
      onClick={() => navigate(ROTA_ASSISTENTE)}
      className="fixed left-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] lg:bottom-6 z-40 px-4 min-h-[44px] rounded-full bg-emerald-500 text-white text-sm font-semibold shadow-lg shadow-emerald-500/30 hover:bg-emerald-600"
    >
      Voltar ao assistente
    </button>
  );
};

export default VoltarAoAssistente;
