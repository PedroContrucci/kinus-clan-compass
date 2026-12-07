// Onboarding v2 — helpers puros do fluxo de primeira viagem (grade → 3 campos → rascunho).
// Só LÊ dados curados; nada aqui escreve em src/data.

import { addDays, addMonths, differenceInDays, format, isValid, parseISO, startOfMonth } from 'date-fns';
import { LANDMARKS } from '@/data/generated/landmarkTiers';
import { findCityInfo } from '@/data/destinationCatalog';
import { BUDGET_TIERS } from '@/components/wizard/types';
import { calculateTripEstimate } from '@/lib/activityPricing';
import { rankHotelsForTrip, type SwapTripLike } from '@/lib/hotelSwap';
import { catalogIdOf } from '@/lib/localAchievements';
import { followPlanEnvelope, planBreakdown, reserveFor, RESERVE_RATE } from '@/lib/planTotals';
import type { DraftTripInput } from '@/lib/createTrip';
import { interestLabel, splitInterests } from '@/lib/interestsFor';
import { flightChoiceLine } from '@/lib/flightRanking';
import { cityToIata } from '@/lib/timezone';
import { paxLabel, paxOf, airfarePaxOf } from '@/lib/pax';

export const DEFAULT_ORIGIN = 'São Paulo';
export type OriginSource = 'profile' | 'default' | 'user';

export const FLOW_TIERS = [
  { id: 'economic', label: 'Econômico' },
  { id: 'comfort', label: 'Conforto' },
  { id: 'luxury', label: 'Alto padrão' },
] as const;
export type FlowTierId = (typeof FLOW_TIERS)[number]['id'];

/** O item `icon` da cidade (exatamente um por cidade no gerado). */
export function iconIdOf(city: string): string | null {
  const tiers = LANDMARKS[city]?.tiers ?? {};
  return Object.keys(tiers).find((id) => tiers[id] === 'icon') ?? null;
}

const COUNTRY_FALLBACK: Record<string, string> = { 'Porto Seguro': 'Brasil' };

export function countryOf(city: string): string {
  // Cidade curada fora do catálogo de destinos (ex.: Porto Seguro) cai num mapa local mínimo.
  return findCityInfo(city)?.country.country ?? COUNTRY_FALLBACK[city] ?? '';
}

/** Próximo mês, 5 noites. */
export function defaultDates(now = new Date()): { from: Date; to: Date } {
  const from = addDays(startOfMonth(addMonths(now, 1)), 9);
  return { from, to: addDays(from, RETURN_SUGGESTION_DAYS) };
}

/** Sugestão de volta: ida + 5 dias. */
export const RETURN_SUGGESTION_DAYS = 5;

/**
 * C.8 (0b/D5) — nova ida → volta: volta editada pelo usuário mantém a duração; senão ida + 5.
 * Nunca antes da ida (o seletor da volta abre no mês da ida, com mínimo = ida).
 */
export function returnForDeparture(from: Date, prev: { from: Date; to: Date; toEdited: boolean }): Date {
  const days = prev.toEdited ? differenceInDays(prev.to, prev.from) : RETURN_SUGGESTION_DAYS;
  return addDays(from, Math.max(0, days));
}

export function resolveOrigin(homeCity: unknown): { city: string; source: OriginSource } {
  const c = typeof homeCity === 'string' ? homeCity.trim() : '';
  return c ? { city: c, source: 'profile' } : { city: DEFAULT_ORIGIN, source: 'default' };
}

/** Mesma conta do passo de orçamento do assistente (calculateTripEstimate × multiplicador do tier). */
export function estimateBudget(city: string, tierId: string, travelers: number, nights: number): number {
  const tier = BUDGET_TIERS.find((t) => t.id === tierId) ?? BUDGET_TIERS[2];
  const est = calculateTripEstimate(city, nights + 1, Math.max(1, travelers), tier.priceLevel);
  return Math.round(est.total * tier.multiplier);
}

export function buildFlowInput(p: {
  city: string; origin: string; from: Date; to: Date; adults: number; children: number; tier: FlowTierId;
  /** C.7: prioridades escolhidas nos chips de interestsFor(city). */
  interests?: string[];
  /** C.7: teto do usuário; quando presente vira o orçamento (budgetSource 'user' no chamador). */
  cap?: number;
  /** Idades opcionais por criança (índice = criança); vazio nunca bloqueia. */
  childrenAges?: (number | undefined)[];
}): DraftTripInput {
  const info = findCityInfo(p.city);
  const nights = Math.max(1, differenceInDays(p.to, p.from));
  const travelers = p.adults + p.children;
  return {
    originCity: p.origin,
    originAirportCode: p.origin === DEFAULT_ORIGIN ? 'GRU' : undefined,
    destinationCity: p.city,
    destinationAirportCode: info?.city.airports[0],
    selectedCountry: info?.country.country,
    departureDate: p.from,
    returnDate: p.to,
    adults: p.adults,
    children: Array.from({ length: p.children }, (_, i) => ({ id: `child-${i + 1}`, type: 'child' as const, age: p.childrenAges?.[i] })),
    infants: 0,
    budgetTier: p.tier,
    travelStyle: p.tier,
    budgetAmount: p.cap && p.cap > 0 ? p.cap : estimateBudget(p.city, p.tier, travelers, nights),
    travelInterests: p.interests ?? [],
    priorities: [],
  };
}

/**
 * C.10 — pós-processamento único do rascunho (fluxo curto e KINU AI): teto informado = orçamento do
 * usuário (o envelope do plano não o sobrescreve), crianças e origem declaradas, canal de criação.
 */
export function finishFlowTrip<T extends Record<string, unknown>>(
  trip: T, m: { cap: number; children: number; originSource: OriginSource; createdVia: string },
): T {
  const out: Record<string, unknown> = followPlanEnvelope({ ...trip, budgetSource: m.cap > 0 ? 'user' : 'plan' });
  out.childrenCount = m.children;
  out.originSource = m.originSource;
  out.createdVia = out.createdVia ?? m.createdVia;
  out.onboardingFlow = 'v2';
  return out as T;
}

export function tierLabel(id: unknown): string {
  return FLOW_TIERS.find((t) => t.id === id)?.label ?? BUDGET_TIERS.find((t) => t.id === id)?.label ?? String(id ?? '');
}

export interface KinuDidLines {
  origin: string;
  hotel: string;
  flight: string;
  itinerary: string;
  budget: string;
  /** Detalhe do custo: voo · hotel · alimentação · passeios (+ reserva). */
  budgetDetail: string;
}

/** As linhas do card "O que o KINU fez", todas derivadas da viagem. */
export function kinuDidLines(trip: any): KinuDidLines {
  const assumed = trip.originSource === 'default';
  const origin = `Saindo de ${trip.origin || DEFAULT_ORIGIN}${assumed ? ' (assumido)' : ''}`;

  const ranked = rankHotelsForTrip(trip.destination, trip as SwapTripLike);
  const cur = ranked.find((r) => r.isCurrent);
  const hotelName = trip.accommodation?.name ?? 'Hotel';
  const hotel = cur && cur.reasons.length
    ? `${hotelName}: ${cur.reasons.map((r) => r.label).join(' · ')}`
    : `${hotelName}: ${hotelTierZone(cur?.hotel, trip, hotelName)}`;

  const ddmm = (v: unknown) => {
    const d = parseISO(String(v ?? '').slice(0, 10));
    return isValid(d) ? format(d, 'dd/MM') : '—';
  };
  const realFlight = Boolean(trip.outboundFlight && trip.outboundFlight.source !== 'estimate');
  const out = trip.outboundFlight;
  // Mesma linha para os dois sujeitos (KINU/Você); a ação "trocar ▸" é do card, não do texto.
  const flight = out?.chosenBy === 'user' || (out?.chosenBy === 'kinu' && out.kinuPick)
    ? flightChoiceLine(out, {
        returnFlight: trip.returnFlight,
        total: Math.round(Number(trip.finances?.categories?.flights?.planned) || 0),
        payers: airfarePaxOf(trip).payers,
      })
    : realFlight
      ? `Voo escolhido · ida ${ddmm(trip.startDate)} · volta ${ddmm(trip.endDate)}`
      : `Voo estimado · ida ${ddmm(trip.startDate)} · volta ${ddmm(trip.endDate)} · ${flightPriceLabel(trip)}`;

  const days: any[] = Array.isArray(trip.days) ? trip.days : [];
  const cityTiers = LANDMARKS[trip.destination]?.tiers;
  const ids = new Set<string>();
  for (const d of days) for (const a of d.activities ?? []) {
    const id = catalogIdOf(a?.id);
    if (/^day-\d+-/.test(String(a?.id ?? '')) && id && (!cityTiers || id.includes('-'))) ids.add(id);
  }
  const imported = trip.importedFrom === 'user';
  let userItems = 0, recognized = 0, userDays = 0;
  if (imported) for (const d of days) {
    let n = 0;
    for (const a of d.activities ?? []) {
      if (a?.importedFrom === 'user') n += 1;
      else if (typeof a?.importedName === 'string') { n += 1; recognized += 1; }
    }
    userItems += n;
    if (n > 0) userDays += 1;
  }
  // M31c: roteiro composto pelo agente (composedBy fora do tipo) — é roteiro do KINU, não do usuário.
  const composed = !imported && trip.composedBy === 'agente';
  const base = imported
    ? `${userItems} itens do seu roteiro em ${userDays} dias · ${recognized} reconhecidos no catálogo`
    : `${days.length} dias com ${ids.size} atividades do catálogo${composed ? ' · roteiro montado pelo KINU AI' : ''}`;
  const { used, ignored } = splitInterests(trip.destination, trip.travelInterests);
  const itinerary = ignored.length && !imported && !composed
    ? `${base} · montei ${used.length ? `por ${used.map(interestLabel).join(', ')}` : 'pelo catálogo da cidade'} — ${ignored.map(interestLabel).join(', ')} ${ignored.length === 1 ? 'não tem' : 'não têm'} catálogo em ${trip.destination}`
    : base;

  const nights = trip.startDate && trip.endDate
    ? Math.max(1, differenceInDays(new Date(trip.endDate), new Date(trip.startDate)))
    : Math.max(1, days.length - 1);
  const amount = Number(trip.budget) || 0;
  const brl = (v: number) => `R$ ${v.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}`;
  const plan = planBreakdown(trip);
  const budgetBase = `${paxLabel(paxOf(trip))}, ${nights} noites, perfil ${tierLabel(trip.budgetType)}`;
  const budget = `${trip.budgetSource === 'user' ? `Teto informado: ${brl(amount)} · ${budgetBase}` : `${brl(amount)} — estimativa para ${budgetBase}`}${realFlight ? '' : ' · fecha ao escolher o voo'}`;
  const reserve = Math.max(0, amount - plan.total);
  const budgetDetail = `Custo estimado ${brl(plan.total)}: voo ${brl(plan.flights)}${realFlight ? '' : ` (${trip.outboundFlight?.priceSource === 'route' ? 'estimativa por rota' : 'estimativa genérica'})`} · hotel ${brl(plan.hotel)} · alimentação ${brl(plan.food)} · passeios ${brl(plan.tours)}`
    + (reserve > 0 && reserve === reserveFor(plan.total) ? ` · inclui reserva de ${Math.round(RESERVE_RATE * 100)}% (${brl(reserve)})` : '');
  return { origin, hotel, flight, itinerary, budget, budgetDetail };
}

const HOTEL_TIER_LABELS: Record<string, string> = { budget: 'Econômico', mid: 'Conforto', upscale: 'Alto padrão', luxury: 'Luxo' };

/** Hotel sem reasons: "tier <X> · <zona>" — fatos do curado (ou da viagem), nunca um elogio genérico. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function hotelTierZone(curated: { tier?: string; zone?: string } | undefined, trip: any, hotelName?: string): string {
  const tier = curated?.tier ? (HOTEL_TIER_LABELS[curated.tier] ?? curated.tier) : tierLabel(trip?.budgetType);
  const rawZone = curated?.zone || trip?.accommodation?.neighborhood || '';
  // Nome que já traz a zona ("Gran Marquise — Meireles, Fortaleza") não a repete.
  const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const zone = rawZone && hotelName && norm(hotelName).includes(norm(rawZone)) ? '' : rawZone;
  return [tier ? `tier ${tier}` : '', zone].filter(Boolean).join(' · ') || 'escolhido pelo seu perfil';
}

/** Rótulo do preço do voo estimado: por rota (tabela) ou genérico (perfil). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function flightPriceLabel(trip: any): string {
  const base = trip?.outboundFlight?.priceSource === 'route' ? 'estimativa por rota' : 'estimativa genérica';
  // Só o rascunho tem "etapa Voo"; na viagem ativa a linha termina na estimativa.
  const ativa = Boolean(trip?.status) && trip.status !== 'draft';
  return base === 'estimativa por rota' || ativa ? base : `${base} · cotação real na etapa Voo`;
}

/**
 * C.8 (D3) — trocar a origem no rascunho: reescreve origem, código e as pontas das pernas, e limpa os
 * voos escolhidos (o preço era de outra rota). A chave da busca muda e o cockpit busca de novo.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function applyOriginChange<T extends Record<string, any>>(trip: T, city: string): T {
  const iata = cityToIata(city) ?? undefined;
  const flights = trip.flights
    ? {
        ...trip.flights,
        outbound: trip.flights.outbound ? { ...trip.flights.outbound, origin: iata ?? trip.flights.outbound.origin } : trip.flights.outbound,
        return: trip.flights.return ? { ...trip.flights.return, destination: iata ?? trip.flights.return.destination } : trip.flights.return,
      }
    : trip.flights;
  return { ...trip, origin: city, originAirportCode: iata, originSource: 'user', flights, outboundFlight: undefined, returnFlight: undefined };
}
