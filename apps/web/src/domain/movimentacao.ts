import { dataEhValida } from './data';
import {
  ErroDeValidacao,
  type CriarProvisionamentoDependencias,
} from './provisionamento';

/** Sinal do valor no saldo do ciclo. O ajuste já traz o próprio sinal. */
const EFEITO = { aporte: 1, consumo: -1, retirada: -1, ajuste: 1 } as const;

export type TipoDeMovimentacao = keyof typeof EFEITO;

export interface DadosDaMovimentacao {
  tipo: TipoDeMovimentacao;
  valorCentavos: number;
  data: string;
}

export interface NovaMovimentacao extends DadosDaMovimentacao {
  cicloId: string;
}

export interface VersaoDaMovimentacao extends DadosDaMovimentacao {
  autor: string;
  registradoEm: string;
}

export interface Movimentacao extends VersaoDaMovimentacao {
  id: string;
  cicloId: string;
  /** Da mais antiga para a mais nova. */
  versoesAnteriores: VersaoDaMovimentacao[];
}

export interface MovimentacaoDependencias extends CriarProvisionamentoDependencias {
  /** Quem registra, como o aparelho em uso. */
  autor: string;
}

/** `existentes` precisa conter todas as movimentações do ciclo. */
export function criarMovimentacao(
  entrada: NovaMovimentacao,
  existentes: readonly Movimentacao[],
  dependencias: MovimentacaoDependencias,
): Movimentacao {
  if (!entrada.cicloId.trim()) {
    throw new ErroDeValidacao('Informe o ciclo da movimentação.');
  }
  validarDados(entrada);

  const nova: Movimentacao = {
    id: dependencias.gerarId(),
    cicloId: entrada.cicloId,
    ...registrar(entrada, dependencias),
    versoesAnteriores: [],
  };
  validarSaldo([...existentes, nova], nova.cicloId);
  return nova;
}

/** `existentes` precisa conter todas as movimentações do ciclo. */
export function editarMovimentacao(
  atual: Movimentacao,
  dados: DadosDaMovimentacao,
  existentes: readonly Movimentacao[],
  dependencias: MovimentacaoDependencias,
): Movimentacao {
  validarDados(dados);

  const { id, cicloId, versoesAnteriores, ...versaoAtual } = atual;
  if (
    dados.tipo === atual.tipo &&
    dados.valorCentavos === atual.valorCentavos &&
    dados.data === atual.data
  ) {
    return atual;
  }

  const editada: Movimentacao = {
    id,
    cicloId,
    ...registrar(dados, dependencias),
    versoesAnteriores: [...versoesAnteriores, versaoAtual],
  };
  const outras = existentes.filter((item) => item.id !== id);
  validarSaldo([...outras, editada], cicloId);
  return editada;
}

function registrar(
  { tipo, valorCentavos, data }: DadosDaMovimentacao,
  { agora, autor }: MovimentacaoDependencias,
): VersaoDaMovimentacao {
  if (!autor.trim()) {
    throw new ErroDeValidacao('Informe o autor da movimentação.');
  }
  return {
    tipo,
    valorCentavos,
    data,
    autor,
    registradoEm: agora().toISOString(),
  };
}

function validarDados({
  tipo,
  valorCentavos,
  data,
}: DadosDaMovimentacao): void {
  if (!Object.hasOwn(EFEITO, tipo)) {
    throw new ErroDeValidacao('Informe um tipo válido.');
  }
  if (!Number.isSafeInteger(valorCentavos)) {
    throw new ErroDeValidacao('Informe um valor válido.');
  }
  if (tipo === 'ajuste' && valorCentavos === 0) {
    throw new ErroDeValidacao('Informe um valor diferente de zero.');
  }
  if (tipo !== 'ajuste' && valorCentavos <= 0) {
    throw new ErroDeValidacao('Informe um valor maior que zero.');
  }
  if (!dataEhValida(data)) {
    throw new ErroDeValidacao('Informe uma data válida.');
  }
}

function validarSaldo(
  movimentacoes: readonly Movimentacao[],
  cicloId: string,
): void {
  const saldo = movimentacoes
    .filter((item) => item.cicloId === cicloId)
    .reduce((total, item) => total + EFEITO[item.tipo] * item.valorCentavos, 0);

  if (saldo < 0) {
    throw new ErroDeValidacao('O saldo do ciclo não pode ficar negativo.');
  }
  if (!Number.isSafeInteger(saldo)) {
    throw new ErroDeValidacao('O saldo do ciclo passou do limite.');
  }
}
