import type { ProvisionamentoRepository } from '../application/provisionamento-repository';
import type { Ciclo, ProvisionamentoComCiclos } from '../domain/ciclo';
import type { Provisionamento } from '../domain/provisionamento';

const NOME_BANCO = 'proviziona-local';
const VERSAO_BANCO = 2;
const STORE_PROVISIONAMENTOS = 'provisionamentos';
const STORE_CICLOS = 'ciclos';

/** Na versão 1, o valor e a data ficavam no provisionamento. */
type ProvisionamentoV1 = Provisionamento &
  Pick<Ciclo, 'valorAlvoCentavos' | 'dataAlvo'>;

export class IndexedDbProvisionamentoRepository implements ProvisionamentoRepository {
  constructor(private readonly abrirBanco = abrirBancoPadrao) {}

  async salvar(provisionamento: Provisionamento, ciclo: Ciclo): Promise<void> {
    const banco = await this.abrirBanco();

    try {
      await executarTransacao(banco, 'readwrite', (transacao) => {
        transacao.objectStore(STORE_PROVISIONAMENTOS).put(provisionamento);
        transacao.objectStore(STORE_CICLOS).put(ciclo);
      });
    } finally {
      banco.close();
    }
  }

  async listar(): Promise<ProvisionamentoComCiclos[]> {
    const banco = await this.abrirBanco();

    try {
      const leitura = await executarTransacao(
        banco,
        'readonly',
        (transacao) => ({
          provisionamentos: transacao
            .objectStore(STORE_PROVISIONAMENTOS)
            .getAll() as IDBRequest<Provisionamento[]>,
          ciclos: transacao.objectStore(STORE_CICLOS).getAll() as IDBRequest<
            Ciclo[]
          >,
        }),
      );

      return juntarCiclos(
        leitura.provisionamentos.result,
        leitura.ciclos.result,
      );
    } finally {
      banco.close();
    }
  }
}

/**
 * Os provisionamentos mais recentes vêm primeiro; os ciclos, por data-alvo. Um
 * registro sem data, como o de um backup alterado, não impede a leitura.
 */
function juntarCiclos(
  provisionamentos: Provisionamento[],
  ciclos: Ciclo[],
): ProvisionamentoComCiclos[] {
  const itens = new Map(
    provisionamentos
      .sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm)))
      .map((item) => [item.id, { ...item, ciclos: [] as Ciclo[] }]),
  );

  for (const ciclo of ciclos.sort((a, b) =>
    String(a.dataAlvo).localeCompare(String(b.dataAlvo)),
  )) {
    itens.get(ciclo.provisionamentoId)?.ciclos.push(ciclo);
  }

  return [...itens.values()];
}

function abrirBancoPadrao(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const requisicao = indexedDB.open(NOME_BANCO, VERSAO_BANCO);

    requisicao.onupgradeneeded = ({ oldVersion }) => {
      const banco = requisicao.result;

      // Cada etapa leva o banco à versão seguinte, em ordem.
      if (oldVersion < 1) {
        banco.createObjectStore(STORE_PROVISIONAMENTOS, { keyPath: 'id' });
      }
      if (oldVersion < 2) {
        migrarDaVersao1(
          requisicao.transaction!.objectStore(STORE_PROVISIONAMENTOS),
          banco.createObjectStore(STORE_CICLOS, { keyPath: 'id' }),
        );
      }
    };
    requisicao.onsuccess = () => resolve(requisicao.result);
    requisicao.onerror = () =>
      reject(
        requisicao.error ?? new Error('Não foi possível abrir o banco local.'),
      );
  });
}

/**
 * Passa o valor e a data de cada provisionamento para um ciclo. Roda na
 * transação que muda a versão do banco: qualquer falha desfaz tudo.
 */
function migrarDaVersao1(
  provisionamentos: IDBObjectStore,
  ciclos: IDBObjectStore,
): void {
  const leitura = provisionamentos.getAll() as IDBRequest<ProvisionamentoV1[]>;

  leitura.onsuccess = () => {
    for (const antigo of leitura.result) {
      const { valorAlvoCentavos, dataAlvo, ...provisionamento } = antigo;
      const ciclo: Ciclo = {
        id: crypto.randomUUID(),
        provisionamentoId: provisionamento.id,
        nome: provisionamento.nome,
        valorAlvoCentavos,
        dataAlvo,
        recorrente: false,
        criadoEm: provisionamento.criadoEm,
      };

      provisionamentos.put(provisionamento);
      ciclos.put(ciclo);
    }
  };
}

function executarTransacao<T>(
  banco: IDBDatabase,
  modo: IDBTransactionMode,
  executar: (transacao: IDBTransaction) => T,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const transacao = banco.transaction(
      [STORE_PROVISIONAMENTOS, STORE_CICLOS],
      modo,
    );
    transacao.onabort = () =>
      reject(transacao.error ?? new Error('A transação local foi cancelada.'));

    try {
      const resultado = executar(transacao);
      transacao.oncomplete = () => resolve(resultado);
    } catch (erro) {
      // Sem cancelar, o que já foi pedido na transação seria gravado.
      transacao.abort();
      reject(erro);
    }
  });
}
