// M36d — negrito/itálico do agente como elementos React. Sem HTML: só nós de texto; sinal sem par fica como veio.
import { Fragment, type ReactNode } from 'react';

const RE = /\*\*(?=\S)([^*\n]*?\S)\*\*|(?<!\w)_(?=\S)([^_\n]*?\S)_(?!\w)|\*(?=\S)([^*\n]*?\S)\*/g;

export function renderInlineMd(texto: string): ReactNode[] {
  const out: ReactNode[] = [];
  let ultimo = 0;
  let k = 0;
  for (const m of texto.matchAll(RE)) {
    const i = m.index ?? 0;
    if (i > ultimo) out.push(texto.slice(ultimo, i));
    if (m[1] !== undefined) out.push(<strong key={k++}>{m[1]}</strong>);
    else out.push(<em key={k++}>{m[2] ?? m[3]}</em>);
    ultimo = i + m[0].length;
  }
  if (ultimo < texto.length) out.push(texto.slice(ultimo));
  return out.map((n, i) => <Fragment key={i}>{n}</Fragment>);
}
