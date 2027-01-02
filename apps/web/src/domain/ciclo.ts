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

const FORMATO_DATA = /^\d{4}-\d{2}-\d{2}$/;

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

function dataEhValida(data: string): boolean {
  if (!FORMATO_DATA.test(data)) {
    return false;
  }

  const [ano, mes, dia] = data.split('-').map(Number);
  const dataUtc = new Date(Date.UTC(ano!, mes! - 1, dia!));

  return (
    dataUtc.getUTCFullYear() === ano &&
    dataUtc.getUTCMonth() === mes! - 1 &&
    dataUtc.getUTCDate() === dia
  );
}
