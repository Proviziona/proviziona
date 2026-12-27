import { createApp, nextTick, type App as AppVue } from 'vue';
import type { ProvisionamentoService } from '../application/provisionamento-service';
import App from './App.vue';

const montados = new WeakMap<HTMLElement, AppVue>();

export async function montarApp(
  elemento: HTMLElement,
  service: ProvisionamentoService,
): Promise<void> {
  // O Vue não substitui um app já montado no mesmo elemento.
  montados.get(elemento)?.unmount();

  const app = createApp(App, { service });
  montados.set(elemento, app);
  const raiz = app.mount(elemento) as InstanceType<typeof App>;

  await raiz.abrir();
  await nextTick();
}
