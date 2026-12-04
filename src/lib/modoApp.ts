// M36c — modo do app (clássico | assistente). Lembrado no aparelho; sem storage vale clássico.
import { useSyncExternalStore } from 'react';

export type ModoApp = 'classico' | 'assistente';
const CHAVE = 'kinu:modo';
const ouvintes = new Set<() => void>();

export const lerModo = (): ModoApp => {
  try { return localStorage.getItem(CHAVE) === 'assistente' ? 'assistente' : 'classico'; } catch { return 'classico'; }
};
export const gravarModo = (m: ModoApp) => {
  try { localStorage.setItem(CHAVE, m); } catch { /* sem storage: vale clássico */ }
  ouvintes.forEach((f) => f());
};
const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };
export const useModoApp = (): ModoApp => useSyncExternalStore(assinar, lerModo, () => 'classico' as ModoApp);

/** Para onde a entrada (login) leva. /inicio aberto direto não passa por aqui. */
export const entradaDoApp = () => (lerModo() === 'assistente' ? '/assistente' : '/inicio');

export const ROTA_ASSISTENTE = '/assistente';
const EVENTO_FEEDBACK = 'kinu:abrir-feedback';
/** Abre o MESMO formulário do FeedbackButton (que escuta este evento). */
export const abrirFeedback = () => window.dispatchEvent(new Event(EVENTO_FEEDBACK));
export const EVENTO_ABRIR_FEEDBACK = EVENTO_FEEDBACK;
