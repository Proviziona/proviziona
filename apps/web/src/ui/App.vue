<script setup lang="ts">
import { ref, shallowRef } from 'vue';
import type { Apresentacao } from '../application/apresentacao';
import type { ProvisionamentoService } from '../application/provisionamento-service';
import type { ProvisionamentoComCiclos } from '../domain/ciclo';
import TelaDashboard from './TelaDashboard.vue';
import TelaInicial from './TelaInicial.vue';
import TelaNovoPlano from './TelaNovoPlano.vue';

const props = defineProps<{
  service: ProvisionamentoService;
  apresentacao: Apresentacao;
}>();

const FALHA_DE_LEITURA =
  'Não foi possível ler os planos salvos neste dispositivo.';

// Fica indefinida até a primeira leitura, que decide qual tela mostrar.
const tela = ref<'inicial' | 'dashboard' | 'novo-plano'>();
const itens = shallowRef<ProvisionamentoComCiclos[]>();
const aviso = ref('');
const anuncio = ref('');
// Ao abrir o app, o foco fica onde o navegador o deixou.
const trocouDeTela = ref(false);

async function lerPlanos(avisoDeFalha: string): Promise<void> {
  try {
    itens.value = await props.service.listar();
    aviso.value = '';
  } catch (erro) {
    console.error(erro);
    aviso.value = avisoDeFalha;
  }
}

async function abrir(): Promise<void> {
  await lerPlanos(FALHA_DE_LEITURA);
  const primeiroUso =
    itens.value?.length === 0 && !props.apresentacao.foiVista();
  tela.value = primeiroUso ? 'inicial' : 'dashboard';
}

function irPara(destino: 'dashboard' | 'novo-plano'): void {
  trocouDeTela.value = true;
  tela.value = destino;
  anuncio.value = '';
}

function comecar(): void {
  props.apresentacao.registrarVista();
  irPara('dashboard');
}

async function aoCriar(): Promise<void> {
  await lerPlanos('O plano foi salvo, mas a lista não pôde ser atualizada.');
  irPara('dashboard');
  anuncio.value = 'Plano criado.';
}

async function aoVoltar(): Promise<void> {
  await lerPlanos(FALHA_DE_LEITURA);
  irPara('dashboard');
}

defineExpose({ abrir });
</script>

<template>
  <!-- Fica fora das telas: um texto que surge junto com a região não é lido. -->
  <p class="so-leitor" aria-live="polite">{{ anuncio }}</p>
  <TelaInicial v-if="tela === 'inicial'" @comecar="comecar" />
  <TelaDashboard
    v-else-if="tela === 'dashboard'"
    :itens="itens"
    :aviso="aviso"
    :focar-titulo="trocouDeTela"
    @novo-plano="irPara('novo-plano')"
  />
  <TelaNovoPlano
    v-else-if="tela === 'novo-plano'"
    :service="service"
    @criado="aoCriar"
    @voltar="aoVoltar"
  />
</template>
