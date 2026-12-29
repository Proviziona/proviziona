import { describe, expect, it } from 'vitest';
import type { ProvisionamentoComCiclos } from '../src/domain/ciclo';
import { resumirPlanos } from '../src/domain/resumo-dos-planos';

function plano(
  id: string,
  dataAlvo: string,
  valorAlvoCentavos = 100,
): ProvisionamentoComCiclos {
  const criadoEm = `2026-08-0${id}T12:00:00.000Z`;
  const provisionamento = { id: `p${id}`, nome: `Plano ${id}`, criadoEm };
  const ciclo = {
    id,
    provisionamentoId: provisionamento.id,
    nome: `Ciclo ${id}`,
    valorAlvoCentavos,
    dataAlvo,
    recorrente: false,
    criadoEm,
  };
  return { ...provisionamento, ciclos: [ciclo] };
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
    expect(entrada.map(({ id }) => id)).toEqual(['p3', 'p2', 'p1']);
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

  it('com dois ciclos no mesmo plano, a próxima conta é o que ainda não venceu', () => {
    const ipva = plano('1', '2027-01-05');
    ipva.ciclos.push({ ...ipva.ciclos[0]!, id: '2', dataAlvo: '2028-01-05' });

    const { planos, proxima } = resumirPlanos([ipva], '2027-01-10');

    expect(planos.map(({ id }) => id)).toEqual(['1', '2']);
    expect(proxima).toMatchObject({ id: '2', nome: 'Plano 1' });
  });

  it('soma também os planos com data passada', () => {
    const itens = [plano('1', '2020-01-01', 150), plano('2', '2027-01-15', 50)];

    expect(resumirPlanos(itens, '2027-01-10').totalCentavos).toBe(200);
  });
});
