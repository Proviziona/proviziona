import type { Ciclo, ProvisionamentoComCiclos } from './ciclo';

export interface ResumoDosPlanos {
  /** Um por ciclo, com o nome do provisionamento. */
  planos: Ciclo[];
  proxima: Ciclo | undefined;
  totalCentavos: number;
}

/** `hoje` usa o mesmo formato de `dataAlvo`: AAAA-MM-DD. */
export function resumirPlanos(
  itens: readonly ProvisionamentoComCiclos[],
  hoje: string,
): ResumoDosPlanos {
  const planos = itens
    .flatMap(({ nome, ciclos }) => ciclos.map((ciclo) => ({ ...ciclo, nome })))
    .sort(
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
