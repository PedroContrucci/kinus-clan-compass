// M36c — o chat em TELA INTEIRA (modo assistente). Mesmos Message/QuickActions/provider do painel clássico; sem foco automático.
import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Send, Trash2 } from "lucide-react";
import { useKinuAI } from "@/contexts/KinuAIContext";
import { KinuAIMessage } from "./KinuAIMessage";
import { KinuQuickActions } from "./KinuQuickActions";
import { KinuEmergencyActions } from "./KinuEmergencyActions";
import { KinuTypingIndicator } from "./KinuTypingIndicator";
import { SugestoesVazio } from "./SugestoesVazio";
import { listTrips } from "@/lib/tripStore";
import { saudacaoEmViagem, viagemDosAtalhos } from "@/lib/visoes";
import { abrirFeedback, gravarModo } from "@/lib/modoApp";

export function KinuAIChatTela() {
  const { messages, isLoading, sendMessage, clearMessages, isEmergencyMode, tripContext, setIsOpen, chosenTripId, abrirViagem } = useKinuAI();
  const navigate = useNavigate();
  const [input, setInput] = useState("");
  const fim = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { fim.current?.scrollIntoView?.({ behavior: "smooth" }); }, [messages, isLoading]);

  // M43c: conversa vazia e uma viagem só (a aberta, a escolhida ou a única da conta) → o assistente já abre nela.
  // Com duas ou mais ele não assume: a tela oferece a escolha (SugestoesVazio).
  const vazia = messages.length === 0;
  useEffect(() => {
    if (!vazia || isEmergencyMode) return;
    const alvo = viagemDosAtalhos({ aberta: tripContext?.tripId, escolhida: chosenTripId }, listTrips(), new Date());
    if (alvo?.id) abrirViagem(String(alvo.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dispara ao esvaziar a conversa, não a cada mudança de viagem
  }, [vazia, isEmergencyMode]);

  const ajustar = (el: HTMLTextAreaElement) => { el.style.height = "auto"; el.style.height = `${Math.min(el.scrollHeight, 120)}px`; };
  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;
    const m = input.trim();
    setInput("");
    await sendMessage(m);
  };
  // Preenche e leva o cursor ao fim; não envia.
  const preencher = (texto: string) => {
    setInput(texto);
    requestAnimationFrame(() => {
      const el = campo.current;
      if (!el) return;
      el.focus(); el.setSelectionRange(texto.length, texto.length); ajustar(el);
    });
  };
  const paraClassico = () => { gravarModo("classico"); setIsOpen(false); navigate("/inicio"); };

  const boasVindas = saudacaoEmViagem(listTrips(), new Date()) ?? (tripContext?.destination
    ? `E aí! 👋 Vi que você tá planejando ir pra ${tripContext.destination}. Posso te ajudar com dicas, economizar grana, ou qualquer dúvida sobre a viagem!`
    : "E aí! 👋 Sou o KINU, seu irmão de viagem. Me conta: pra onde você tá indo? Posso te ajudar com dicas, emergências, ou qualquer coisa que precisar!");

  return (
    <div data-testid="assistente-tela" className="fixed inset-x-0 top-0 h-[100dvh] z-40 flex flex-col bg-[#1E293B]">
      <div className={`flex items-center justify-between gap-2 px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-3 border-b ${isEmergencyMode ? "border-red-500/30" : "border-[#334155]"}`}>
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xl">🌿</span>
          <h1 className="font-semibold text-foreground font-['Outfit'] text-sm">KINU AI</h1>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" onClick={abrirFeedback} className="px-3 min-h-[44px] rounded-lg text-xs text-muted-foreground hover:bg-[#334155]">Feedback</button>
          <button type="button" onClick={paraClassico} className="px-3 min-h-[44px] rounded-lg text-xs text-muted-foreground hover:bg-[#334155]">Modo clássico</button>
          {messages.length > 0 && (
            <button type="button" onClick={clearMessages} title="Limpar conversa" aria-label="Limpar conversa" className="p-3 hover:bg-[#334155] rounded-lg">
              <Trash2 size={16} className="text-muted-foreground" />
            </button>
          )}
        </div>
      </div>

      {isEmergencyMode && <KinuEmergencyActions disabled={isLoading} />}

      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
        {messages.length === 0 ? (
          <>
            <div className="bg-[#0f172a] border-l-4 border-emerald-500 rounded-2xl rounded-bl-sm px-4 py-3">
              <div className="flex items-center gap-2 mb-1"><span className="text-sm">🌿</span><span className="text-xs font-medium text-emerald-400">KINU</span></div>
              <p className="text-sm text-foreground leading-relaxed">{boasVindas}</p>
            </div>
            {!isEmergencyMode && <SugestoesVazio disabled={isLoading} onPreencher={preencher} />}
          </>
        ) : (
          messages.map((m) => <KinuAIMessage key={m.id} message={m} larga />)
        )}
        {isLoading && <KinuTypingIndicator />}
        <div ref={fim} />
      </div>

      {!isEmergencyMode && messages.length > 0 && <KinuQuickActions disabled={isLoading} placement="bottom" />}

      <form onSubmit={enviar} className="px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] border-t border-[#334155] bg-[#1E293B]">
        <div className="flex gap-2">
          <textarea
            ref={campo}
            rows={1}
            value={input}
            onChange={(e) => { setInput(e.target.value); ajustar(e.target); }}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviar(e as unknown as React.FormEvent); } }}
            placeholder={isEmergencyMode ? "Descreva o que aconteceu..." : "Pergunte qualquer coisa..."}
            disabled={isLoading}
            style={{ maxHeight: "120px", overflowY: "auto" }}
            className="flex-1 bg-[#0f172a] border border-[#334155] rounded-xl px-4 py-3 text-base text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500/50 disabled:opacity-50 resize-none"
          />
          <button type="submit" aria-label="Enviar" disabled={!input.trim() || isLoading} className="p-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white disabled:opacity-50 disabled:cursor-not-allowed">
            <Send size={18} />
          </button>
        </div>
      </form>
    </div>
  );
}

export default KinuAIChatTela;
