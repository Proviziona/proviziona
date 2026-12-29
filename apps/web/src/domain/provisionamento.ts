export interface Provisionamento {
  id: string;
  nome: string;
  criadoEm: string;
}

export interface NovoProvisionamento {
  nome: string;
}

export interface CriarProvisionamentoDependencias {
  gerarId: () => string;
  agora: () => Date;
}

export class ErroDeValidacao extends Error {}

// "1500", "1500,5", "1.500" e "1.500,00".
const VALOR_BRASILEIRO = /^(\d+|[1-9]\d{0,2}(?:\.\d{3})+)(?:,(\d{1,2}))?$/;
// "10.50": com uma ou duas casas, o ponto só pode ser decimal.
const VALOR_COM_PONTO_DECIMAL = /^(\d+)\.(\d{1,2})$/;

export function criarProvisionamento(
  entrada: NovoProvisionamento,
  dependencias: CriarProvisionamentoDependencias,
): Provisionamento {
  const nome = entrada.nome.trim();

  if (!nome) {
    throw new ErroDeValidacao('Informe o nome do plano.');
  }

  return {
    id: dependencias.gerarId(),
    nome,
    criadoEm: dependencias.agora().toISOString(),
  };
}

export function converterValorParaCentavos(valor: string): number {
  const texto = valor.trim();
  const partes =
    VALOR_BRASILEIRO.exec(texto) ?? VALOR_COM_PONTO_DECIMAL.exec(texto);
  const [, reais = '', centavos = ''] = partes ?? [];
  // Juntar os dígitos evita o arredondamento de uma conta com decimais.
  const total = Number(reais.replaceAll('.', '') + centavos.padEnd(2, '0'));

  if (!partes || !Number.isSafeInteger(total)) {
    throw new ErroDeValidacao(
      'Informe um valor monetário válido. Exemplo: 1.500,00.',
    );
  }

  return total;
}
