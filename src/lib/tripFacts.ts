// tripFacts — reúne, numa estrutura só, os fatos que o código já calcula antes de existir roteiro
// (dia da semana, feriados, fechamentos, voo, hotel, transfer, janelas, saldo, multiplicadores de preço).
// Não define regra nova: toda regra vem de função existente. Campo que não sai delas é null.

import { getDestinationActivities } from '@/data/destinationActivities';
import { dayAlert, unavailableIdsOnDate } from '@/lib/seasonal';
import { opensOn, weekdayOf, lastDayWindowHours } from '@/lib/itineraryValidator';
import { WEEKDAY_NAME } from '@/lib/importItinerary';
import { AIRPORT_HOP_MIN } from '@/lib/itineraryEngine';
import { paxOf } from '@/lib/pax';

export interface TripFacts {
  destino: string;
  origem: string | null;
  perfil: string | null;
  viajantes: { adultos: number; criancas: number };
  voo: {
    ida: { data: string; saida: string; chegada: string; dataChegada: string; estimado: boolean | null } | null;
    volta: { data: string; saida: string; estimado: boolean | null } | null;
  };
  hotel: {
    nome: string; bairro: string | null; checkinData: string | null; checkinHora: string | null;
    checkoutData: string | null; checkoutHora: string | null; noites: number | null;
  } | null;
  transferVolta: { hora: string; valor: number } | null;
  dias: Array<{ data: string; diaSemana: string | null; tipo: 'chegada' | 'cheio' | 'volta'; aviso: string | null; fechados: string[] }>;
  janelas: { chegadaPrimeiroItemAPartirDe: string | null; voltaUltimoItemAte: string | null };
  saldo: { teto: number; voo: number; hotel: number; transfer: number; disponivel: number } | null;
  multiplicadores: { refeicao: number; ingresso: number };
}

type Any = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const iso = (v: unknown): string => String(v ?? '').slice(0, 10);
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const toMin = (t: unknown): number => {
  const m = String(t ?? '').match(/^(\d{1,2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : -1;
};

export function tripFacts(trip: Any): TripFacts {
  const destino = String(trip.destination ?? '');
  const pax = paxOf(trip);
  const out = trip.flights?.outbound as Any | undefined;
  const ret = trip.flights?.return as Any | undefined;
  const acc = trip.accommodation as Any | undefined;
  const days = (Array.isArray(trip.days) ? trip.days : []) as Any[];
  const slot = (re: RegExp) => days.flatMap((d) => (d.activities ?? []) as Any[]).find((a) => re.test(String(a.id ?? '')));

  const checkin = slot(/-slot-checkin$/);
  const checkout = slot(/-slot-checkout$/);
  const transfer = slot(/-slot-transfer$/);

  const ida = out ? {
    data: iso(out.departureDate), saida: String(out.departureTime ?? ''), chegada: String(out.arrivalTime ?? ''),
    dataChegada: iso(out.arrivalDate), estimado: trip.outboundFlight ? trip.outboundFlight.source === 'estimate' : null,
  } : null;
  const volta = ret ? {
    data: iso(ret.departureDate), saida: String(ret.departureTime ?? ''),
    estimado: trip.returnFlight ? trip.returnFlight.source === 'estimate' : null,
  } : null;

  // Dias no destino: da data do check-in do motor (dia da chegada) ao dia da volta.
  const firstDate = iso(acc?.checkIn) || iso(days[0]?.date);
  const lastDate = iso(ret?.departureDate) || iso(days[days.length - 1]?.date);
  const stay = days.map((d) => iso(d.date)).filter((d) => d && d >= firstDate && d <= lastDate);
  const catalog = getDestinationActivities(destino);
  const dias = stay.map((data) => {
    const wd = weekdayOf(data);
    const closed = unavailableIdsOnDate(destino, data);
    return {
      data,
      diaSemana: wd >= 0 ? WEEKDAY_NAME[wd] : null,
      tipo: (data === lastDate && stay.length > 1 ? 'volta' : data === firstDate ? 'chegada' : 'cheio') as 'chegada' | 'cheio' | 'volta',
      aviso: dayAlert(destino, data),
      fechados: catalog.filter((a) => (wd >= 0 && !opensOn(a.id, wd)) || closed.has(a.id)).map((a) => a.name),
    };
  });

  // Chegada: pouso + 60 min + aeroporto→hotel (itineraryEngine.ts:1226), arredondado para cima em meia hora.
  const arr = toMin(out?.arrivalTime);
  const arrWindow = arr >= 0 ? Math.ceil((arr + 60 + AIRPORT_HOP_MIN) / 30) * 30 : -1;
  // Volta: mesmo limite de janelaMotivoOf/outsideDayWindow (importItinerary.ts:121,111): 8h + lastDayWindowHours.
  const retDep = ret?.departureTime ? String(ret.departureTime) : '';
  const domestic = ret ? ret.international === false : false;
  const windowEnd = retDep && toMin(retDep) >= 0 ? (8 + lastDayWindowHours(retDep, domestic)) * 60 : -1;
  // M31c (R8b): no dia da volta o hóspede sai no check-out — o último item termina até o que vier primeiro.
  const coMin = toMin(checkout?.time);
  const lim = windowEnd >= 0 && coMin >= 0 ? Math.min(windowEnd, coMin) : windowEnd >= 0 ? windowEnd : coMin;
  const voltaAte = lim >= 0 ? hm(lim) : null;

  const teto = Number(trip.budget);
  const vooValor = Number(trip.finances?.categories?.flights?.planned);
  const hotelValor = Number(acc?.totalPrice);
  const transferValor = transfer ? Number(transfer.cost) : NaN;
  const saldoOk = [teto, vooValor, hotelValor, transferValor].every(Number.isFinite);

  return {
    destino,
    origem: trip.origin ? String(trip.origin) : null,
    perfil: acc?.rateTier ? String(acc.rateTier) : null,
    viajantes: { adultos: pax.adults, criancas: pax.children },
    voo: { ida, volta },
    hotel: acc ? {
      nome: String(acc.name ?? ''),
      bairro: acc.neighborhood ? String(acc.neighborhood) : null,
      checkinData: iso(acc.checkIn) || null,
      checkinHora: checkin?.time ? String(checkin.time) : null,
      checkoutData: iso(acc.checkOut) || null,
      checkoutHora: checkout?.time ? String(checkout.time) : null,
      noites: Number.isFinite(Number(acc.totalNights)) ? Number(acc.totalNights) : null,
    } : null,
    transferVolta: transfer?.time && Number.isFinite(transferValor) ? { hora: String(transfer.time), valor: transferValor } : null,
    dias,
    janelas: { chegadaPrimeiroItemAPartirDe: arrWindow >= 0 ? hm(arrWindow) : null, voltaUltimoItemAte: voltaAte },
    saldo: saldoOk ? { teto, voo: vooValor, hotel: hotelValor, transfer: transferValor, disponivel: teto - vooValor - hotelValor - transferValor } : null,
    // convertToItineraryActivity (itineraryEngine.ts:273-300): refeição × viajantes; ingresso × adultos se há criança/bebê.
    multiplicadores: { refeicao: pax.total, ingresso: pax.children > 0 || pax.infants > 0 ? Math.max(1, pax.adults) : pax.total },
  };
}

const br = (iso_: string) => `${iso_.slice(8, 10)}/${iso_.slice(5, 7)}/${iso_.slice(0, 4)}`;
// O aviso do dia (seasonal) abre com "dd/mm — …": a data já está no cabeçalho do dia, com ano.
const semData = (aviso: string) => aviso.replace(/^\d{2}\/\d{2}\s+—\s+/, '');
const brl = (n: number) => `R$ ${Math.round(n).toLocaleString('pt-BR')}`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function tripFactsText(f: TripFacts): string {
  const L: string[] = ['FATOS DA VIAGEM'];
  L.push(`Destino ${f.destino}${f.origem ? ` (origem ${f.origem})` : ''} · ${plural(f.viajantes.adultos, 'adulto', 'adultos')} + ${plural(f.viajantes.criancas, 'criança', 'crianças')}${f.perfil ? ` · perfil ${f.perfil}` : ''}`);
  const { ida, volta } = f.voo;
  if (ida) L.push(`Voo de ida: sai ${br(ida.data)} às ${ida.saida}, chega ${br(ida.dataChegada)} às ${ida.chegada}${ida.estimado === null ? '' : ida.estimado ? ' (estimado)' : ' (cotado)'}`);
  if (volta) L.push(`Voo de volta: sai ${br(volta.data)} às ${volta.saida}${volta.estimado === null ? '' : volta.estimado ? ' (estimado)' : ' (cotado)'}`);
  const h = f.hotel;
  if (h) {
    L.push(`Hotel: ${h.nome}${h.bairro ? `, ${h.bairro}` : ''}${h.checkinData ? ` · check-in ${br(h.checkinData)}${h.checkinHora ? ` ${h.checkinHora}` : ''}` : ''}${h.checkoutData ? ` · check-out ${br(h.checkoutData)}${h.checkoutHora ? ` ${h.checkoutHora}` : ''}` : ''}${h.noites != null ? ` · ${plural(h.noites, 'noite', 'noites')}` : ''}`);
  }
  if (f.janelas.chegadaPrimeiroItemAPartirDe) L.push(`Dia da chegada: primeiro item a partir de ${f.janelas.chegadaPrimeiroItemAPartirDe}`);
  if (f.janelas.voltaUltimoItemAte) L.push(`Dia da volta: último item termina até ${f.janelas.voltaUltimoItemAte}`);
  L.push('Dias:');
  for (const d of f.dias) {
    L.push(`- ${br(d.data)}, ${d.diaSemana ?? 'dia da semana desconhecido'}, ${d.tipo}${d.aviso ? ` — ${semData(d.aviso)}` : ''}${d.fechados.length ? ` — não abrem: ${d.fechados.join('; ')}` : ''}`);
  }
  if (f.saldo) L.push(`Dinheiro: teto ${brl(f.saldo.teto)}; voo ${brl(f.saldo.voo)}; hotel ${brl(f.saldo.hotel)}; transfer ${brl(f.saldo.transfer)}; sobram ${brl(f.saldo.disponivel)} para alimentação e passeios`);
  L.push(`Preços do catálogo são por pessoa: refeição × ${f.multiplicadores.refeicao}; ingresso × ${f.multiplicadores.ingresso}`);
  return L.join('\n');
}
