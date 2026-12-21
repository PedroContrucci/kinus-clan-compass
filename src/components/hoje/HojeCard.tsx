// M35/M35b — linha "Hoje" do Início (recolhida por padrão), dentro do cartão da viagem. Próprio: não importa Viagens nem RoteiroDia.
import { useEffect, useState } from 'react';
import { duracaoLegivel, destaqueDoDia, diaDeHoje, linhaHoje, mapaUrl } from '@/lib/hoje';
import { setItemDone, type StoredTrip } from '@/lib/tripStore';
import { EVT_TODAY_OPENED, trackUmaVezPorDia } from '@/lib/usoEventos';

interface Props { trip: StoredTrip; onOpen: () => void; agora?: Date; /** Dentro de uma bolha do chat: já aberto, sem a linha-botão e sem a borda de cima. */ embutido?: boolean }

const lerAberto = (k: string) => { try { return localStorage.getItem(k) === '1'; } catch { return false; } };

const touch = 'min-h-[44px] min-w-[44px] px-2 rounded-lg text-xs';

export const HojeCard = ({ trip, onOpen, agora, embutido = false }: Props) => {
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
  // Régua do beta: "viu o dia de hoje". Conta quando o conteúdo está à vista, uma vez por dia e por fonte.
  const diaN = hoje?.n ?? 0;
  useEffect(() => {
    if (!diaN || !(embutido || aberto)) return;
    trackUmaVezPorDia(EVT_TODAY_OPENED, String(trip.id), embutido ? 'conversa' : 'inicio', { day: diaN }, now);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `now` muda a cada minuto; a guarda é por dia (`dia`).
  }, [diaN, embutido, aberto, trip.id, dia]);
  if (!hoje) return null;
  const { n, itens } = hoje;
  const destaque = destaqueDoDia(itens, now);
  const cidade = String(trip.destination ?? '');
  const resumoTexto = linhaHoje(trip, now) ?? '';

  return (
    <section data-testid="hoje-card" className={embutido ? '' : 'border-t border-border'}>
      {!embutido && <button type="button" onClick={alternar} aria-expanded={aberto}
        className="w-full flex items-center gap-2 px-3 min-h-[44px] text-left text-sm text-foreground">
        <span className="flex-1 min-w-0 truncate whitespace-nowrap">{resumoTexto}</span>
        <span aria-hidden className="shrink-0 text-muted-foreground">{aberto ? '▴' : '▾'}</span>
      </button>}
      {(embutido || aberto) && (<div className="px-3 pb-2">
      {n === 1 && <p className="text-sm font-medium text-foreground">Partida para {cidade}</p>}
      <ul>
        {itens.map((it) => {
          const feito = Boolean(it.doneAt);
          const url = mapaUrl(it.name, cidade);
          const emDestaque = destaque?.id === it.id;
          return (
            <li key={it.id} data-testid="hoje-item" className={`flex items-center gap-2 min-h-[44px] ${emDestaque ? 'bg-primary/10 rounded-lg px-1' : ''} ${feito ? 'opacity-50' : ''}`}>
              <span className={`flex-1 min-w-0 text-sm ${feito ? 'line-through' : ''}`}>
                {emDestaque && destaque && (
                  <span data-testid="hoje-destaque" className="block text-[11px] font-semibold text-primary no-underline">{destaque.rotulo}</span>
                )}
                <span className="block line-clamp-2 break-words">
                  <span className="text-muted-foreground tabular-nums">{it.time}</span>
                  {' · '}<span className="text-foreground">{it.name}</span>
                  {it.duration ? <span className="text-muted-foreground"> · {duracaoLegivel(it.duration)}</span> : null}
                </span>
              </span>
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
      {!embutido && <button type="button" onClick={onOpen} className="mt-1 min-h-[44px] text-sm text-primary">Ver roteiro completo</button>}
      </div>)}
    </section>
  );
};

export default HojeCard;
