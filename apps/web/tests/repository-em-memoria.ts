import type { ProvisionamentoRepository } from '../src/application/provisionamento-repository';
import type { Ciclo, ProvisionamentoComCiclos } from '../src/domain/ciclo';
import type { Provisionamento } from '../src/domain/provisionamento';

export class RepositoryEmMemoria implements ProvisionamentoRepository {
  itens: ProvisionamentoComCiclos[] = [];

  async salvar(provisionamento: Provisionamento, ciclo: Ciclo): Promise<void> {
    const salvo = this.itens.find(({ id }) => id === provisionamento.id);
    if (salvo) salvo.ciclos.push(ciclo);
    else this.itens.push({ ...provisionamento, ciclos: [ciclo] });
  }

  async listar(): Promise<ProvisionamentoComCiclos[]> {
    return [...this.itens];
  }
}

/** Gera um ID diferente a cada chamada, como no app. */
export function sequenciaDeIds(): () => string {
  let ultimo = 0;
  return () => `id-${++ultimo}`;
}
