import { describe, expect, it } from 'vitest';
import {
  converterValorParaCentavos,
  criarProvisionamento,
  ErroDeValidacao,
} from '../src/domain/provisionamento';

const dependencias = {
  gerarId: () => 'id-1',
  agora: () => new Date('2026-08-02T12:00:00.000Z'),
};

describe('criarProvisionamento', () => {
  it('normaliza e cria um provisionamento válido', () => {
    expect(
      criarProvisionamento(
        {
          nome: '  IPVA  ',
          valorAlvoCentavos: 180_000,
          dataAlvo: '2027-01-10',
        },
        dependencias,
      ),
    ).toEqual({
      id: 'id-1',
      nome: 'IPVA',
      valorAlvoCentavos: 180_000,
      dataAlvo: '2027-01-10',
      criadoEm: '2026-08-02T12:00:00.000Z',
    });
  });

  it.each([
    {
      entrada: { nome: ' ', valorAlvoCentavos: 100, dataAlvo: '2027-01-10' },
      mensagem: 'Informe o nome',
    },
    {
      entrada: { nome: 'IPVA', valorAlvoCentavos: 0, dataAlvo: '2027-01-10' },
      mensagem: 'maior que zero',
    },
    {
      entrada: {
        nome: 'IPVA',
        valorAlvoCentavos: 10.5,
        dataAlvo: '2027-01-10',
      },
      mensagem: 'maior que zero',
    },
    {
      entrada: { nome: 'IPVA', valorAlvoCentavos: 100, dataAlvo: '2027-02-30' },
      mensagem: 'data válida',
    },
  ])('rejeita dados inválidos', ({ entrada, mensagem }) => {
    expect(() => criarProvisionamento(entrada, dependencias)).toThrow(mensagem);
  });
});

describe('converterValorParaCentavos', () => {
  it.each([
    { valor: '10', centavos: 1_000 },
    { valor: '10,50', centavos: 1_050 },
    { valor: '1500,5', centavos: 150_050 },
    { valor: '0.01', centavos: 1 },
    { valor: '10.5', centavos: 1_050 },
    { valor: '10.50', centavos: 1_050 },
    { valor: '1.500', centavos: 150_000 },
    { valor: '1.500,00', centavos: 150_000 },
    { valor: '1.234.567,89', centavos: 123_456_789 },
    { valor: '90071992547409,91', centavos: Number.MAX_SAFE_INTEGER },
    { valor: '90.071.992.547.409,91', centavos: Number.MAX_SAFE_INTEGER },
  ])('converte $valor para centavos', ({ valor, centavos }) => {
    expect(converterValorParaCentavos(valor)).toBe(centavos);
  });

  it.each([
    '',
    'abc',
    '10,999',
    '-1',
    '1.2.3',
    '1.50.0',
    '1500.000',
    '15.00,00',
    '1.500.00',
    '1,500.00',
    '1.500,',
    '0.500',
  ])('rejeita o valor inválido %s', (valor) => {
    expect(() => converterValorParaCentavos(valor)).toThrow(ErroDeValidacao);
  });

  it.each(['90071992547409,92', '90.071.992.547.409,92'])(
    'rejeita %s, acima do inteiro seguro',
    (valor) => {
      expect(() => converterValorParaCentavos(valor)).toThrow(ErroDeValidacao);
    },
  );
});
