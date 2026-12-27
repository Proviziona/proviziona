<script setup lang="ts">
import type { ProvisionamentoService } from '../application/provisionamento-service';
import type { ProvisionamentoComCiclos } from '../domain/ciclo';
import FormularioProvisionamento from './FormularioProvisionamento.vue';
import ListaProvisionamentos from './ListaProvisionamentos.vue';

defineProps<{
  service: ProvisionamentoService;
  itens: ProvisionamentoComCiclos[] | undefined;
  atualizarLista: () => Promise<void>;
  focarNome: boolean;
}>();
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
      :focar-nome="focarNome"
    />
    <ListaProvisionamentos :itens="itens" />
  </main>
</template>
