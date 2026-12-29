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

const props = defineProps<{ service: ProvisionamentoService }>();
const emit = defineEmits<{ criado: []; voltar: [] }>();

const nome = ref('');
const valor = ref('');
const dataAlvo = ref('');
const mensagem = ref('');
const campoNome = useTemplateRef('campoNome');
const campoValor = useTemplateRef('campoValor');

onMounted(() => {
  campoNome.value?.focus();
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

let enviando = false;

// Sair durante a gravação esconderia o resultado dela.
function voltar(): void {
  if (!enviando) emit('voltar');
}

async function enviar(): Promise<void> {
  // Tocar duas vezes no botão não pode criar dois planos.
  if (enviando) return;
  enviando = true;
  campoValor.value?.encerrarComposicao();
  await limparMensagem();

  try {
    await props.service.criar({
      nome: nome.value,
      valorAlvoCentavos: converterValorParaCentavos(valor.value),
      dataAlvo: dataAlvo.value,
    });
    emit('criado');
  } catch (erro) {
    mensagem.value =
      erro instanceof ErroDeValidacao
        ? erro.message
        : 'Não foi possível salvar no dispositivo.';
    enviando = false;
  }
}
</script>

<template>
  <main class="tela">
    <div class="novo-plano">
      <p class="marca">Proviziona</p>
      <h1 id="novo-plano-titulo" class="tela-titulo">Novo plano</h1>
      <p class="novo-plano-texto">
        Escolha uma conta que você já sabe que vai chegar.
      </p>
      <form
        id="form-provisionamento"
        aria-labelledby="novo-plano-titulo"
        @submit.prevent="enviar"
      >
        <div class="novo-plano-campos">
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
        <div class="novo-plano-acoes">
          <button type="submit" class="botao">Criar plano</button>
          <button type="button" class="botao botao-discreto" @click="voltar">
            Voltar ao dashboard
          </button>
        </div>
      </form>
    </div>
  </main>
</template>
