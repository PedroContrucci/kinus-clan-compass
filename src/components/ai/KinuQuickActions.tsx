import { useKinuAI, tripChipLabel, NO_TRIP, accountTripsOf, buildDuranteContext } from "@/contexts/KinuAIContext";
import { tripContextFromTrip } from "@/lib/tripContext";
import { listTrips } from "@/lib/tripStore";
import { hojeCaiNaViagem, viagemDosAtalhos, type VisaoId } from "@/lib/visoes";
import { openClaSuggest } from "@/components/cla/ClaSuggestHost";
import { ACTIVE } from "@/lib/inicioTrips";

interface KinuQuickActionsProps {
  disabled?: boolean;
  /** C.9 (0b): com conversa, os chips moram logo acima do campo de digitar. */
  placement?: 'top' | 'bottom';
}

export function KinuQuickActions({ disabled, placement = 'top' }: KinuQuickActionsProps) {
  const { sendMessage, tripContext: tripContextTela, accountTrips: contaDoChat, chooseTrip, chosenTripId, publicarPainel } = useKinuAI();
  // M36e: a viagem dos atalhos (aberta, escolhida no chip ou a única em curso) decide a fila — como decide os painéis.
  const now = new Date();
  const painelTrip = viagemDosAtalhos({ aberta: tripContextTela?.tripId, escolhida: chosenTripId }, listTrips(), now);
  const tripContext = tripContextTela ?? (painelTrip ? tripContextFromTrip(painelTrip, undefined, now) : null);
  // Fase pela mesma função do resto do app (computeTripPhase, via buildDuranteContext): primeiro e último dia contam como "durante".
  const isDuringTrip = buildDuranteContext(tripContext, undefined, now)?.tripPhase === 'durante';
  // No /assistente (tela cheia) o chat nunca "abre": a lista do provider fica vazia até o 1º envio — cai na lista fresca do storage.
  const accountTrips = contaDoChat.length > 0 ? contaDoChat : accountTripsOf(listTrips());

  const actions: { id: string; icon: string; label: string; prompt: string; tripId?: string }[] = [];

  if (tripContext?.activeTab === 'roteiro') {
    actions.push({ id: 'tab-reorganize', icon: '🗓️', label: 'Reorganizar um dia', prompt: 'Analisa meu roteiro e me diz qual dia está mais pesado e como reorganizar.' });
  } else if (tripContext?.activeTab === 'financeiro') {
    actions.push({ id: 'tab-save', icon: '💰', label: 'Onde economizar?', prompt: 'Analisa meu orçamento atual e me diz onde estou gastando mais e onde dá pra economizar sem perder qualidade.' });
  } else if (tripContext?.activeTab === 'preparacao') {
    actions.push({ id: 'tab-ready', icon: '✅', label: 'O que falta?', prompt: 'O que ainda falta pra eu estar 100% pronto pra essa viagem?' });
  }

  if (tripContext?.destination) {
    if (isDuringTrip) {
      // DURANTE — o agente é companhia de rua: as perguntas são sobre HOJE.
      actions.push(
        { id: 'agora', icon: '🧭', label: 'O que fazer agora?', prompt: 'O que vem agora no meu dia de hoje?' },
        { id: 'chuva', icon: '🌧️', label: 'Choveu — e agora?', prompt: 'Começou a chover aqui. O que dá pra trocar no resto do dia de hoje?' },
        { id: 'perto', icon: '📍', label: 'Perto de mim', prompt: 'O que tem de bom perto de onde eu estou agora?' },
        { id: 'indicar', icon: '🌿', label: 'Indicar este lugar', prompt: '' },
        { id: 'ajusta', icon: '🔀', label: 'Ajusta o resto do dia', prompt: 'Ajusta o resto do dia de hoje pra mim.' },
        { id: 'emergency', icon: '🆘', label: 'Emergência', prompt: `Preciso de ajuda em ${tripContext.destination}. Números de emergência e onde ir?` },
        { id: 'pharmacy', icon: '💊', label: 'Farmácia', prompt: `Farmácia aberta agora perto de mim em ${tripContext.destination}?` },
        { id: 'hospital', icon: '🏥', label: 'Hospital', prompt: `Hospital para turistas em ${tripContext.destination}?` },
        { id: 'translate', icon: '🗣️', label: 'Traduzir', prompt: `Frases essenciais no idioma local de ${tripContext.destination} para emergência, restaurante e transporte?` },
        { id: 'taxi', icon: '🚕', label: 'Transporte', prompt: `Melhor app de transporte em ${tripContext.destination}? Como pedir táxi seguro?` },
      );
    } else {
      // BEFORE TRIP — planning actions
      actions.push({ id: 'tips', icon: '💡', label: 'Dicas locais', prompt: `Dicas que só locais sabem sobre ${tripContext.destination}?` });

      if (!tripContext.flightConfirmed) {
        actions.push({ id: 'flight', icon: '✈️', label: 'Comprar voo agora?', prompt: `Devo comprar o voo para ${tripContext.destination} agora ou esperar?` });
      }
      if (!tripContext.hotelConfirmed) {
        actions.push({ id: 'hotel', icon: '🏨', label: 'Melhor região?', prompt: `Qual a melhor região para ficar em ${tripContext.destination}?` });
      }
      if (tripContext.jetLagSeverity === 'ALTO' || tripContext.jetLagSeverity === 'SEVERO') {
        actions.push({ id: 'jetlag', icon: '🧠', label: 'Dicas jet lag', prompt: `Como lidar com o fuso horário severo de ${tripContext.destination}?` });
      }
      if ((tripContext.checklistProgress || 0) < 50) {
        actions.push({ id: 'prep', icon: '📋', label: 'O que preparar?', prompt: `O que não posso esquecer de preparar para ${tripContext.destination}?` });
      }
      if (tripContext.interests?.includes('gastronomy')) {
        actions.push({ id: 'food', icon: '🍽️', label: 'Onde comer?', prompt: `Melhores restaurantes em ${tripContext.destination}, incluindo Michelin?` });
      }
      if (actions.length < 2) {
        actions.push({ id: 'save', icon: '💰', label: 'Economizar', prompt: `Como economizar em ${tripContext.destination}?` });
      }
    }
  } else if (chosenTripId) {
    // C.7 (0b): escolhida a viagem (ou "geral") nesta sessão, os chips de escolha somem.
    // Trocar de viagem = 🗑 do chat, que zera a escolha.
  } else if (accountTrips.length === 0) {
    actions.push(
      { id: 'plan', icon: '🧭', label: 'Planejar viagem', prompt: 'Me ajude a escolher um destino!' },
      { id: 'cheap', icon: '💰', label: 'Destino barato', prompt: 'Destinos baratos saindo do Brasil?' },
      { id: 'tips', icon: '💡', label: 'Dicas gerais', prompt: 'Dicas para viajar mais barato?' },
    );
  }

  const visibleActions = actions.slice(0, isDuringTrip ? 6 : 4);
  // C.6/C.7: sem tela aberta e sem escolha, um chip por viagem (seta a escolha da sessão) + "geral" — depois dos atalhos da fase,
  // também com a viagem em curso (a pessoa pode querer perguntar de outra).
  if (!tripContextTela && !chosenTripId && accountTrips.length > 0) {
    for (const t of accountTrips.slice(0, 3)) {
      visibleActions.push({ id: `trip-${t.id}`, icon: t.status === 'draft' ? '📝' : '✈️', label: tripChipLabel(t), prompt: '', tripId: t.id });
    }
    visibleActions.push({ id: 'geral', icon: '💬', label: 'Pergunta geral', prompt: '', tripId: NO_TRIP });
  }

  // M36a: atalhos que abrem painel na conversa, sem modelo. Acrescentados depois do corte dos demais.
  const agoraChip = now;
  const painelChips: { id: string; icon: string; label: string; visao: VisaoId }[] = [];
  if (painelTrip) {
    // M43c: a viagem dos atalhos agora pode ser um rascunho (a única da conta); "hoje" só existe em viagem ativa.
    if (ACTIVE.has(String(painelTrip.status)) && hojeCaiNaViagem(painelTrip, agoraChip)) painelChips.push({ id: 'painel-hoje', icon: '📍', label: 'Meu dia de hoje', visao: 'hoje' });
    painelChips.push({ id: 'painel-voo', icon: '✈️', label: 'Meu voo', visao: 'voo' });
    painelChips.push({ id: 'painel-orcamento', icon: '💰', label: 'Meu orçamento', visao: 'orcamento' });
    painelChips.push({ id: 'painel-preparacao', icon: '✅', label: 'Minha preparação', visao: 'preparacao' });
  }
  if (visibleActions.length === 0 && painelChips.length === 0) return null;

  return (
    <div data-testid="atalhos" className={`flex flex-nowrap items-center gap-2 overflow-x-auto px-4 py-3 border-[#334155] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${placement === 'top' ? 'border-b' : 'border-t'}`}>
      {painelChips.map((c) => (
        <button
          key={c.id}
          onClick={() => publicarPainel(c.visao)}
          disabled={disabled}
          className="flex shrink-0 whitespace-nowrap items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#334155] hover:bg-[#475569] text-xs font-medium text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <span>{c.icon}</span>
          <span>{c.label}</span>
        </button>
      ))}
      {/* M43c: à esquerda, o que abre painel na hora; depois do traço, o que vira pergunta ao agente. */}
      {painelChips.length > 0 && visibleActions.length > 0 && <span aria-hidden className="shrink-0 h-5 w-px bg-[#475569]" />}
      {visibleActions.map((action) => (
        <button
          key={action.id}
          onClick={() =>
            action.tripId
              ? chooseTrip(action.tripId)
              : action.id === 'indicar'
                ? openClaSuggest({ city: tripContext?.destination, preferGps: true })
                : sendMessage(action.prompt)
          }
          disabled={disabled}
          className="flex shrink-0 whitespace-nowrap items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#334155] hover:bg-[#475569] text-xs font-medium text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <span>{action.icon}</span>
          <span>{action.label}</span>
        </button>
      ))}
    </div>
  );
}

export default KinuQuickActions;
