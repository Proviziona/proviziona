<script setup lang="ts">
import { ref, shallowRef } from 'vue';
import type { ProvisionamentoService } from '../application/provisionamento-service';
import type { Provisionamento } from '../domain/provisionamento';
import TelaInicial from './TelaInicial.vue';
import TelaProvisionamentos from './TelaProvisionamentos.vue';

const props = defineProps<{ service: ProvisionamentoService }>();

// Fica indefinida até a primeira leitura, que decide qual tela mostrar.
const tela = ref<'inicial' | 'cadastro'>();
const itens = shallowRef<Provisionamento[]>();
const veioDaTelaInicial = ref(false);

async function atualizarLista(): Promise<void> {
  itens.value = await props.service.listar();
}

async function abrir(): Promise<void> {
  try {
    await atualizarLista();
  } finally {
    // Sem conseguir ler os dados, o cadastro continua disponível.
    tela.value = itens.value?.length === 0 ? 'inicial' : 'cadastro';
  }
}

function comecar(): void {
  veioDaTelaInicial.value = true;
  tela.value = 'cadastro';
}

// A tela que sai deixa de ser usada já no toque e continua onde estava,
// enquanto o cadastro abre no topo da página.
function prepararSaida(elemento: Element): void {
  const telaQueSai = elemento as HTMLElement;
  telaQueSai.inert = true;
  telaQueSai.style.top = `${-window.scrollY}px`;
  document.documentElement.scrollTop = 0;
}

defineExpose({ abrir });
</script>

<template>
  <!-- O v-if faz a transição nascer com a primeira tela, que não é animada. -->
  <Transition v-if="tela" name="troca" @before-leave="prepararSaida">
    <TelaInicial v-if="tela === 'inicial'" @comecar="comecar" />
    <TelaProvisionamentos
      v-else
      :service="service"
      :itens="itens"
      :atualizar-lista="atualizarLista"
      :focar-nome="veioDaTelaInicial"
    />
  </Transition>
</template>
