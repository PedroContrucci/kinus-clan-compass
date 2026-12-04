// M35/M35b — linha "Hoje" do Início (recolhida por padrão), dentro do cartão da viagem. Próprio: não importa Viagens nem RoteiroDia.
import { useEffect, useState } from 'react';
import { destaqueDoDia, diaDeHoje, mapaUrl } from '@/lib/hoje';
import { setItemDone, type StoredTrip } from '@/lib/tripStore';

interface Props { trip: StoredTrip; onOpen: () => void; agora?: Date }

const lerAberto = (k: string) => { try { return localStorage.getItem(k) === '1'; } catch { return false; } };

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

  const dia = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const chave = `kinu:hoje-aberto:${trip.id}:${dia}`;
  const [aberto, setAberto] = useState(() => lerAberto(chave));
  useEffect(() => { setAberto(lerAberto(chave)); }, [chave]);
  const alternar = () => {
    const prox = !aberto;
    setAberto(prox);
    try { localStorage.setItem(chave, prox ? '1' : '0'); } catch { /* sem storage: vale recolhido */ }
  };

  const hoje = diaDeHoje(trip, now);
  if (!hoje) return null;
  const { n, m, itens } = hoje;
  const destaque = destaqueDoDia(itens, now);
  const cidade = String(trip.destination ?? '');
  const emDestaque0 = destaque ? itens.find((i) => i.id === destaque.id) : undefined;
  const resumo = `Hoje · dia ${n} de ${m} · `;
  const resumoFim = emDestaque0 && destaque ? `${destaque.rotulo} ${emDestaque0.time} ${emDestaque0.name}` : 'Dia concluído';

  return (
    <section data-testid="hoje-card" className="border-t border-border">
      <button type="button" onClick={alternar} aria-expanded={aberto}
        className="w-full flex items-center gap-2 px-3 min-h-[44px] text-left text-sm text-foreground">
        <span className="flex-1 min-w-0 truncate whitespace-nowrap">{resumo + resumoFim}</span>
        <span aria-hidden className="shrink-0 text-muted-foreground">{aberto ? '▴' : '▾'}</span>
      </button>
      {aberto && (<div className="px-3 pb-2">
      {n === 1 && <p className="text-sm font-medium text-foreground">Partida para {cidade}</p>}
      <ul>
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
      <button type="button" onClick={onOpen} className="mt-1 min-h-[44px] text-sm text-primary">Ver roteiro completo</button>
      </div>)}
    </section>
  );
};

export default HojeCard;
