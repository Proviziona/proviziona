import { describe, expect, it } from 'vitest';
import {
  criarMovimentacao,
  editarMovimentacao,
  type Movimentacao,
  type NovaMovimentacao,
} from '../src/domain/movimentacao';
import { ErroDeValidacao } from '../src/domain/provisionamento';
import { sequenciaDeIds } from './repository-em-memoria';

const CICLO = 'ciclo-1';
const gerarId = sequenciaDeIds();

function dependencias(dia = '01', autor = 'aparelho-1') {
  const agora = () => new Date(`2026-08-${dia}T12:00:00.000Z`);
  return { gerarId, agora, autor };
}

function entrada(dados: Partial<NovaMovimentacao> = {}): NovaMovimentacao {
  return {
    cicloId: CICLO,
    tipo: 'aporte',
    valorCentavos: 10_000,
    data: '2026-08-01',
    ...dados,
  };
}

function criar(
  dados: Partial<NovaMovimentacao> = {},
  existentes: Movimentacao[] = [],
): Movimentacao {
  return criarMovimentacao(entrada(dados), existentes, dependencias());
}

describe('criar movimentação', () => {
  it('registra os dados, o autor e o momento, sem versões anteriores', () => {
    expect(criar()).toEqual({
      id: expect.any(String),
      cicloId: CICLO,
      tipo: 'aporte',
      valorCentavos: 10_000,
      data: '2026-08-01',
      autor: 'aparelho-1',
      registradoEm: '2026-08-01T12:00:00.000Z',
      versoesAnteriores: [],
    });
  });

  it.each([
    { tipo: 'consumo', valorCentavos: 10_000 },
    { tipo: 'retirada', valorCentavos: 10_000 },
    { tipo: 'ajuste', valorCentavos: -10_000 },
  ] as const)('$tipo pode zerar o saldo, mas não passar dele', (saida) => {
    const aporte = criar();
    expect(criar(saida, [aporte])).toMatchObject(saida);

    const centavo = Math.sign(saida.valorCentavos);
    const demais = { ...saida, valorCentavos: saida.valorCentavos + centavo };
    expect(() => criar(demais, [aporte])).toThrow(
      'O saldo do ciclo não pode ficar negativo.',
    );
  });

  it('ajuste positivo aumenta o saldo', () => {
    const ajuste = criar({ tipo: 'ajuste', valorCentavos: 500 });
    expect(
      criar({ tipo: 'consumo', valorCentavos: 500 }, [ajuste]),
    ).toBeTruthy();
  });

  it('exige o autor ao criar e ao editar', () => {
    const semAutor = dependencias('02', ' ');
    const atual = criar();
    const dados = { ...entrada(), valorCentavos: 1 };

    for (const registrar of [
      () => criarMovimentacao(entrada(), [], semAutor),
      () => editarMovimentacao(atual, dados, [atual], semAutor),
    ]) {
      expect(registrar).toThrow('Informe o autor da movimentação.');
    }
  });

  it('não conta lançamentos de outro ciclo no saldo', () => {
    const outro = criar({ cicloId: 'ciclo-2' });
    expect(() => criar({ tipo: 'consumo', valorCentavos: 1 }, [outro])).toThrow(
      ErroDeValidacao,
    );
  });

  it.each([
    { dados: { cicloId: ' ' }, mensagem: 'Informe o ciclo da movimentação.' },
    { dados: { tipo: 'outro' }, mensagem: 'Informe um tipo válido.' },
    { dados: { tipo: 'toString' }, mensagem: 'Informe um tipo válido.' },
    {
      dados: { valorCentavos: 0 },
      mensagem: 'Informe um valor maior que zero.',
    },
    {
      dados: { valorCentavos: -1 },
      mensagem: 'Informe um valor maior que zero.',
    },
    { dados: { valorCentavos: 1.5 }, mensagem: 'Informe um valor válido.' },
    { dados: { valorCentavos: NaN }, mensagem: 'Informe um valor válido.' },
    { dados: { valorCentavos: 2 ** 53 }, mensagem: 'Informe um valor válido.' },
    {
      dados: { tipo: 'ajuste', valorCentavos: 0 },
      mensagem: 'Informe um valor diferente de zero.',
    },
    { dados: { data: '2026-02-30' }, mensagem: 'Informe uma data válida.' },
  ])('recusa $dados', ({ dados, mensagem }) => {
    expect(() => criar(dados as Partial<NovaMovimentacao>)).toThrow(mensagem);
  });

  it('recusa um saldo que passa do maior inteiro seguro', () => {
    const maior = criar({ valorCentavos: Number.MAX_SAFE_INTEGER });
    expect(() => criar({ valorCentavos: 1 }, [maior])).toThrow(
      'O saldo do ciclo passou do limite.',
    );
  });
});

describe('editar movimentação', () => {
  const editar = (
    atual: Movimentacao,
    dados: Partial<NovaMovimentacao>,
    existentes = [atual],
    deps = dependencias('02', 'aparelho-2'),
  ) => {
    const { tipo, valorCentavos, data } = { ...atual, ...dados };
    return editarMovimentacao(
      atual,
      { tipo, valorCentavos, data },
      existentes,
      deps,
    );
  };

  it('guarda a versão anterior, sem alterar a original', () => {
    const original = criar();
    const editada = editar(original, { valorCentavos: 12_000 });

    expect(editada).toEqual({
      ...original,
      valorCentavos: 12_000,
      autor: 'aparelho-2',
      registradoEm: '2026-08-02T12:00:00.000Z',
      versoesAnteriores: [
        {
          tipo: 'aporte',
          valorCentavos: 10_000,
          data: '2026-08-01',
          autor: 'aparelho-1',
          registradoEm: '2026-08-01T12:00:00.000Z',
        },
      ],
    });
    expect(original.versoesAnteriores).toEqual([]);
  });

  it('acumula as versões, da mais antiga para a mais nova', () => {
    const primeira = criar();
    const segunda = editar(primeira, { valorCentavos: 2 });
    const terceira = editar(segunda, { data: '2026-08-03' });

    expect(
      terceira.versoesAnteriores.map(({ valorCentavos }) => valorCentavos),
    ).toEqual([10_000, 2]);
  });

  it('sem mudança, não cria versão', () => {
    const original = criar();
    expect(editar(original, {})).toBe(original);
  });

  it('valida como na criação', () => {
    const original = criar();
    expect(() => editar(original, { valorCentavos: 0 })).toThrow(
      'Informe um valor maior que zero.',
    );
    expect(() => editar(original, { data: '' })).toThrow(
      'Informe uma data válida.',
    );
  });

  it('não deixa o saldo negativo e não conta o valor antigo', () => {
    const aporte = criar();
    const consumo = criar({ tipo: 'consumo', valorCentavos: 8_000 }, [aporte]);
    const todas = [aporte, consumo];

    expect(() => editar(aporte, { valorCentavos: 7_999 }, todas)).toThrow(
      'O saldo do ciclo não pode ficar negativo.',
    );
    expect(editar(aporte, { valorCentavos: 8_000 }, todas)).toMatchObject({
      valorCentavos: 8_000,
    });
    expect(editar(consumo, { valorCentavos: 10_000 }, todas)).toMatchObject({
      valorCentavos: 10_000,
    });
  });
});
