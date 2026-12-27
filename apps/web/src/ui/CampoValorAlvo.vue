<script setup lang="ts">
import {
  aplicarEdicao,
  formatarColado,
  type ConteudoDoCampo,
} from './mascara-valor';

const valor = defineModel<string>({ required: true });

function aoEditar(evento: Event): void {
  const campo = evento.target as HTMLInputElement;
  const tipo = evento instanceof InputEvent ? evento.inputType : '';
  const cursor = campo.selectionStart ?? campo.value.length;
  mostrar(
    campo,
    aplicarEdicao(valor.value, { valor: campo.value, cursor }, tipo),
  );
}

function aoColar(evento: ClipboardEvent): void {
  const colado = formatarColado(evento.clipboardData?.getData('text') ?? '');
  if (colado === undefined) return;
  mostrar(evento.target as HTMLInputElement, {
    valor: colado,
    cursor: colado.length,
  });
}

// Escreve direto no campo porque o Vue não o atualiza quando o valor não muda,
// como ao digitar uma letra, e para posicionar o cursor.
function mostrar(campo: HTMLInputElement, conteudo: ConteudoDoCampo): void {
  campo.value = conteudo.valor;
  campo.setSelectionRange(conteudo.cursor, conteudo.cursor);
  valor.value = conteudo.valor;
}
</script>

<template>
  <label>
    Valor alvo
    <input
      :value="valor"
      name="valor"
      required
      inputmode="numeric"
      placeholder="0,00"
      @input="aoEditar"
      @paste.prevent="aoColar"
    />
  </label>
</template>
