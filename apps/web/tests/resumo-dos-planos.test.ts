import { describe, expect, it } from 'vitest';
import type { Provisionamento } from '../src/domain/provisionamento';
import { resumirPlanos } from '../src/domain/resumo-dos-planos';

function plano(id: string, dataAlvo: string, centavos = 100): Provisionamento {
  return {
    id,
    nome: id,
    valorAlvoCentavos: centavos,
    dataAlvo,
    criadoEm: `2026-08-0${id}T12:00:00.000Z`,
  };
}

describe('resumo dos planos', () => {
  it('sem planos, não tem próxima conta e soma zero', () => {
    expect(resumirPlanos([], '2027-01-10')).toEqual({
      planos: [],
      proxima: undefined,
      totalCentavos: 0,
    });
  });

  it('ordena pela data e, na mesma data, pela criação, sem alterar a entrada', () => {
    const entrada = [
      plano('3', '2027-02-01'),
      plano('2', '2027-01-15'),
      plano('1', '2027-02-01'),
    ];

    const { planos } = resumirPlanos(entrada, '2027-01-10');

    expect(planos.map(({ id }) => id)).toEqual(['2', '1', '3']);
    expect(entrada.map(({ id }) => id)).toEqual(['3', '2', '1']);
  });

  it.each([
    { hoje: '2027-01-14', proxima: '1' },
    { hoje: '2027-01-15', proxima: '1' },
    { hoje: '2027-01-16', proxima: '2' },
    { hoje: '2027-02-02', proxima: undefined },
  ])('em $hoje, a próxima conta é $proxima', ({ hoje, proxima }) => {
    const itens = [plano('2', '2027-02-01'), plano('1', '2027-01-15')];

    expect(resumirPlanos(itens, hoje).proxima?.id).toBe(proxima);
  });

  it('soma também os planos com data passada', () => {
    const itens = [plano('1', '2020-01-01', 150), plano('2', '2027-01-15', 50)];

    expect(resumirPlanos(itens, '2027-01-10').totalCentavos).toBe(200);
  });
});
