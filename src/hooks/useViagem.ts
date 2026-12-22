// A viagem gravada, relida a cada mudança do store. Com `tripId` vazio não acompanha nada.
import { useEffect, useState } from 'react';
import { getTrip, subscribeTrips } from '@/lib/tripStore';

export function useViagem(tripId: string) {
  const [trip, setTrip] = useState(() => getTrip(tripId));
  useEffect(() => {
    setTrip(getTrip(tripId));
    if (!tripId) return; // mensagem sem painel: nada a acompanhar
    return subscribeTrips(() => setTrip(getTrip(tripId)));
  }, [tripId]);
  return trip;
}
