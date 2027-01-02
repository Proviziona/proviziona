import type { Ciclo, ProvisionamentoComCiclos } from '../domain/ciclo';
import type { Provisionamento } from '../domain/provisionamento';

export interface ProvisionamentoRepository {
  /** Grava o provisionamento e o ciclo juntos, ou nenhum dos dois. */
  salvar(provisionamento: Provisionamento, ciclo: Ciclo): Promise<void>;
  listar(): Promise<ProvisionamentoComCiclos[]>;
}
