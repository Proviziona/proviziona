import { createApp, nextTick } from 'vue';
import type { ProvisionamentoService } from '../application/provisionamento-service';
import { mostrarTelaInicial } from './tela-inicial';
import TelaProvisionamentos from './TelaProvisionamentos.vue';

export async function montarApp(
  elemento: HTMLElement,
  service: ProvisionamentoService,
): Promise<void> {
  if (await ehPrimeiroUso(service)) {
    mostrarTelaInicial(elemento, () => {
      void montarCadastro(elemento, service);
      elemento.querySelector<HTMLInputElement>('input[name="nome"]')?.focus();
    });
    return;
  }

  await montarCadastro(elemento, service);
}

async function ehPrimeiroUso(
  service: ProvisionamentoService,
): Promise<boolean> {
  try {
    return (await service.listar()).length === 0;
  } catch {
    // Sem conseguir ler os dados, o cadastro continua disponível.
    return false;
  }
}

async function montarCadastro(
  elemento: HTMLElement,
  service: ProvisionamentoService,
): Promise<void> {
  const tela = createApp(TelaProvisionamentos, { service }).mount(
    elemento,
  ) as InstanceType<typeof TelaProvisionamentos>;

  await tela.atualizarLista();
  await nextTick();
}
