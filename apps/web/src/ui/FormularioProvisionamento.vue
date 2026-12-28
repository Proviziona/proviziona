<script setup lang="ts">
import { nextTick, onMounted, ref, useTemplateRef } from 'vue';
import type { ProvisionamentoService } from '../application/provisionamento-service';
import {
  converterValorParaCentavos,
  ErroDeValidacao,
} from '../domain/provisionamento';
import CampoValorAlvo from './CampoValorAlvo.vue';

const AVISO_COLAGEM =
  'Valor alvo: o texto colado não é um valor válido. Exemplo: 1.500,00.';

const props = defineProps<{
  service: ProvisionamentoService;
  atualizarLista: () => Promise<void>;
  focarNome: boolean;
}>();

const nome = ref('');
const valor = ref('');
const dataAlvo = ref('');
const mensagem = ref('');
const campoNome = useTemplateRef('campoNome');
const campoValor = useTemplateRef('campoValor');

onMounted(() => {
  if (props.focarNome) campoNome.value?.focus();
});

/** Limpa a mensagem na tela, para que a mesma seja anunciada de novo. */
async function limparMensagem(): Promise<void> {
  mensagem.value = '';
  await nextTick();
}

async function avisarColagemRecusada(): Promise<void> {
  await limparMensagem();
  mensagem.value = AVISO_COLAGEM;
}

function limparAvisoDeColagem(): void {
  if (mensagem.value === AVISO_COLAGEM) mensagem.value = '';
}

async function enviar(): Promise<void> {
  campoValor.value?.encerrarComposicao();
  await limparMensagem();

  try {
    await props.service.criar({
      nome: nome.value,
      valorAlvoCentavos: converterValorParaCentavos(valor.value),
      dataAlvo: dataAlvo.value,
    });
    nome.value = '';
    valor.value = '';
    dataAlvo.value = '';
    mensagem.value = 'Provisionamento criado neste dispositivo.';
    await props.atualizarLista();
  } catch (erro) {
    mensagem.value =
      erro instanceof ErroDeValidacao
        ? erro.message
        : 'Não foi possível salvar no dispositivo.';
  }
}
</script>

<template>
  <section class="painel" aria-labelledby="novo-titulo">
    <h2 id="novo-titulo">Novo provisionamento</h2>
    <form id="form-provisionamento" @submit.prevent="enviar">
      <label>
        Nome
        <input
          ref="campoNome"
          v-model="nome"
          name="nome"
          required
          maxlength="80"
          placeholder="Ex.: IPVA"
        />
      </label>
      <div class="campos-linha">
        <CampoValorAlvo
          ref="campoValor"
          v-model="valor"
          @edicao-aceita="limparAvisoDeColagem"
          @colagem-recusada="avisarColagemRecusada"
        />
        <label>
          Data alvo
          <input v-model="dataAlvo" name="dataAlvo" required type="date" />
        </label>
      </div>
      <p id="mensagem" class="mensagem" role="status">{{ mensagem }}</p>
      <button type="submit">Criar provisionamento</button>
    </form>
  </section>
</template>
