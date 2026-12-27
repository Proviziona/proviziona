<script setup lang="ts">
import { useTemplateRef, watch } from 'vue';
import {
  aplicarEdicao,
  desfazerEdicao,
  ehTextoInserido,
  formatarColado,
  type ConteudoDoCampo,
} from './mascara-valor';

const valor = defineModel<string>({ required: true });
const emit = defineEmits<{ edicaoAceita: []; colagemRecusada: [] }>();
const entrada = useTemplateRef('entrada');

// O valor do modelo só muda quando o formulário é atualizado. Duas edições
// seguidas precisam do valor que já está no campo.
let atual = valor.value;
watch(valor, (novo) => {
  atual = novo;
});

// Texto em composição, usada por alguns teclados; nulo quando não há nenhuma.
// Alterar o campo no meio dela repete o que já foi digitado. Por isso, a máscara
// só é aplicada no fim.
let emComposicao: string | null = null;

function aoEditar(evento: Event): void {
  // Um evento sem tipo é um preenchimento automático ou por script.
  const { inputType: tipo = '', data = null } = evento as Partial<InputEvent>;
  if (emComposicao !== null) {
    emComposicao = data ?? '';
    return;
  }
  editar(evento.target as HTMLInputElement, tipo, data);
}

function aoTerminarComposicao(evento: CompositionEvent): void {
  // Depois do envio, a composição já foi encerrada.
  if (emComposicao === null) return;
  emComposicao = evento.data;
  encerrarComposicao();
}

/** Aplica a máscara ao texto em composição. Sem texto, ela foi cancelada. */
function encerrarComposicao(): void {
  if (emComposicao === null || !entrada.value) return;
  const texto = emComposicao;
  emComposicao = null;

  if (texto) editar(entrada.value, 'insertCompositionText', texto);
  else mostrar(entrada.value, desfazerEdicao(atual, lerCampo(entrada.value)));
}

defineExpose({ encerrarComposicao });

function lerCampo(campo: HTMLInputElement): ConteudoDoCampo {
  const cursor = campo.selectionStart ?? campo.value.length;
  return { valor: campo.value, cursor };
}

function editar(
  campo: HTMLInputElement,
  tipo: string,
  texto: string | null,
): void {
  const editado = lerCampo(campo);

  if (ehTextoInserido(tipo, texto)) {
    mostrar(campo, desfazerEdicao(atual, editado));
    colar(campo, texto ?? editado.valor);
    return;
  }

  const conteudo = aplicarEdicao(atual, editado, tipo, texto);
  if (conteudo.valor !== atual) emit('edicaoAceita');
  mostrar(campo, conteudo);
}

function aoColar(evento: ClipboardEvent): void {
  colar(
    evento.target as HTMLInputElement,
    evento.clipboardData?.getData('text') ?? '',
  );
}

function aoSoltar(evento: DragEvent): void {
  colar(
    evento.target as HTMLInputElement,
    evento.dataTransfer?.getData('text') ?? '',
  );
}

function colar(campo: HTMLInputElement, texto: string): void {
  const colado = formatarColado(texto);
  if (colado === undefined) {
    emit('colagemRecusada');
    return;
  }
  mostrar(campo, { valor: colado, cursor: colado.length });
  emit('edicaoAceita');
}

// Escreve direto no campo porque o Vue não o atualiza quando o valor não muda,
// como ao digitar uma letra, e para posicionar o cursor.
function mostrar(campo: HTMLInputElement, conteudo: ConteudoDoCampo): void {
  campo.value = conteudo.valor;
  campo.setSelectionRange(conteudo.cursor, conteudo.cursor);
  atual = conteudo.valor;
  valor.value = conteudo.valor;
}
</script>

<template>
  <!-- Arrastar um trecho para fora ou dentro do campo apagaria parte do valor. -->
  <label>
    Valor alvo
    <input
      ref="entrada"
      :value="valor"
      name="valor"
      required
      inputmode="numeric"
      placeholder="0,00"
      @input="aoEditar"
      @compositionstart="emComposicao = ''"
      @compositionend="aoTerminarComposicao"
      @paste.prevent="aoColar"
      @drop.prevent="aoSoltar"
      @dragstart.prevent
    />
  </label>
</template>
