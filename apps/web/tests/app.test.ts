import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProvisionamentoService } from '../src/application/provisionamento-service';
import { ApresentacaoLocal } from '../src/infra/apresentacao-local';
import { montarApp as montar } from '../src/ui/app';
import { RepositoryEmMemoria, sequenciaDeIds } from './repository-em-memoria';

const COMECAR = 'Começar';
const PRIMEIRO_PLANO = 'Criar meu primeiro plano';
const NOVO_PLANO = 'Novo plano';
const VOLTAR = 'Voltar ao dashboard';
const SEM_PLANOS = 'Nenhum plano ainda';
const FALHA_DE_LEITURA =
  'Não foi possível ler os planos salvos neste dispositivo.';

describe('interface do aplicativo', () => {
  let raiz: HTMLDivElement;
  let repository: RepositoryEmMemoria;
  let service: ProvisionamentoService;

  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date('2027-01-10T12:00:00'),
    });
    localStorage.clear();
    raiz = document.createElement('div');
    // O foco só funciona com a raiz no documento.
    document.body.append(raiz);
    repository = new RepositoryEmMemoria();
    service = new ProvisionamentoService(repository, {
      gerarId: sequenciaDeIds(),
      agora: () => new Date('2026-08-02T12:00:00.000Z'),
    });
  });

  afterEach(() => {
    raiz.remove();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('no primeiro uso, abre na tela inicial sem acessar a rede', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);

    await montarApp(raiz, service);

    expect(botao(COMECAR)).toBeDefined();
    expect(titulo()).toMatch(/Planeje hoje\.\s*Respire amanhã\./);
    expect(raiz.textContent).toContain('Exemplo');
    expect(cadastro()).toBeNull();
    expect(raiz.textContent).not.toMatch(/backup/i);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('"Começar" abre o dashboard vazio, com o foco no título, e não grava planos', async () => {
    await abrirDashboard();

    expect(botao(COMECAR)).toBeUndefined();
    expect(titulo()).toBe('Dashboard');
    expect(document.activeElement).toBe(obter('h1'));
    expect(raiz.textContent).toContain(SEM_PLANOS);
    expect(botao(NOVO_PLANO)).toBeUndefined();
    expect(repository.itens).toHaveLength(0);
  });

  it('reabrir depois de "Começar" vai direto para o dashboard', async () => {
    await abrirDashboard();

    await montarApp(raiz, service);

    expect(titulo()).toBe('Dashboard');
    expect(raiz.textContent).toContain(SEM_PLANOS);
  });

  it('sem acesso ao localStorage, funciona e volta à tela inicial ao reabrir', async () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('bloqueado');
      },
      setItem: () => {
        throw new Error('bloqueado');
      },
    });

    await abrirDashboard();
    expect(titulo()).toBe('Dashboard');

    await montarApp(raiz, service);
    expect(botao(COMECAR)).toBeDefined();
  });

  it('com planos, abre no dashboard com a próxima conta, o total e a lista por data', async () => {
    await salvarPlano('Seguro', 240_000, '2027-08-10');
    await salvarPlano('Matrícula', 60_000, '2027-01-05');
    await salvarPlano('IPVA', 120_000, '2027-01-15');

    await montarApp(raiz, service);

    expect(titulo()).toBe('Dashboard');
    expect(document.activeElement).toBe(document.body);
    const proxima = obter('.proxima').textContent;
    expect(proxima).toContain('IPVA');
    expect(proxima).toContain('15 de janeiro de 2027');
    expect(proxima).toMatch(/R\$\s1\.200,00/);
    expect(raiz.textContent).toMatch(/Total: R\$\s4\.200,00/);
    expect(planos().map((item) => item.split(/\d/)[0]?.trim())).toEqual([
      'Matrícula',
      'IPVA',
      'Seguro',
    ]);
    expect(botao(PRIMEIRO_PLANO)).toBeUndefined();
  });

  it('mostra cada ciclo na lista, com o nome do provisionamento', async () => {
    const { ciclos, ...ipva } = await service.criar({
      nome: 'IPVA',
      valorAlvoCentavos: 150_000,
      dataAlvo: '2027-01-15',
    });
    await repository.salvar(ipva, {
      ...ciclos[0]!,
      id: 'segundo-ciclo',
      nome: 'IPVA 2028',
      valorAlvoCentavos: 160_000,
      dataAlvo: '2028-01-20',
    });

    await montarApp(raiz, service);

    expect(planos()).toHaveLength(2);
    expect(planos()[0]).toMatch(/^IPVA15 de janeiro de 2027R\$\s1\.500,00$/);
    expect(planos()[1]).toMatch(/^IPVA20 de janeiro de 2028R\$\s1\.600,00$/);
    expect(raiz.textContent).toMatch(/Total: R\$\s3\.100,00/);
  });

  it('avisa de um plano incompleto e mostra os outros', async () => {
    await salvarPlano('Seguro', 240_000, '2027-08-10');
    await salvarPlano('IPVA', 120_000, '2027-01-15');
    Object.assign(repository.itens[0]!.ciclos[0]!, { dataAlvo: undefined });

    await montarApp(raiz, service);

    expect(planos()).toHaveLength(1);
    expect(obter('.aviso').textContent).toContain('Seguro');
    expect(raiz.textContent).not.toContain(SEM_PLANOS);
  });

  it('só com planos incompletos, avisa e não mostra a lista', async () => {
    await salvarPlano('Seguro', 240_000, '2027-08-10');
    repository.itens[0]!.ciclos = [];

    await montarApp(raiz, service);

    expect(obter('.aviso').textContent).toContain('Seguro');
    expect(raiz.querySelector('ul')).toBeNull();
    expect(botao(NOVO_PLANO)).toBeDefined();
  });

  it('com todas as datas passadas, não mostra a próxima conta', async () => {
    await salvarPlano('Matrícula', 60_000, '2027-01-09');

    await montarApp(raiz, service);

    expect(raiz.querySelector('.proxima')).toBeNull();
    expect(planos()).toHaveLength(1);
  });

  it('se a leitura falhar na abertura, avisa e não parece vazio', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(repository, 'listar').mockRejectedValue(new Error('falha'));

    await montarApp(raiz, service);

    expect(titulo()).toBe('Dashboard');
    expect(obter('[role="alert"]').textContent).toBe(FALHA_DE_LEITURA);
    expect(raiz.textContent).not.toContain(SEM_PLANOS);
    expect(botao(NOVO_PLANO)).toBeDefined();
  });

  it('avisa que salvou quando só a leitura da lista falha', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await salvarPlano('Seguro', 240_000, '2027-08-10');
    await montarApp(raiz, service);
    await tocar(NOVO_PLANO);
    vi.spyOn(repository, 'listar').mockRejectedValue(new Error('falha'));
    preencherPlano();

    await enviar();

    expect(repository.itens).toHaveLength(2);
    expect(titulo()).toBe('Dashboard');
    expect(obter('[role="alert"]').textContent).toBe(
      'O plano foi salvo, mas a lista não pôde ser atualizada.',
    );
    expect(planos()).toHaveLength(1);
  });

  it('o novo plano abre com o foco em Nome, e voltar não grava nada', async () => {
    await abrirCadastro();
    expect(titulo()).toBe('Novo plano');
    expect(document.activeElement).toBe(obter('input[name="nome"]'));
    preencherPlano();

    await tocar(VOLTAR);

    expect(titulo()).toBe('Dashboard');
    expect(document.activeElement).toBe(obter('h1'));
    expect(repository.itens).toHaveLength(0);

    await tocar(PRIMEIRO_PLANO);
    expect(obter<HTMLInputElement>('input[name="nome"]').value).toBe('');
  });

  it('cria pelo formulário e volta ao dashboard, com o foco no título', async () => {
    await abrirCadastro();
    preencherPlano('IPVA <2027>', 'abc');

    await enviar();

    expect(repository.itens).toHaveLength(0);
    expect(obter('#mensagem').textContent).toBe(
      'Informe um valor monetário válido. Exemplo: 1.500,00.',
    );
    expect(obter<HTMLInputElement>('input[name="nome"]').value).toBe(
      'IPVA <2027>',
    );

    preencher('input[name="valor"]', '1500,00');
    await enviar();

    expect(repository.itens).toMatchObject([
      { ciclos: [{ valorAlvoCentavos: 150_000 }] },
    ]);
    expect(titulo()).toBe('Dashboard');
    expect(document.activeElement).toBe(obter('h1'));
    expect(planos()[0]).toContain('IPVA <2027>');
    expect(planos()[0]).toMatch(/R\$\s1\.500,00/);
    expect(raiz.innerHTML).not.toContain('<2027>');
  });

  it('grava em centavos o valor mostrado', async () => {
    await abrirCadastro();
    const valor = obter<HTMLInputElement>('input[name="valor"]');
    preencherPlano('IPVA', '');

    digitar(valor, '150000');
    expect(valor.value).toBe('1.500,00');
    await enviar();

    expect(repository.itens).toMatchObject([
      { ciclos: [{ valorAlvoCentavos: 150_000 }] },
    ]);
  });

  it('anuncia a criação do plano, mas não a volta sem criar', async () => {
    await abrirCadastro();
    await tocar(VOLTAR);
    expect(obter('[aria-live]').textContent).toBe('');

    await tocar(PRIMEIRO_PLANO);
    preencherPlano();
    await enviar();
    expect(obter('[aria-live]').textContent).toBe('Plano criado.');

    await tocar(NOVO_PLANO);
    expect(obter('[aria-live]').textContent).toBe('');
  });

  it('não volta ao dashboard durante a gravação', async () => {
    let concluir = (): void => {};
    vi.spyOn(repository, 'salvar').mockReturnValue(
      new Promise((resolve) => (concluir = resolve)),
    );
    await abrirCadastro();
    preencherPlano();
    await enviar();

    await tocar(VOLTAR);
    expect(titulo()).toBe('Novo plano');

    concluir();
    await aguardarMicrotarefas();
    expect(titulo()).toBe('Dashboard');
  });

  it('lê os planos de novo ao voltar, e o aviso antigo some', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(repository, 'listar').mockRejectedValueOnce(new Error('falha'));
    await montarApp(raiz, service);
    await tocar(NOVO_PLANO);

    await tocar(VOLTAR);

    expect(raiz.querySelector('[role="alert"]')).toBeNull();
    expect(raiz.textContent).toContain(SEM_PLANOS);
  });

  it('envio repetido durante a gravação cria um plano só', async () => {
    let concluir = (): void => {};
    const salvar = vi
      .spyOn(repository, 'salvar')
      .mockReturnValue(new Promise((resolve) => (concluir = resolve)));
    await abrirCadastro();
    preencherPlano();

    await enviar();
    await enviar();
    concluir();
    await aguardarMicrotarefas();

    expect(salvar).toHaveBeenCalledTimes(1);
    expect(titulo()).toBe('Dashboard');
  });

  it('limpa e reescreve um erro repetido, para que seja anunciado', async () => {
    await abrirCadastro();
    preencherPlano('IPVA', 'abc');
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
    await abrirCadastro();
    preencherPlano();

    await enviar();

    expect(obter('#mensagem').textContent).toBe(
      'Não foi possível salvar no dispositivo.',
    );
  });

  it('não mostra a lista como vazia antes da primeira leitura', async () => {
    let concluirLeitura = (): void => {};
    vi.spyOn(repository, 'listar').mockReturnValue(
      new Promise((resolve) => {
        concluirLeitura = () => resolve([]);
      }),
    );

    const montagem = montarApp(raiz, service);
    await aguardarMicrotarefas();
    // Sem a leitura, ainda não há como escolher a tela.
    expect(raiz.textContent).toBe('');

    concluirLeitura();
    await montagem;
    expect(botao(COMECAR)).toBeDefined();
  });

  it('editar o valor mantém a mensagem de outro campo', async () => {
    await abrirCadastro();
    preencherPlano(' ');
    await enviar();

    digitar(obter('input[name="valor"]'), '1');
    await aguardarMicrotarefas();

    expect(obter('#mensagem').textContent).toBe('Informe o nome do plano.');
  });

  it('não mostra letras digitadas no valor alvo', async () => {
    await abrirCadastro();
    const valor = obter<HTMLInputElement>('input[name="valor"]');

    digitar(valor, 'a1b5c');

    expect(valor.value).toBe('0,15');
  });

  function montarApp(
    elemento: HTMLElement,
    servico: ProvisionamentoService,
  ): Promise<void> {
    return montar(elemento, servico, new ApresentacaoLocal());
  }

  async function abrirDashboard(): Promise<void> {
    await montarApp(raiz, service);
    await tocar(COMECAR);
  }

  async function abrirCadastro(): Promise<void> {
    await abrirDashboard();
    await tocar(PRIMEIRO_PLANO);
  }

  async function tocar(texto: string): Promise<void> {
    const alvo = botao(texto);
    if (!alvo) throw new Error(`Botão ausente no teste: ${texto}`);
    alvo.click();
    await aguardarMicrotarefas();
  }

  async function salvarPlano(
    nome: string,
    valorAlvoCentavos: number,
    dataAlvo: string,
  ): Promise<void> {
    await service.criar({ nome, valorAlvoCentavos, dataAlvo });
  }

  function preencherPlano(nome = 'IPVA', valor = '1500,00'): void {
    preencher('input[name="nome"]', nome);
    preencher('input[name="valor"]', valor);
    preencher('input[name="dataAlvo"]', '2027-01-15');
  }

  function planos(): string[] {
    return [...raiz.querySelectorAll('li')].map(
      (item) => item.textContent ?? '',
    );
  }

  /** Texto do título da tela, que precisa ser único. */
  function titulo(): string | undefined {
    const titulos = raiz.querySelectorAll('h1');
    expect(titulos).toHaveLength(1);
    return titulos[0]?.textContent?.trim();
  }

  function botao(texto: string): HTMLButtonElement | undefined {
    return [...raiz.querySelectorAll('button')].find(
      (item) => item.textContent?.trim() === texto,
    );
  }

  function cadastro(): Element | null {
    return raiz.querySelector('form');
  }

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
