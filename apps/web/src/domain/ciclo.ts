import { dataEhValida } from './data';
import {
  ErroDeValidacao,
  type CriarProvisionamentoDependencias,
  type Provisionamento,
} from './provisionamento';

export interface NovoCiclo {
  provisionamentoId: string;
  nome: string;
  valorAlvoCentavos: number;
  dataAlvo: string;
  recorrente: boolean;
}

export interface Ciclo extends NovoCiclo {
  id: string;
  criadoEm: string;
}

export interface ProvisionamentoComCiclos extends Provisionamento {
  ciclos: Ciclo[];
}

export function criarCiclo(
  entrada: NovoCiclo,
  dependencias: CriarProvisionamentoDependencias,
): Ciclo {
  const nome = entrada.nome.trim();

  if (!entrada.provisionamentoId.trim()) {
    throw new ErroDeValidacao('Informe o provisionamento do ciclo.');
  }

  if (!nome) {
    throw new ErroDeValidacao('Informe o nome do ciclo.');
  }

  if (
    !Number.isSafeInteger(entrada.valorAlvoCentavos) ||
    entrada.valorAlvoCentavos <= 0
  ) {
    throw new ErroDeValidacao('Informe um valor maior que zero.');
  }

  if (!dataEhValida(entrada.dataAlvo)) {
    throw new ErroDeValidacao('Informe uma data válida.');
  }

  return {
    id: dependencias.gerarId(),
    provisionamentoId: entrada.provisionamentoId,
    nome,
    valorAlvoCentavos: entrada.valorAlvoCentavos,
    dataAlvo: entrada.dataAlvo,
    recorrente: entrada.recorrente,
    criadoEm: dependencias.agora().toISOString(),
  };
}
