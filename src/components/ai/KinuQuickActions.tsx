import { useKinuAI, tripChipLabel, NO_TRIP } from "@/contexts/KinuAIContext";
import { getTrip } from "@/lib/tripStore";
import { hojeCaiNaViagem } from "@/lib/visoes";
import { openClaSuggest } from "@/components/cla/ClaSuggestHost";

interface KinuQuickActionsProps {
  disabled?: boolean;
  /** C.9 (0b): com conversa, os chips moram logo acima do campo de digitar. */
  placement?: 'top' | 'bottom';
}

export function KinuQuickActions({ disabled, placement = 'top' }: KinuQuickActionsProps) {
  const { sendMessage, tripContext, accountTrips, chooseTrip, chosenTripId, publicarPainel } = useKinuAI();

  const actions: { id: string; icon: string; label: string; prompt: string; tripId?: string }[] = [];

  if (tripContext?.activeTab === 'roteiro') {
    actions.push({ id: 'tab-reorganize', icon: '🗓️', label: 'Reorganizar um dia', prompt: 'Analisa meu roteiro e me diz qual dia está mais pesado e como reorganizar.' });
  } else if (tripContext?.activeTab === 'financeiro') {
    actions.push({ id: 'tab-save', icon: '💰', label: 'Onde economizar?', prompt: 'Analisa meu orçamento atual e me diz onde estou gastando mais e onde dá pra economizar sem perder qualidade.' });
  } else if (tripContext?.activeTab === 'preparacao') {
    actions.push({ id: 'tab-ready', icon: '✅', label: 'O que falta?', prompt: 'O que ainda falta pra eu estar 100% pronto pra essa viagem?' });
  }

  const now = new Date();
  const tripStart = tripContext?.startDate ? new Date(tripContext.startDate) : null;
  const tripEnd = tripContext?.endDate ? new Date(tripContext.endDate) : null;
  const isDuringTrip = tripStart && tripEnd && now >= tripStart && now <= tripEnd;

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
  } else if (accountTrips.length > 0) {
    // C.6: com viagens na conta, um chip por viagem (seta a escolha da sessão) + "geral".
    // C.7 (0b): visíveis enquanto não há escolha, com ou sem mensagens na conversa.
    for (const t of accountTrips.slice(0, 3)) {
      actions.push({ id: `trip-${t.id}`, icon: t.status === 'draft' ? '📝' : '✈️', label: tripChipLabel(t), prompt: '', tripId: t.id });
    }
    actions.push({ id: 'geral', icon: '💬', label: 'Pergunta geral', prompt: '', tripId: NO_TRIP });
  } else {
    actions.push(
      { id: 'plan', icon: '🧭', label: 'Planejar viagem', prompt: 'Me ajude a escolher um destino!' },
      { id: 'cheap', icon: '💰', label: 'Destino barato', prompt: 'Destinos baratos saindo do Brasil?' },
      { id: 'tips', icon: '💡', label: 'Dicas gerais', prompt: 'Dicas para viajar mais barato?' },
    );
  }

  const visibleActions = actions.slice(0, isDuringTrip ? 6 : 4);

  // M36a: atalhos que abrem painel na conversa, sem modelo. Acrescentados depois do corte dos demais.
  const painelTripId = tripContext?.tripId ?? (chosenTripId && chosenTripId !== NO_TRIP ? chosenTripId : null);
  const painelTrip = painelTripId ? getTrip(painelTripId) : null;
  const painelChips: { id: string; icon: string; label: string; visao: 'hoje' | 'voo' }[] = [];
  if (painelTrip) {
    if (hojeCaiNaViagem(painelTrip, new Date())) painelChips.push({ id: 'painel-hoje', icon: '📍', label: 'Meu dia de hoje', visao: 'hoje' });
    painelChips.push({ id: 'painel-voo', icon: '✈️', label: 'Meu voo', visao: 'voo' });
  }
  if (visibleActions.length === 0 && painelChips.length === 0) return null;

  return (
    <div className={`flex flex-wrap gap-2 px-4 py-3 border-[#334155] ${placement === 'top' ? 'border-b' : 'border-t'}`}>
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
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#334155] hover:bg-[#475569] text-xs font-medium text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <span>{action.icon}</span>
          <span>{action.label}</span>
        </button>
      ))}
      {painelChips.map((c) => (
        <button
          key={c.id}
          onClick={() => publicarPainel(c.visao)}
          disabled={disabled}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#334155] hover:bg-[#475569] text-xs font-medium text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <span>{c.icon}</span>
          <span>{c.label}</span>
        </button>
      ))}
    </div>
  );
}

export default KinuQuickActions;
