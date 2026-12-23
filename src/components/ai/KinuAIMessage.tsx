import { motion } from "framer-motion";
import { KinuMessage, ProposedAction, linhaNaoVerificado } from "@/types/kinuAI";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useKinuAI } from "@/contexts/KinuAIContext";
import { describeTravelers } from "@/lib/destinationPicker";
import { VISOES, painelVivo } from "@/lib/visoes";
import { BLOCOS, composicaoDeAbertura } from "@/lib/blocos";
import { PainelBlocos } from "@/components/ai/PainelVisao";
import { getTrip } from "@/lib/tripStore";
import { useViagem } from "@/hooks/useViagem";
import { renderInlineMd } from "@/lib/inlineMd";
import { importCardLines, type ImportAgentParams } from "@/lib/importAgent";

/* larga: modo assistente — a bolha com painel usa a largura toda. */
interface KinuAIMessageProps {
  message: KinuMessage;
  /** M36c: modo assistente — a bolha do KINU com painel usa a largura toda. */
  larga?: boolean;
}

function describeAction(action: ProposedAction): string {
  const p = action.params || {};
  switch (action.type) {
    case 'trocar_atividade':
      return `Trocar ${p.atividade_atual ?? 'atividade'} por ${p.nova_atividade ?? '—'} no dia ${p.dia ?? '?'}`;
    case 'ajustar_horario':
      return `Ajustar ${p.atividade ?? 'atividade'} para às ${p.novo_horario ?? '--:--'} no dia ${p.dia ?? '?'}`;
    case 'remover_atividade':
      return `Remover ${p.atividade ?? 'atividade'} do dia ${p.dia ?? '?'}`;
    case 'confirmar_item':
      return `Confirmar ${p.tipo === 'hotel' ? 'o hotel' : 'o voo'} da viagem`;
    case 'adicionar_atividade':
      return `Adicionar ${p.atividade ?? '—'} às ${p.horario ?? '--:--'} no dia ${p.dia ?? '?'}`;
    case 'sugerir_destinos':
      return `🗺️ Acender ${(p.cidades ?? []).join(', ')} no mapa`;
    case 'navegar_para': {
      const labels: Record<string, string> = { painel: 'Painel', roteiro: 'Roteiro', financeiro: 'Financeiro', preparacao: 'Preparação', planejar: 'Planejar' };
      return `Abrir ${labels[p.destino] ?? p.destino ?? '—'}`;
    }
    case 'criar_viagem':
      return `✈️ Planejar ${p.destino ?? '—'} · ${p.data_ida ?? '—'} → ${p.data_volta ?? '—'} · ${describeTravelers(p)}${typeof p.origem === 'string' && p.origem.trim() ? ` · saindo de ${p.origem.trim()}` : ''}`;
    case 'importar_roteiro':
      return importCardLines(p as ImportAgentParams).lines.join('\n');
    case 'verificar_ofertas':
      return '🔍 Verificar ofertas de voo agora';
    default:
      return 'Ação proposta';
  }
}

export function KinuAIMessage({ message, larga = false }: KinuAIMessageProps) {
  const isUser = message.role === "user";
  const { applyProposedAction, dismissProposedAction, abrirAba } = useKinuAI();
  // M43a — texto vivo: a mensagem de painel relê a viagem a cada mudança, e o texto anda junto com o painel.
  useViagem(!isUser && message.painel?.params?.tripId ? message.painel.params.tripId : "");
  const vivo = !isUser ? painelVivo(message.painel) : null;
  const texto = vivo ? vivo.texto : message.content;
  const semCaixa = vivo ? !vivo.temCaixa : message.painel?.semCaixa;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className={`flex ${isUser ? "justify-end" : "justify-start"}`}
    >
      <div
        className={`${larga && !isUser && message.painel ? "w-full max-w-full" : "max-w-[85%]"} rounded-2xl px-4 py-3 ${
          isUser
            ? "bg-[#334155] text-foreground rounded-br-sm"
            : message.isEmergency
            ? "bg-red-500/10 border-l-4 border-red-500 text-foreground rounded-bl-sm"
            : "bg-[#0f172a] border-l-4 border-emerald-500 text-foreground rounded-bl-sm"
        }`}
      >
        {!isUser && (
          <div className="flex items-center gap-2 mb-1">
            <span className="text-sm">🌿</span>
            <span className="text-xs font-medium text-emerald-400">KINU</span>
          </div>
        )}

        <p className="text-sm whitespace-pre-wrap leading-relaxed">
          {isUser ? message.content : renderInlineMd(texto)}
        </p>

        {!isUser && message.painel?.params?.tripId && message.painel.visao === 'abertura' && (() => {
          // M43c — abertura: a composição é a de AGORA (a fase da viagem muda), e "consultei:" lista os blocos à vista.
          const tripId = message.painel.params.tripId;
          const viagem = getTrip(tripId);
          const vivos = viagem ? composicaoDeAbertura(viagem, new Date()) : [];
          if (vivos.length === 0) return null;
          return (
            <>
              <p className="mt-2 text-[11px] text-muted-foreground">consultei: {vivos.map((b) => BLOCOS[b.tipo].titulo.toLowerCase()).join(' · ')}</p>
              <PainelBlocos tripId={tripId} abertura onAbrirAba={abrirAba ? (aba) => abrirAba(aba, tripId) : undefined} />
            </>
          );
        })()}
        {!isUser && message.painel?.params?.tripId && message.painel.visao !== 'abertura' && (() => {
          const v = VISOES[message.painel.visao];
          return (
            <>
              <p className="mt-2 text-[11px] text-muted-foreground">consultei: {v.rotulo}</p>
              {!semCaixa && <v.Painel tripId={message.painel.params.tripId} dia={message.painel.params.dia} onAbrirAba={abrirAba ? (aba) => abrirAba(aba, message.painel!.params!.tripId!) : undefined} />}
            </>
          );
        })()}

        {!isUser && linhaNaoVerificado(message.naoVerificados, message.naoVerificadosMais) && (
          <p className="mt-2 text-[11px] text-muted-foreground">{linhaNaoVerificado(message.naoVerificados, message.naoVerificadosMais)}</p>
        )}

        {!isUser && message.proposedActions && message.proposedActions.length > 0 && (
          <div className="mt-3 space-y-2">
            {message.proposedActions.map((action, idx) => {
              const status = action.status ?? 'pending';
              return (
                <div
                  key={`${message.id}-act-${idx}`}
                  className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-3 py-2"
                >
                  <p className="text-xs text-foreground leading-snug whitespace-pre-line">
                    <span className="mr-1">🤖</span>
                    {describeAction(action)}
                  </p>
                  {status === 'pending' && (
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        onClick={() => applyProposedAction(message.id, idx)}
                        className="px-3 py-3 text-[13px] font-semibold rounded-lg bg-emerald-500 text-white hover:bg-emerald-600 transition-colors"
                      >
                        {action.type === 'sugerir_destinos' ? '✓ Ver no mapa' : action.type === 'navegar_para' ? 'Abrir' : action.type === 'criar_viagem' ? 'Começar planejamento' : action.type === 'importar_roteiro' ? 'Importar roteiro' : action.type === 'verificar_ofertas' ? 'Verificar' : '✓ Aplicar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => dismissProposedAction(message.id, idx)}
                        className="px-3 py-3 text-[13px] font-semibold rounded-lg bg-[#334155] text-muted-foreground hover:text-foreground hover:bg-[#3f4c62] transition-colors"
                      >
                        ✗ Recusar
                      </button>
                    </div>
                  )}
                  {status === 'working' && (
                    <p className="mt-2 text-[10px] text-emerald-400 flex items-center gap-1.5">
                      <span className="inline-block w-3 h-3 rounded-full border-2 border-emerald-400 border-t-transparent animate-spin" />
                      Consultando…
                    </p>
                  )}
                  {status === 'applied' && (
                    <p className="mt-2 text-[10px] text-emerald-400">Aplicada ✓</p>
                  )}
                  {status === 'dismissed' && (
                    <p className="mt-2 text-[10px] text-muted-foreground">Recusada</p>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <p className="text-[10px] text-muted-foreground mt-1 text-right">
          {format(message.timestamp, "HH:mm", { locale: ptBR })}
        </p>
      </div>
    </motion.div>
  );
}

export default KinuAIMessage;
