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

const HOJE = '2027-01-10';

describe('resumo dos planos', () => {
  it('sem planos, não tem próxima conta e soma zero', () => {
    expect(resumirPlanos([], '2027-01-10')).toEqual({
      planos: [],
      incompletos: [],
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

  it.each([
    { problema: 'sem data', dados: { dataAlvo: undefined } },
    { problema: 'com data que não existe', dados: { dataAlvo: '2027-02-30' } },
    { problema: 'com data em lista', dados: { dataAlvo: ['2027-01-12'] } },
    { problema: 'sem valor', dados: { valorAlvoCentavos: undefined } },
    { problema: 'com valor negativo', dados: { valorAlvoCentavos: -1 } },
    { problema: 'com valor em texto', dados: { valorAlvoCentavos: '100' } },
  ])('separa um plano $problema sem esconder os outros', ({ dados }) => {
    const ruim = plano('2', '2027-01-12');
    Object.assign(ruim.ciclos[0]!, dados);

    const resumo = resumirPlanos([ruim, plano('1', '2027-01-15')], HOJE);

    expect(resumo.planos.map(({ id }) => id)).toEqual(['1']);
    expect(resumo.proxima?.id).toBe('1');
    expect(resumo.totalCentavos).toBe(100);
    expect(resumo.incompletos).toEqual(['Plano 2']);
  });

  it('mantém na lista o ciclo completo de um plano que também tem um incompleto', () => {
    const misto = plano('1', '2027-01-15');
    misto.ciclos.push({ ...misto.ciclos[0]!, id: '2', dataAlvo: '' });

    const { planos, incompletos } = resumirPlanos([misto], HOJE);

    expect(planos.map(({ id }) => id)).toEqual(['1']);
    expect(incompletos).toEqual(['Plano 1']);
  });

  it.each([undefined, ' '])('identifica um plano com o nome %j', (nome) => {
    const semNome = [plano('1', '2027-01-15'), plano('2', '')];
    for (const item of semNome) Object.assign(item, { nome });

    const { planos, incompletos } = resumirPlanos(semNome, HOJE);

    expect(planos.map((ciclo) => ciclo.nome)).toEqual(['Plano sem nome']);
    expect(incompletos).toEqual(['Plano sem nome']);
  });

  it('avisa uma vez de um plano sem ciclo ou com vários ciclos incompletos', () => {
    const semCiclo = { ...plano('1', '2027-01-15'), ciclos: [] };
    const varios = plano('2', '');
    varios.ciclos.push({ ...varios.ciclos[0]!, id: '3' });

    expect(resumirPlanos([semCiclo, varios], HOJE).incompletos).toEqual([
      'Plano 1',
      'Plano 2',
    ]);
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
