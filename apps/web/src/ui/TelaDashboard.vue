<script setup lang="ts">
import { computed, onMounted, useTemplateRef } from 'vue';
import type { ProvisionamentoComCiclos } from '../domain/ciclo';
import { resumirPlanos } from '../domain/resumo-dos-planos';
import { formatarData, formatarMoeda, hojeNoDispositivo } from './formatos';

const props = defineProps<{
  itens: ProvisionamentoComCiclos[] | undefined;
  aviso: string;
  focarTitulo: boolean;
}>();
defineEmits<{ novoPlano: [] }>();

const titulo = useTemplateRef('titulo');
const resumo = computed(() =>
  resumirPlanos(props.itens ?? [], hojeNoDispositivo()),
);

onMounted(() => {
  if (props.focarTitulo) titulo.value?.focus();
});
</script>

<template>
  <main class="tela">
    <header class="tela-topo">
      <div>
        <p class="marca">Proviziona</p>
        <h1 ref="titulo" class="tela-titulo" tabindex="-1">Dashboard</h1>
      </div>
      <button
        v-if="itens?.length !== 0"
        type="button"
        class="botao"
        @click="$emit('novoPlano')"
      >
        Novo plano
      </button>
    </header>

    <p v-if="aviso" class="aviso" role="alert">{{ aviso }}</p>

    <p v-if="resumo.incompletos.length" class="aviso">
      Alguns dados destes planos não puderam ser lidos e não entram na lista nem
      no total: {{ resumo.incompletos.join(', ') }}. Nada foi apagado.
    </p>

    <section v-if="itens?.length === 0" class="sem-planos">
      <h2>Nenhum plano ainda</h2>
      <p>
        Comece por uma conta que você já sabe que vai chegar, como o IPVA. O
        plano aparece aqui.
      </p>
      <button type="button" class="botao" @click="$emit('novoPlano')">
        Criar meu primeiro plano
      </button>
    </section>

    <div v-else-if="resumo.planos.length" class="dashboard">
      <section
        v-if="resumo.proxima"
        class="proxima"
        aria-labelledby="proxima-titulo"
      >
        <h2 id="proxima-titulo">Próxima conta</h2>
        <strong class="proxima-nome">{{ resumo.proxima.nome }}</strong>
        <span>{{ formatarData(resumo.proxima.dataAlvo) }}</span>
        <strong class="proxima-valor">{{
          formatarMoeda(resumo.proxima.valorAlvoCentavos)
        }}</strong>
      </section>

      <section class="planos" aria-labelledby="planos-titulo">
        <div class="planos-topo">
          <h2 id="planos-titulo">Seus planos</h2>
          <span>Total: {{ formatarMoeda(resumo.totalCentavos) }}</span>
        </div>
        <ul class="planos-lista">
          <li v-for="plano in resumo.planos" :key="plano.id">
            <span>
              <strong>{{ plano.nome }}</strong>
              <span class="planos-data">{{
                formatarData(plano.dataAlvo)
              }}</span>
            </span>
            <strong class="planos-valor">{{
              formatarMoeda(plano.valorAlvoCentavos)
            }}</strong>
          </li>
        </ul>
      </section>
    </div>
  </main>
</template>
