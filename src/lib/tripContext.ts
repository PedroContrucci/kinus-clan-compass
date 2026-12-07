// Contexto de viagem que o agente recebe (KinuAIContext.tripContext). Extraído de Viagens.tsx (M36b):
// a tela e o /assistente montam o MESMO objeto. `agora` só alimenta daysUntilTrip.
import { format, differenceInDays, addDays } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import type { KinuTripContext } from '@/types/kinuAI';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function tripContextFromTrip(trip: any, activeTab?: string, agora: Date = new Date()): KinuTripContext {
  return {
        destination: trip.destination,
        country: trip.country,
        startDate: trip.startDate,
        endDate: trip.endDate,
        budget: trip.budget,
        budgetUsed: trip.finances?.confirmed || 0,
        travelStyle: trip.budgetType,
        travelers: trip.travelers,
        activities: trip.days?.flatMap(d => d.activities.map(a => a.name)).slice(0, 10) || [],
        daysUntilTrip: trip.startDate ? differenceInDays(new Date(trip.startDate), agora) : undefined,
        hotelName: trip.accommodation?.name,
        hotelNeighborhood: trip.accommodation?.neighborhood,
        jetLagSeverity: (trip as any).jetLagSeverity,
        checklistProgress: Math.round(((trip.checklist || []).filter(i => i.checked).length / Math.max(1, (trip.checklist || []).length)) * 100),
        confirmedActivities: trip.days?.reduce((s, d) => s + d.activities.filter(a => a.status === 'confirmed').length, 0) || 0,
        totalActivities: trip.days?.reduce((s, d) => s + d.activities.length, 0) || 0,
        flightConfirmed: trip.flights?.outbound?.status === 'confirmed',
        hotelConfirmed: trip.accommodation?.status === 'confirmed',
        interests: (trip as any).travelInterests,
        flightDuration: trip.flights?.outbound?.duration,
        tripId: trip.id,
        // Cru, para o modo DURANTE montar o plano de hoje (horário, status, bairro, coord).
        itineraryActivities: (trip.days || []).slice(0, 12).map((d) => ({
          day: d.day,
          date: d.date || '',
          activities: (d.activities || []).slice(0, 20).map((a) => ({
            id: a.id,
            time: a.time,
            name: a.name,
            category: a.category,
            status: a.status,
            neighborhood: (a as { neighborhood?: string }).neighborhood,
          })),
        })),
        itineraryDays: (trip.days || []).slice(0, 12).map((d) => ({
          day: d.day,
          date: trip.startDate
            ? format(addDays(new Date(trip.startDate), d.day - 1), "dd/MM (EEEE)", { locale: ptBR }).replace("-feira", "")
            : d.date || '',
          items: (d.activities || []).slice(0, 8).map((a) => `${a.time || ''} ${a.name || ''}`.trim()),
        })),
        activeTab,
  } as KinuTripContext;
}
