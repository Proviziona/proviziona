import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Ciclo } from '../src/domain/ciclo';
import type { Provisionamento } from '../src/domain/provisionamento';
import { IndexedDbProvisionamentoRepository } from '../src/infra/indexed-db-provisionamento-repository';

const BANCO = 'proviziona-local';

const concluir = <T>(requisicao: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    requisicao.onsuccess = () => resolve(requisicao.result);
    requisicao.onerror = () => reject(requisicao.error);
  });

const excluirBanco = () => concluir(indexedDB.deleteDatabase(BANCO));

/** Lê o banco direto, sem o repositório e sem mudar a versão. */
async function lerBanco() {
  const banco = await concluir(indexedDB.open(BANCO));
  const stores: Record<string, unknown[]> = {};
  for (const nome of banco.objectStoreNames) {
    stores[nome] = await concluir(
      banco.transaction(nome).objectStore(nome).getAll(),
    );
  }
  banco.close();
  return { versao: banco.version, stores };
}

const ipva: Provisionamento = {
  id: '1',
  nome: 'IPVA',
  criadoEm: '2026-08-01T10:00:00.000Z',
};
const ipva2027: Ciclo = {
  id: 'ciclo-1',
  provisionamentoId: '1',
  nome: 'IPVA 2027',
  valorAlvoCentavos: 100_000,
  dataAlvo: '2027-01-01',
  recorrente: false,
  criadoEm: '2026-08-01T10:00:00.000Z',
};
const ipva2028: Ciclo = {
  ...ipva2027,
  id: 'ciclo-2',
  nome: 'IPVA 2028',
  valorAlvoCentavos: 110_000,
  dataAlvo: '2028-01-01',
  recorrente: true,
};
const seguro: Provisionamento = {
  id: '2',
  nome: 'Seguro',
  criadoEm: '2026-08-02T10:00:00.000Z',
};
const seguro2027: Ciclo = {
  ...ipva2027,
  id: 'ciclo-3',
  provisionamentoId: '2',
  nome: 'Seguro',
  valorAlvoCentavos: 80_000,
  dataAlvo: '2027-02-01',
};

describe('IndexedDbProvisionamentoRepository', () => {
  let repository: IndexedDbProvisionamentoRepository;

  beforeEach(async () => {
    await excluirBanco();
    repository = new IndexedDbProvisionamentoRepository();
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await excluirBanco();
  });

  it('mantém os provisionamentos no dispositivo e lista os mais recentes primeiro', async () => {
    await repository.salvar(ipva, ipva2027);
    await repository.salvar(seguro, seguro2027);

    await expect(repository.listar()).resolves.toEqual([
      { ...seguro, ciclos: [seguro2027] },
      { ...ipva, ciclos: [ipva2027] },
    ]);
  });

  it('atualiza um registro com o mesmo identificador', async () => {
    await repository.salvar(ipva, ipva2027);
    await repository.salvar(
      { ...ipva, nome: 'Imposto do carro' },
      { ...ipva2027, valorAlvoCentavos: 120_000 },
    );

    await expect(repository.listar()).resolves.toEqual([
      {
        ...ipva,
        nome: 'Imposto do carro',
        ciclos: [{ ...ipva2027, valorAlvoCentavos: 120_000 }],
      },
    ]);
  });

  it('guarda mais de um ciclo aberto no mesmo provisionamento', async () => {
    await repository.salvar(ipva, ipva2027);
    await repository.salvar(seguro, seguro2027);
    await repository.salvar(ipva, ipva2028);

    const itens = await repository.listar();

    expect(itens.map(({ id }) => id)).toEqual(['2', '1']);
    expect(itens[0]?.ciclos).toEqual([seguro2027]);
    expect(itens[1]?.ciclos).toHaveLength(2);
    expect(itens[1]?.ciclos).toEqual(
      expect.arrayContaining([ipva2027, ipva2028]),
    );
  });

  it('lista tudo mesmo com registros sem data', async () => {
    const semData = { ...ipva2027, dataAlvo: undefined } as unknown as Ciclo;
    const semRegistro = {
      ...seguro,
      criadoEm: undefined,
    } as unknown as Provisionamento;
    await repository.salvar(ipva, semData);
    await repository.salvar(ipva, ipva2028);
    await repository.salvar(semRegistro, seguro2027);

    const itens = await repository.listar();

    expect(itens).toHaveLength(2);
    expect(itens.flatMap(({ ciclos }) => ciclos)).toHaveLength(3);
  });

  it('lista os ciclos por data-alvo', async () => {
    // O banco lê por ID; por isso, o ID também está fora da ordem das datas.
    const ultimo = { ...ipva2028, id: 'ciclo-0' };
    await repository.salvar(ipva, ultimo);
    await repository.salvar(ipva, ipva2027);

    const [item] = await repository.listar();

    expect(item?.ciclos).toEqual([ipva2027, ultimo]);
  });

  // Um registro sem ID é recusado pelo banco.
  it.each([
    {
      recusado: 'ciclo',
      provisionamento: ipva,
      ciclo: { ...ipva2027, id: undefined as unknown as string },
    },
    {
      recusado: 'provisionamento',
      provisionamento: { ...ipva, id: undefined as unknown as string },
      ciclo: ipva2027,
    },
  ])(
    'não grava nada se o $recusado for recusado',
    async ({ provisionamento, ciclo }) => {
      await repository.salvar(seguro, seguro2027);
      const antes = await lerBanco();

      await expect(repository.salvar(provisionamento, ciclo)).rejects.toThrow();

      expect(await lerBanco()).toEqual(antes);
      await expect(repository.listar()).resolves.toEqual([
        { ...seguro, ciclos: [seguro2027] },
      ]);
    },
  );
});

describe('migração do banco da versão 1', () => {
  // Registros no formato gravado pela versão 1, na ordem da chave.
  const antigos = [
    {
      id: '0b1c6a52-6f0e-4c3e-9a57-0d8b8f3f1a01',
      nome: 'IPVA',
      valorAlvoCentavos: 150_000,
      dataAlvo: '2027-01-15',
      criadoEm: '2026-08-02T12:00:00.123Z',
    },
    {
      id: '5d2f7c10-3b7a-4e0b-8c55-7a1e2b9c4d02',
      nome: 'Férias <família> & "praia" 🏖️',
      valorAlvoCentavos: Number.MAX_SAFE_INTEGER,
      dataAlvo: '2028-02-29',
      criadoEm: '2026-12-27T02:59:59.999Z',
    },
    {
      id: 'c9e8d7b6-1a2b-4c3d-8e4f-5a6b7c8d9e03',
      nome: 'Vencido',
      valorAlvoCentavos: 1,
      dataAlvo: '2020-01-01',
      criadoEm: '2026-08-01T00:00:00.000Z',
    },
  ];
  const bancoAntigo = { versao: 1, stores: { provisionamentos: antigos } };

  const UUID =
    /^[\da-f]{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/;

  const migrado = ({
    id,
    nome,
    criadoEm,
    ...alvo
  }: (typeof antigos)[number]) => ({
    id,
    nome,
    criadoEm,
    ciclos: [
      {
        id: expect.stringMatching(UUID),
        provisionamentoId: id,
        nome,
        ...alvo,
        recorrente: false,
        criadoEm,
      },
    ],
  });
  const todosMigrados = [antigos[1]!, antigos[0]!, antigos[2]!].map(migrado);

  let repository: IndexedDbProvisionamentoRepository;

  beforeEach(async () => {
    await excluirBanco();
    const requisicao = indexedDB.open(BANCO, 1);
    requisicao.onupgradeneeded = () => {
      const store = requisicao.result.createObjectStore('provisionamentos', {
        keyPath: 'id',
      });
      for (const registro of antigos) store.put(registro);
    };
    (await concluir(requisicao)).close();
    expect(await lerBanco()).toEqual(bancoAntigo);
    repository = new IndexedDbProvisionamentoRepository();
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await excluirBanco();
  });

  it('transforma cada provisionamento em provisionamento e ciclo, sem mudar os dados', async () => {
    const itens = await repository.listar();

    expect(itens).toEqual(todosMigrados);
    const ids = itens.flatMap(({ id, ciclos }) => [
      id,
      ...ciclos.map((ciclo) => ciclo.id),
    ]);
    expect(new Set(ids).size).toBe(6);
  });

  it('tira o valor e a data do provisionamento gravado', async () => {
    await repository.listar();

    const { stores } = await lerBanco();
    expect(stores.provisionamentos).toEqual(
      antigos.map(({ id, nome, criadoEm }) => ({ id, nome, criadoEm })),
    );
  });

  it('migra uma vez só', async () => {
    const primeira = await repository.listar();

    const segunda = await new IndexedDbProvisionamentoRepository().listar();

    expect(primeira).toEqual(todosMigrados);
    expect(segunda).toEqual(primeira);
  });

  it('migra também quando a primeira operação é salvar', async () => {
    const novo = { ...ipva, criadoEm: '2027-01-01T00:00:00.000Z' };

    await repository.salvar(novo, ipva2027);

    await expect(repository.listar()).resolves.toEqual([
      { ...novo, ciclos: [ipva2027] },
      ...todosMigrados,
    ]);
  });

  it.each([1, 3])(
    'se a gravação %i falhar, mantém os dados antigos intactos',
    async (falha) => {
      falharNaGravacao(falha);
      await expect(repository.listar()).rejects.toThrow();
      vi.restoreAllMocks();

      expect(await lerBanco()).toEqual(bancoAntigo);
      // Sem a falha, a próxima abertura migra tudo.
      await expect(repository.listar()).resolves.toEqual(todosMigrados);
    },
  );

  /**
   * Faz a gravação de número `falha` ser recusada pelo banco depois de feita,
   * qualquer que seja o método usado. É uma falha assíncrona, como disco cheio.
   */
  function falharNaGravacao(falha: number): void {
    let gravacoes = 0;
    const { put, add } = IDBObjectStore.prototype;
    const { update } = IDBCursor.prototype;

    const recusar = (store: IDBObjectStore, valor: unknown) => {
      put.call(store, valor);
      return add.call(store, valor);
    };

    for (const [metodo, original] of [
      ['put', put],
      ['add', add],
    ] as const) {
      vi.spyOn(IDBObjectStore.prototype, metodo).mockImplementation(function (
        this: IDBObjectStore,
        valor: unknown,
        chave?: IDBValidKey,
      ) {
        if (++gravacoes === falha) return recusar(this, valor);
        return original.call(this, valor, chave);
      });
    }
    vi.spyOn(IDBCursor.prototype, 'update').mockImplementation(function (
      this: IDBCursor,
      valor: unknown,
    ) {
      if (++gravacoes === falha) {
        return recusar(this.source as IDBObjectStore, valor);
      }
      return update.call(this, valor);
    });
  }
});
