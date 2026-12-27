<script setup lang="ts">
import { ref, shallowRef } from 'vue';
import type { ProvisionamentoService } from '../application/provisionamento-service';
import type { ProvisionamentoComCiclos } from '../domain/ciclo';
import TelaInicial from './TelaInicial.vue';
import TelaProvisionamentos from './TelaProvisionamentos.vue';

const props = defineProps<{ service: ProvisionamentoService }>();

// Fica indefinida até a primeira leitura, que decide qual tela mostrar.
const tela = ref<'inicial' | 'cadastro'>();
const itens = shallowRef<ProvisionamentoComCiclos[]>();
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

defineExpose({ abrir });
</script>

<template>
  <TelaInicial v-if="tela === 'inicial'" @comecar="comecar" />
  <TelaProvisionamentos
    v-else-if="tela === 'cadastro'"
    :service="service"
    :itens="itens"
    :atualizar-lista="atualizarLista"
    :focar-nome="veioDaTelaInicial"
  />
</template>
