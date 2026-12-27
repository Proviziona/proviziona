import {
  converterValorParaCentavos,
  ErroDeValidacao,
} from '../domain/provisionamento';

export interface ConteudoDoCampo {
  valor: string;
  cursor: number;
}

/**
 * Formata o que ficou no campo depois de digitar ou apagar.
 * `tipo` é o `inputType` do evento.
 */
export function aplicarEdicao(
  anterior: string,
  editado: ConteudoDoCampo,
  tipo: string,
): ConteudoDoCampo {
  let antes = somenteDigitos(editado.valor.slice(0, editado.cursor));
  let depois = somenteDigitos(editado.valor.slice(editado.cursor));

  // Só o ponto ou a vírgula saiu: apaga o dígito vizinho.
  if (antes + depois === somenteDigitos(anterior)) {
    if (/^delete.*Backward$/.test(tipo)) antes = antes.slice(0, -1);
    if (/^delete.*Forward$/.test(tipo)) depois = depois.slice(1);
  }

  const digitos = antes + depois;
  const apagouTudo = tipo.startsWith('delete') && Number(digitos) === 0;
  let valor = apagouTudo ? '' : formatarDigitos(digitos);
  if (Number(digitos) > Number.MAX_SAFE_INTEGER) valor = anterior;

  return { valor, cursor: posicaoAntesDosUltimos(valor, depois.length) };
}

/** Formata um valor colado; devolve `undefined` quando ele não é válido. */
export function formatarColado(texto: string): string | undefined {
  const valor = texto.replace(/^\s*R\$/, '').replace(/\s/g, '');

  try {
    return formatarDigitos(String(converterValorParaCentavos(valor)));
  } catch (erro) {
    if (erro instanceof ErroDeValidacao) return undefined;
    throw erro;
  }
}

/** "150000" vira "1.500,00". Os dois últimos dígitos são os centavos. */
function formatarDigitos(digitos: string): string {
  if (!digitos) return '';
  const completo = digitos.replace(/^0+/, '').padStart(3, '0');
  const reais = completo.slice(0, -2).replace(/\B(?=(\d{3})+$)/g, '.');
  return `${reais},${completo.slice(-2)}`;
}

/** Posição do cursor que deixa `quantidade` dígitos à direita. */
function posicaoAntesDosUltimos(valor: string, quantidade: number): number {
  let posicao = valor.length;
  while (
    posicao > 0 &&
    somenteDigitos(valor.slice(posicao - 1)).length <= quantidade
  ) {
    posicao--;
  }
  return posicao;
}

function somenteDigitos(texto: string): string {
  return texto.replace(/\D/g, '');
}
