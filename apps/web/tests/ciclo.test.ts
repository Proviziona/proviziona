import { describe, expect, it } from 'vitest';
import { criarCiclo, type NovoCiclo } from '../src/domain/ciclo';
import { ErroDeValidacao } from '../src/domain/provisionamento';

const dependencias = {
  gerarId: () => 'ciclo-1',
  agora: () => new Date('2026-08-02T12:00:00.000Z'),
};

const entrada: NovoCiclo = {
  provisionamentoId: 'provisionamento-1',
  nome: 'IPVA 2027',
  valorAlvoCentavos: 180_000,
  dataAlvo: '2027-01-10',
  recorrente: false,
};

describe('criarCiclo', () => {
  it.each([true, false])(
    'normaliza e cria um ciclo com recorrente = %s',
    (recorrente) => {
      expect(
        criarCiclo(
          { ...entrada, nome: '  IPVA 2027  ', recorrente },
          dependencias,
        ),
      ).toEqual({
        id: 'ciclo-1',
        provisionamentoId: 'provisionamento-1',
        nome: 'IPVA 2027',
        valorAlvoCentavos: 180_000,
        dataAlvo: '2027-01-10',
        recorrente,
        criadoEm: '2026-08-02T12:00:00.000Z',
      });
    },
  );

  it.each([
    { valorAlvoCentavos: 1 },
    { valorAlvoCentavos: Number.MAX_SAFE_INTEGER },
    { dataAlvo: '2028-02-29' },
  ])('aceita o limite %o', (limite) => {
    expect(criarCiclo({ ...entrada, ...limite }, dependencias)).toMatchObject(
      limite,
    );
  });

  it.each([
    { invalido: { nome: ' ' }, mensagem: 'Informe o nome' },
    { invalido: { valorAlvoCentavos: 0 }, mensagem: 'maior que zero' },
    { invalido: { valorAlvoCentavos: -1 }, mensagem: 'maior que zero' },
    { invalido: { valorAlvoCentavos: 10.5 }, mensagem: 'maior que zero' },
    { invalido: { valorAlvoCentavos: Number.NaN }, mensagem: 'maior que zero' },
    {
      invalido: { valorAlvoCentavos: Number.MAX_SAFE_INTEGER + 1 },
      mensagem: 'maior que zero',
    },
    { invalido: { dataAlvo: '' }, mensagem: 'data válida' },
    { invalido: { dataAlvo: '10/01/2027' }, mensagem: 'data válida' },
    { invalido: { dataAlvo: '2027-02-30' }, mensagem: 'data válida' },
    { invalido: { provisionamentoId: ' ' }, mensagem: 'provisionamento' },
  ])('rejeita $invalido', ({ invalido, mensagem }) => {
    const criar = () => criarCiclo({ ...entrada, ...invalido }, dependencias);

    expect(criar).toThrow(ErroDeValidacao);
    expect(criar).toThrow(mensagem);
  });
});
