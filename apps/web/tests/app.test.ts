import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProvisionamentoRepository } from '../src/application/provisionamento-repository';
import { ProvisionamentoService } from '../src/application/provisionamento-service';
import type { Provisionamento } from '../src/domain/provisionamento';
import { montarApp } from '../src/ui/app';

class RepositoryEmMemoria implements ProvisionamentoRepository {
  itens: Provisionamento[] = [];

  async salvar(provisionamento: Provisionamento): Promise<void> {
    this.itens.push(provisionamento);
  }

  async listar(): Promise<Provisionamento[]> {
    return [...this.itens];
  }
}

describe('interface do aplicativo', () => {
  let raiz: HTMLDivElement;
  let repository: RepositoryEmMemoria;
  let service: ProvisionamentoService;

  beforeEach(() => {
    raiz = document.createElement('div');
    repository = new RepositoryEmMemoria();
    service = new ProvisionamentoService(repository, {
      gerarId: () => 'id-interface',
      agora: () => new Date('2026-08-02T12:00:00.000Z'),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('exibe o estado vazio sem acessar a rede', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);

    await montarApp(raiz, service);

    expect(raiz.textContent).toContain(
      'Você ainda não criou nenhum provisionamento.',
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it('cria e lista um provisionamento pelo formulário', async () => {
    await montarApp(raiz, service);
    preencher('input[name="nome"]', 'IPVA <2027>');
    preencher('input[name="valor"]', 'abc');
    preencher('input[name="dataAlvo"]', '2027-01-15');

    obter<HTMLFormElement>('#form-provisionamento').dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );
    await aguardarMicrotarefas();

    expect(repository.itens).toHaveLength(0);
    expect(raiz.textContent).toContain(
      'Informe um valor monetário válido. Exemplo: 1.500,00.',
    );

    preencher('input[name="valor"]', '1500,00');
    obter<HTMLFormElement>('#form-provisionamento').dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );
    await aguardarMicrotarefas();

    expect(repository.itens).toHaveLength(1);
    expect(raiz.textContent).toContain('IPVA <2027>');
    expect(raiz.innerHTML).not.toContain('<2027>');
    expect(raiz.textContent).toMatch(/R\$\s+1\.500,00/);
    expect(raiz.textContent).toContain('15/01/2027');
    expect(raiz.textContent).toContain(
      'Provisionamento criado neste dispositivo.',
    );
  });

  it('grava em centavos o valor mostrado e limpa o campo', async () => {
    await montarApp(raiz, service);
    const valor = obter<HTMLInputElement>('input[name="valor"]');
    preencher('input[name="nome"]', 'IPVA');
    preencher('input[name="dataAlvo"]', '2027-01-15');

    digitar(valor, '150000');
    expect(valor.value).toBe('1.500,00');

    obter<HTMLFormElement>('#form-provisionamento').dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );
    await aguardarMicrotarefas();

    expect(repository.itens).toMatchObject([{ valorAlvoCentavos: 150_000 }]);
    expect(valor.value).toBe('');
  });

  it('limpa o nome e a data depois de criar', async () => {
    await montarApp(raiz, service);
    preencher('input[name="nome"]', 'IPVA');
    preencher('input[name="valor"]', '1500,00');
    preencher('input[name="dataAlvo"]', '2027-01-15');

    await enviar();

    expect(repository.itens).toHaveLength(1);
    expect(obter<HTMLInputElement>('input[name="nome"]').value).toBe('');
    expect(obter<HTMLInputElement>('input[name="dataAlvo"]').value).toBe('');
  });

  it('limpa e reescreve um erro repetido, para que seja anunciado', async () => {
    await montarApp(raiz, service);
    preencher('input[name="nome"]', 'IPVA');
    preencher('input[name="valor"]', 'abc');
    preencher('input[name="dataAlvo"]', '2027-01-15');
    const erro = 'Informe um valor monetário válido. Exemplo: 1.500,00.';
    await enviar();
    expect(obter('#mensagem').textContent).toBe(erro);

    const textos: string[] = [];
    const observador = new MutationObserver((mudancas) => {
      for (const { addedNodes } of mudancas) {
        textos.push(addedNodes[0]?.textContent ?? '');
      }
    });
    observador.observe(obter('#mensagem'), { childList: true });
    await enviar();
    observador.disconnect();

    expect(textos).toEqual(['', erro]);
  });

  it('avisa quando não consegue salvar', async () => {
    vi.spyOn(repository, 'salvar').mockRejectedValue(new Error('disco cheio'));
    await montarApp(raiz, service);
    preencher('input[name="nome"]', 'IPVA');
    preencher('input[name="valor"]', '1500,00');
    preencher('input[name="dataAlvo"]', '2027-01-15');

    await enviar();

    expect(obter('#mensagem').textContent).toBe(
      'Não foi possível salvar no dispositivo.',
    );
  });

  it('não mostra a lista como vazia antes da primeira leitura', async () => {
    const vazia = 'Você ainda não criou nenhum provisionamento.';
    let concluirLeitura = (): void => {};
    vi.spyOn(repository, 'listar').mockReturnValue(
      new Promise((resolve) => {
        concluirLeitura = () => resolve([]);
      }),
    );

    const montagem = montarApp(raiz, service);
    await aguardarMicrotarefas();
    expect(raiz.textContent).toContain('Seus provisionamentos');
    expect(raiz.textContent).not.toContain(vazia);

    concluirLeitura();
    await montagem;
    expect(raiz.textContent).toContain(vazia);
  });

  it.each([
    { nome: 'IPVA', mensagem: 'Provisionamento criado neste dispositivo.' },
    { nome: ' ', mensagem: 'Informe o nome do provisionamento.' },
  ])('editar o valor mantém a mensagem "$mensagem"', async (caso) => {
    await montarApp(raiz, service);
    preencher('input[name="nome"]', caso.nome);
    preencher('input[name="valor"]', '1500,00');
    preencher('input[name="dataAlvo"]', '2027-01-15');
    await enviar();

    digitar(obter('input[name="valor"]'), '1');
    await aguardarMicrotarefas();

    expect(obter('#mensagem').textContent).toBe(caso.mensagem);
  });

  it('não mostra letras digitadas no valor alvo', async () => {
    await montarApp(raiz, service);
    const valor = obter<HTMLInputElement>('input[name="valor"]');

    digitar(valor, 'a1b5c');

    expect(valor.value).toBe('0,15');
  });

  async function enviar(): Promise<void> {
    obter<HTMLFormElement>('#form-provisionamento').dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );
    await aguardarMicrotarefas();
  }

  function preencher(seletor: string, valor: string): void {
    const campo = obter<HTMLInputElement>(seletor);
    campo.value = valor;
    campo.dispatchEvent(new Event('input', { bubbles: true }));
  }

  // Só acrescenta no fim. Colagem, exclusão e cursor dependem do navegador real
  // e estão em a11y/valor-alvo.a11y.ts.
  function digitar(campo: HTMLInputElement, texto: string): void {
    for (const data of texto) {
      const opcoes = { data, inputType: 'insertText', bubbles: true };
      const permitido = campo.dispatchEvent(
        new InputEvent('beforeinput', { ...opcoes, cancelable: true }),
      );
      if (!permitido) continue;
      campo.value += data;
      campo.dispatchEvent(new InputEvent('input', opcoes));
    }
  }

  function obter<T extends Element>(seletor: string): T {
    const elemento = raiz.querySelector<T>(seletor);
    if (!elemento) throw new Error(`Elemento ausente no teste: ${seletor}`);
    return elemento;
  }
});

async function aguardarMicrotarefas(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}
