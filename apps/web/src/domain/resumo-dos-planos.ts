import type { Provisionamento } from './provisionamento';

export interface ResumoDosPlanos {
  planos: Provisionamento[];
  proxima: Provisionamento | undefined;
  totalCentavos: number;
}

/** `hoje` usa o mesmo formato de `dataAlvo`: AAAA-MM-DD. */
export function resumirPlanos(
  itens: readonly Provisionamento[],
  hoje: string,
): ResumoDosPlanos {
  const planos = [...itens].sort(
    (a, b) =>
      comparar(a.dataAlvo, b.dataAlvo) || comparar(a.criadoEm, b.criadoEm),
  );

  return {
    planos,
    proxima: planos.find(({ dataAlvo }) => dataAlvo >= hoje),
    totalCentavos: planos.reduce(
      (total, { valorAlvoCentavos }) => total + valorAlvoCentavos,
      0,
    ),
  };
}

function comparar(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}
