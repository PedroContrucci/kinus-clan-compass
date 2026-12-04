// M35 — cartão "Hoje" do Início. Próprio: não importa Viagens nem RoteiroDia.
import { useEffect, useState } from 'react';
import { destaqueDoDia, diaDeHoje, mapaUrl } from '@/lib/hoje';
import { setItemDone, type StoredTrip } from '@/lib/tripStore';

interface Props { trip: StoredTrip; onOpen: () => void; agora?: Date }

const touch = 'min-h-[44px] min-w-[44px] px-2 rounded-lg text-xs';

export const HojeCard = ({ trip, onOpen, agora }: Props) => {
  const [relogio, setRelogio] = useState(() => new Date());
  useEffect(() => {
    if (agora) return;
    const tick = () => setRelogio(new Date());
    const id = setInterval(tick, 60_000);
    const vis = () => { if (document.visibilityState === 'visible') tick(); };
    document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', vis); };
  }, [agora]);
  const now = agora ?? relogio;

  const hoje = diaDeHoje(trip, now);
  if (!hoje) return null;
  const { n, m, itens } = hoje;
  const destaque = destaqueDoDia(itens, now);
  const cidade = String(trip.destination ?? '');
  const titulo = n === 1 ? `Hoje: partida para ${cidade} · dia ${n} de ${m}` : `Hoje em ${cidade} · dia ${n} de ${m}`;

  return (
    <section data-testid="hoje-card" className="bg-card border border-primary/40 rounded-xl p-3">
      <h2 className="text-sm font-semibold text-foreground font-['Outfit']">{titulo}</h2>
      <ul className="mt-2">
        {itens.map((it) => {
          const feito = Boolean(it.doneAt);
          const url = mapaUrl(it.name, cidade);
          const emDestaque = destaque?.id === it.id;
          return (
            <li key={it.id} data-testid="hoje-item" className={`flex items-center gap-2 min-h-[44px] ${emDestaque ? 'bg-primary/10 rounded-lg px-1' : ''} ${feito ? 'opacity-50' : ''}`}>
              <span className={`flex-1 min-w-0 text-sm ${feito ? 'line-through' : ''}`}>
                <span className="text-muted-foreground tabular-nums">{it.time}</span>
                {' · '}<span className="text-foreground">{it.name}</span>
                {it.duration ? <span className="text-muted-foreground"> · {it.duration}</span> : null}
              </span>
              {emDestaque && destaque && (
                <span data-testid="hoje-destaque" className="text-[11px] font-semibold text-primary flex-shrink-0">{destaque.rotulo}</span>
              )}
              {url && (
                <a href={url} target="_blank" rel="noopener noreferrer" className={`${touch} inline-flex items-center justify-center border border-border text-foreground`}>Mapa</a>
              )}
              <button type="button" onClick={() => setItemDone(String(trip.id), it.id, !feito)}
                aria-label={feito ? `Desfazer ${it.name}` : `Marcar ${it.name} como feito`}
                className={`${touch} border border-border text-foreground`}>
                {feito ? 'Desfazer' : 'Feito'}
              </button>
            </li>
          );
        })}
      </ul>
      {!destaque && <p data-testid="hoje-concluido" className="text-sm text-muted-foreground mt-1">Dia concluído</p>}
      <button type="button" onClick={onOpen} className="mt-1 min-h-[44px] text-sm text-primary">Ver roteiro completo</button>
    </section>
  );
};

export default HojeCard;
