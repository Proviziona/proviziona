import {
  cicloEstaCompleto,
  type Ciclo,
  type ProvisionamentoComCiclos,
} from './ciclo';

export interface ResumoDosPlanos {
  /** Um por ciclo, com o nome do provisionamento. */
  planos: Ciclo[];
  /** Nomes dos planos com algum ciclo sem valor ou data válidos, ou sem ciclo. */
  incompletos: string[];
  proxima: Ciclo | undefined;
  totalCentavos: number;
}

/** `hoje` usa o mesmo formato de `dataAlvo`: AAAA-MM-DD. */
export function resumirPlanos(
  itens: readonly ProvisionamentoComCiclos[],
  hoje: string,
): ResumoDosPlanos {
  const planos = itens
    .flatMap(({ nome, ciclos }) =>
      ciclos.filter(cicloEstaCompleto).map((ciclo) => ({ ...ciclo, nome })),
    )
    .sort(
      (a, b) =>
        comparar(a.dataAlvo, b.dataAlvo) || comparar(a.criadoEm, b.criadoEm),
    );

  return {
    planos,
    incompletos: itens
      .filter(
        ({ ciclos }) => !ciclos.length || !ciclos.every(cicloEstaCompleto),
      )
      .map(({ nome }) => nome),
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
