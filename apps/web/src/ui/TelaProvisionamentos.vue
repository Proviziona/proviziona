<script setup lang="ts">
import { shallowRef } from 'vue';
import type { ProvisionamentoService } from '../application/provisionamento-service';
import type { Provisionamento } from '../domain/provisionamento';
import FormularioProvisionamento from './FormularioProvisionamento.vue';
import ListaProvisionamentos from './ListaProvisionamentos.vue';

const props = defineProps<{ service: ProvisionamentoService }>();

// Fica indefinido até a primeira leitura, para não mostrar a lista como vazia.
const itens = shallowRef<Provisionamento[]>();

async function atualizarLista(): Promise<void> {
  itens.value = await props.service.listar();
}

defineExpose({ atualizarLista });
</script>

<template>
  <main class="container">
    <header class="cabecalho">
      <p class="marca">Proviziona</p>
      <h1>Planeje hoje. Respire amanhã.</h1>
      <p>Seus provisionamentos ficam salvos neste dispositivo.</p>
    </header>

    <FormularioProvisionamento
      :service="service"
      :atualizar-lista="atualizarLista"
    />
    <ListaProvisionamentos :itens="itens" />
  </main>
</template>
