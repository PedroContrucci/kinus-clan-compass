// M36c — sugestões da conversa vazia no modo assistente. Painéis abrem sem modelo; roteiros só PREENCHEM o campo.
import { useKinuAI, accountTripsOf, tripChipLabel } from "@/contexts/KinuAIContext";
import { listTrips } from "@/lib/tripStore";
import { hojeCaiNaViagem, viagemDosAtalhos } from "@/lib/visoes";
import { ACTIVE } from "@/lib/inicioTrips";

export const FRASE_ROTEIRO = "Quero um roteiro para ";
export const FRASE_PRONTO = "Tenho um roteiro pronto. Segue: ";

const chip = "flex items-center gap-1.5 px-4 min-h-[44px] rounded-full bg-[#334155] hover:bg-[#475569] text-sm font-medium text-foreground transition-colors disabled:opacity-50";

export function SugestoesVazio({ disabled, onPreencher }: { disabled?: boolean; onPreencher: (texto: string) => void }) {
  const { tripContext, chosenTripId, publicarPainel, abrirViagem } = useKinuAI();
  const agora = new Date();
  const viagem = viagemDosAtalhos({ aberta: tripContext?.tripId, escolhida: chosenTripId }, listTrips(), agora);
  const emCurso = Boolean(viagem && ACTIVE.has(String(viagem.status)) && hojeCaiNaViagem(viagem, agora));
  // M43c: sem uma viagem definida e com viagens na conta, a pessoa escolhe com um toque (e não digitando).
  const aEscolher = viagem ? [] : accountTripsOf(listTrips()).slice(0, 4);

  return (
    <div data-testid="sugestoes-vazio" className="flex flex-wrap gap-2">
      {emCurso ? (
        <>
          <button type="button" disabled={disabled} className={chip} onClick={() => publicarPainel('hoje')}>📍 Meu dia de hoje</button>
          <button type="button" disabled={disabled} className={chip} onClick={() => publicarPainel('voo')}>✈️ Meu voo</button>
          <button type="button" disabled={disabled} className={chip} onClick={() => publicarPainel('orcamento')}>💰 Meu orçamento</button>
          <button type="button" disabled={disabled} className={chip} onClick={() => publicarPainel('preparacao')}>✅ Minha preparação</button>
        </>
      ) : (
        <>
          {viagem && <button type="button" disabled={disabled} className={chip} onClick={() => publicarPainel('orcamento')}>💰 Meu orçamento</button>}
          {viagem && <button type="button" disabled={disabled} className={chip} onClick={() => publicarPainel('preparacao')}>✅ Minha preparação</button>}
          {aEscolher.map((t) => (
            <button key={t.id} type="button" disabled={disabled} className={chip} onClick={() => abrirViagem(String(t.id))}>
              {t.status === 'draft' ? '📝' : '✈️'} {tripChipLabel(t)}
            </button>
          ))}
          <button type="button" disabled={disabled} className={chip} onClick={() => onPreencher(FRASE_ROTEIRO)}>🧭 Quero um roteiro</button>
          <button type="button" disabled={disabled} className={chip} onClick={() => onPreencher(FRASE_PRONTO)}>📋 Tenho um roteiro pronto</button>
        </>
      )}
    </div>
  );
}

export default SugestoesVazio;
