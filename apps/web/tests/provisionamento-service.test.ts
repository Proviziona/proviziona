import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProvisionamentoService } from '../src/application/provisionamento-service';
import { ErroDeValidacao } from '../src/domain/provisionamento';
import { RepositoryEmMemoria, sequenciaDeIds } from './repository-em-memoria';

const entrada = {
  nome: '  Seguro ',
  valorAlvoCentavos: 90_000,
  dataAlvo: '2026-12-01',
};

describe('ProvisionamentoService', () => {
  let repository: RepositoryEmMemoria;
  let service: ProvisionamentoService;

  beforeEach(() => {
    repository = new RepositoryEmMemoria();
    service = new ProvisionamentoService(repository, {
      gerarId: sequenciaDeIds(),
      agora: () => new Date('2026-08-02T15:30:00.000Z'),
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('cria o provisionamento e o primeiro ciclo juntos, sem acessar a rede', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const salvar = vi.spyOn(repository, 'salvar');

    const criado = await service.criar(entrada);

    expect(criado).toEqual({
      id: expect.any(String),
      nome: 'Seguro',
      criadoEm: '2026-08-02T15:30:00.000Z',
      ciclos: [
        {
          id: expect.any(String),
          provisionamentoId: criado.id,
          nome: 'Seguro',
          valorAlvoCentavos: 90_000,
          dataAlvo: '2026-12-01',
          recorrente: false,
          criadoEm: '2026-08-02T15:30:00.000Z',
        },
      ],
    });
    expect(criado.ciclos[0]?.id).not.toBe(criado.id);
    // Uma só chamada, para que o repositório grave os dois ou nenhum.
    expect(salvar).toHaveBeenCalledTimes(1);
    expect(repository.itens).toEqual([criado]);
    await expect(service.listar()).resolves.toEqual([criado]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    { nome: ' ' },
    { valorAlvoCentavos: 0 },
    { dataAlvo: '2027-02-30' },
  ])('não grava nada com %o', async (invalido) => {
    const salvar = vi.spyOn(repository, 'salvar');

    await expect(service.criar({ ...entrada, ...invalido })).rejects.toThrow(
      ErroDeValidacao,
    );

    expect(salvar).not.toHaveBeenCalled();
  });
});
