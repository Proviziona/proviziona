<script setup lang="ts">
import type { ProvisionamentoComCiclos } from '../domain/ciclo';

defineProps<{ itens: ProvisionamentoComCiclos[] | undefined }>();

const formatadorMoeda = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

const formatadorData = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' });

function formatarData(data: string): string {
  return formatadorData.format(new Date(`${data}T00:00:00Z`));
}
</script>

<template>
  <section aria-labelledby="lista-titulo">
    <div class="titulo-lista">
      <h2 id="lista-titulo">Seus provisionamentos</h2>
      <span class="selo-offline">Disponível offline</span>
    </div>
    <div id="lista-provisionamentos">
      <p v-if="itens?.length === 0" class="vazio">
        Você ainda não criou nenhum provisionamento.
      </p>
      <ul v-else-if="itens" class="lista">
        <li v-for="item in itens" :key="item.id" class="provisionamento">
          <div
            v-for="(ciclo, indice) in item.ciclos"
            :key="ciclo.id"
            class="ciclo"
          >
            <div>
              <strong v-if="indice === 0">{{ item.nome }}</strong>
              <span>Até {{ formatarData(ciclo.dataAlvo) }}</span>
            </div>
            <b>{{ formatadorMoeda.format(ciclo.valorAlvoCentavos / 100) }}</b>
          </div>
        </li>
      </ul>
    </div>
  </section>
</template>
