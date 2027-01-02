import { criarCiclo, type ProvisionamentoComCiclos } from '../domain/ciclo';
import {
  criarProvisionamento,
  type CriarProvisionamentoDependencias,
} from '../domain/provisionamento';
import type { ProvisionamentoRepository } from './provisionamento-repository';

export interface NovoCadastro {
  nome: string;
  valorAlvoCentavos: number;
  dataAlvo: string;
}

const dependenciasPadrao: CriarProvisionamentoDependencias = {
  gerarId: () => crypto.randomUUID(),
  agora: () => new Date(),
};

export class ProvisionamentoService {
  constructor(
    private readonly repository: ProvisionamentoRepository,
    private readonly dependencias = dependenciasPadrao,
  ) {}

  /** Cria o provisionamento e o primeiro ciclo, com o mesmo nome. */
  async criar(entrada: NovoCadastro): Promise<ProvisionamentoComCiclos> {
    const provisionamento = criarProvisionamento(
      { nome: entrada.nome },
      this.dependencias,
    );
    const ciclo = criarCiclo(
      {
        provisionamentoId: provisionamento.id,
        nome: provisionamento.nome,
        valorAlvoCentavos: entrada.valorAlvoCentavos,
        dataAlvo: entrada.dataAlvo,
        recorrente: false,
      },
      this.dependencias,
    );

    await this.repository.salvar(provisionamento, ciclo);
    return { ...provisionamento, ciclos: [ciclo] };
  }

  listar(): Promise<ProvisionamentoComCiclos[]> {
    return this.repository.listar();
  }
}
