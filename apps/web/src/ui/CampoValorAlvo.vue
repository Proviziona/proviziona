<script setup lang="ts">
import { watch } from 'vue';
import {
  aplicarEdicao,
  desfazerEdicao,
  ehTextoInserido,
  formatarColado,
  type ConteudoDoCampo,
} from './mascara-valor';

const valor = defineModel<string>({ required: true });
const emit = defineEmits<{ edicaoAceita: []; colagemRecusada: [] }>();

// O valor do modelo só muda quando o formulário é atualizado. Duas edições
// seguidas precisam do valor que já está no campo.
let atual = valor.value;
watch(valor, (novo) => {
  atual = novo;
});

// Alterar o campo no meio de uma composição, usada por alguns teclados, repete
// o que já foi digitado. Por isso, a máscara só é aplicada no fim dela.
let compondo = false;

function aoEditar(evento: Event): void {
  if (compondo) return;
  // Um evento sem tipo é um preenchimento automático ou por script.
  const { inputType: tipo = '', data = null } = evento as Partial<InputEvent>;
  editar(evento.target as HTMLInputElement, tipo, data);
}

function aoTerminarComposicao(evento: CompositionEvent): void {
  compondo = false;
  const campo = evento.target as HTMLInputElement;
  editar(campo, 'insertCompositionText', evento.data);
}

function editar(
  campo: HTMLInputElement,
  tipo: string,
  texto: string | null,
): void {
  const cursor = campo.selectionStart ?? campo.value.length;
  const editado = { valor: campo.value, cursor };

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
      :value="valor"
      name="valor"
      required
      inputmode="numeric"
      placeholder="0,00"
      @input="aoEditar"
      @compositionstart="compondo = true"
      @compositionend="aoTerminarComposicao"
      @paste.prevent="aoColar"
      @drop.prevent="aoSoltar"
      @dragstart.prevent
    />
  </label>
</template>
