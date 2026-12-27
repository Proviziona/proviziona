import { createApp, nextTick } from 'vue';
import type { ProvisionamentoService } from '../application/provisionamento-service';
import TelaProvisionamentos from './TelaProvisionamentos.vue';

export async function montarApp(
  elemento: HTMLElement,
  service: ProvisionamentoService,
): Promise<void> {
  const tela = createApp(TelaProvisionamentos, { service }).mount(
    elemento,
  ) as InstanceType<typeof TelaProvisionamentos>;

  await tela.atualizarLista();
  await nextTick();
}
