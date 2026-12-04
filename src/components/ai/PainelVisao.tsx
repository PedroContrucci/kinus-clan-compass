// M36a — painéis das visões dentro da conversa. Releem a viagem do store (Feito grava e redesenha); sem conta própria.
import { useEffect, useState } from 'react';
import { getTrip, subscribeTrips } from '@/lib/tripStore';
import { HojeCard } from '@/components/hoje/HojeCard';
import { VISOES } from '@/lib/visoes';

function useViagem(tripId: string) {
  const [trip, setTrip] = useState(() => getTrip(tripId));
  useEffect(() => {
    setTrip(getTrip(tripId));
    return subscribeTrips(() => setTrip(getTrip(tripId)));
  }, [tripId]);
  return trip;
}

export const PainelHoje = ({ tripId, agora }: { tripId: string; agora?: Date }) => {
  const trip = useViagem(tripId);
  if (!trip) return null;
  return <HojeCard trip={trip} agora={agora} embutido onOpen={() => {}} />;
};

export const PainelVoo = ({ tripId, agora }: { tripId: string; agora?: Date }) => {
  const trip = useViagem(tripId);
  if (!trip) return null;
  const dados = VISOES.voo.ler(trip, {}, agora ?? new Date());
  return (
    <div data-testid="painel-voo" className="mt-2 rounded-xl border border-border px-3 py-2 space-y-1">
      {(dados?.linhas ?? []).map((l, i) => <p key={i} className="text-sm text-foreground">{l}</p>)}
    </div>
  );
};
