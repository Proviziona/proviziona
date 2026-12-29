<script setup lang="ts">
import { ref, shallowRef } from 'vue';
import type { ProvisionamentoService } from '../application/provisionamento-service';
import type { Provisionamento } from '../domain/provisionamento';
import {
  apresentacaoFoiVista,
  registrarApresentacaoVista,
} from '../infra/apresentacao-vista';
import TelaDashboard from './TelaDashboard.vue';
import TelaInicial from './TelaInicial.vue';
import TelaNovoPlano from './TelaNovoPlano.vue';

const props = defineProps<{ service: ProvisionamentoService }>();

// Fica indefinida até a primeira leitura, que decide qual tela mostrar.
const tela = ref<'inicial' | 'dashboard' | 'novo-plano'>();
const itens = shallowRef<Provisionamento[]>();
const aviso = ref('');
// Ao abrir o app, o foco fica onde o navegador o deixou.
const trocouDeTela = ref(false);
const animar = ref(false);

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
  await lerPlanos('Não foi possível ler os planos salvos neste dispositivo.');
  const primeiroUso = itens.value?.length === 0 && !apresentacaoFoiVista();
  tela.value = primeiroUso ? 'inicial' : 'dashboard';
}

function irPara(destino: 'dashboard' | 'novo-plano'): void {
  trocouDeTela.value = true;
  animar.value = tela.value === 'inicial';
  tela.value = destino;
}

function comecar(): void {
  registrarApresentacaoVista();
  irPara('dashboard');
}

async function aoCriar(): Promise<void> {
  await lerPlanos('O plano foi salvo, mas a lista não pôde ser atualizada.');
  irPara('dashboard');
}

// A tela que sai deixa de ser usada já no toque e continua onde estava,
// enquanto a nova abre no topo da página.
function prepararSaida(elemento: Element): void {
  const telaQueSai = elemento as HTMLElement;
  telaQueSai.inert = true;
  telaQueSai.style.top = `${-window.scrollY}px`;
  document.documentElement.scrollTop = 0;
}

defineExpose({ abrir });
</script>

<template>
  <!-- O v-if faz a transição nascer com a primeira tela, que não é animada. -->
  <Transition
    v-if="tela"
    name="troca"
    :css="animar"
    @before-leave="prepararSaida"
  >
    <TelaInicial v-if="tela === 'inicial'" @comecar="comecar" />
    <TelaDashboard
      v-else-if="tela === 'dashboard'"
      :itens="itens"
      :aviso="aviso"
      :focar-titulo="trocouDeTela"
      @novo-plano="irPara('novo-plano')"
    />
    <TelaNovoPlano
      v-else
      :service="service"
      @criado="aoCriar"
      @voltar="irPara('dashboard')"
    />
  </Transition>
</template>
