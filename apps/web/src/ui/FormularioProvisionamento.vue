<script setup lang="ts">
import { nextTick, ref } from 'vue';
import type { ProvisionamentoService } from '../application/provisionamento-service';
import {
  converterValorParaCentavos,
  ErroDeValidacao,
} from '../domain/provisionamento';

const props = defineProps<{
  service: ProvisionamentoService;
  atualizarLista: () => Promise<void>;
}>();

const nome = ref('');
const valor = ref('');
const dataAlvo = ref('');
const mensagem = ref('');

async function enviar(): Promise<void> {
  // Limpa a mensagem na tela antes de repeti-la, para que seja anunciada de novo.
  mensagem.value = '';
  await nextTick();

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
          v-model="nome"
          name="nome"
          required
          maxlength="80"
          placeholder="Ex.: IPVA"
        />
      </label>
      <div class="campos-linha">
        <label>
          Valor alvo
          <input
            v-model="valor"
            name="valor"
            required
            inputmode="decimal"
            placeholder="0,00"
          />
        </label>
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
