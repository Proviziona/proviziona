import {
  converterValorParaCentavos,
  ErroDeValidacao,
} from '../domain/provisionamento';

export interface ConteudoDoCampo {
  valor: string;
  cursor: number;
}

const FORA_DO_VALOR = /[^\d.,\s]/;

/**
 * Formata o que ficou no campo depois de digitar ou apagar.
 * `tipo` e `digitado` são o `inputType` e o `data` do evento.
 */
export function aplicarEdicao(
  anterior: string,
  editado: ConteudoDoCampo,
  tipo: string,
  digitado: string | null,
): ConteudoDoCampo {
  if (digitado && !somenteDigitos(digitado)) {
    return desfazerEdicao(anterior, editado);
  }

  let antes = somenteDigitos(editado.valor.slice(0, editado.cursor));
  let depois = somenteDigitos(editado.valor.slice(editado.cursor));

  // Só o ponto ou a vírgula saiu: apaga o dígito vizinho.
  if (
    antes + depois === somenteDigitos(anterior) &&
    !FORA_DO_VALOR.test(anterior)
  ) {
    if (/^delete.*Backward$/.test(tipo)) antes = antes.slice(0, -1);
    if (/^delete.*Forward$/.test(tipo)) depois = depois.slice(1);
  }

  const digitos = antes + depois;
  if (ehGrandeDemais(digitos)) {
    // Um valor que já era grande demais pode ser corrigido aos poucos.
    const digitosAnteriores = somenteDigitos(anterior);
    return ehGrandeDemais(digitosAnteriores) &&
      digitos.length <= digitosAnteriores.length
      ? editado
      : desfazerEdicao(anterior, editado);
  }

  const apagouTudo = tipo.startsWith('delete') && Number(digitos) === 0;
  const valor = apagouTudo ? '' : formatarDigitos(digitos);

  return { valor, cursor: posicaoAntesDosUltimos(valor, depois.length) };
}

/**
 * Formata o que ficou no campo no fim de uma composição. Um texto recusado que
 * mudou os dígitos continua no campo, e o envio avisa que ele não é válido:
 * voltar ao valor anterior faria o envio gravar um valor que não estava à vista.
 */
export function aplicarComposicao(
  anterior: string,
  editado: ConteudoDoCampo,
): ConteudoDoCampo {
  const digitos = somenteDigitos(editado.valor);
  const recusado = FORA_DO_VALOR.test(editado.valor) || ehGrandeDemais(digitos);

  if (recusado && digitos !== somenteDigitos(anterior)) return editado;
  return aplicarEdicao(anterior, editado, '', null);
}

/** Volta ao valor anterior, com o cursor onde a edição recusada foi feita. */
export function desfazerEdicao(
  anterior: string,
  editado: ConteudoDoCampo,
): ConteudoDoCampo {
  const depois = somenteDigitos(editado.valor.slice(editado.cursor));
  return {
    valor: anterior,
    cursor: posicaoAntesDosUltimos(anterior, depois.length),
  };
}

/**
 * Indica um texto inserido de uma só vez, como a sugestão de um teclado, que é
 * lido como valor colado.
 */
export function ehTextoInserido(tipo: string, texto: string | null): boolean {
  return (
    tipo === 'insertReplacementText' ||
    (tipo === 'insertText' && [...(texto ?? '')].length > 1)
  );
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

function ehGrandeDemais(digitos: string): boolean {
  return Number(digitos) > Number.MAX_SAFE_INTEGER;
}

function somenteDigitos(texto: string): string {
  return texto.replace(/\D/g, '');
}
