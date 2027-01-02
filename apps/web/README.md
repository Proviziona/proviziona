# Aplicativo

Aplicativo web local e offline do Proviziona. O cadastro e a consulta de
provisionamentos usam apenas o armazenamento do próprio dispositivo; nenhuma
conexão com o servidor é necessária.

## Modelo de acesso

O aplicativo local é gratuito e completo. Conta, sincronização e uso em
múltiplos dispositivos são opcionais: dependem de um plano pago na nuvem oficial
e são gratuitos no self-host. Os níveis e limites dos planos ainda serão
definidos.

Ao cancelar o plano, o usuário perde somente os serviços de nuvem. Seus dados
locais e todas as funções locais permanecem disponíveis integralmente.

## Desenvolvimento

Para rodar as mesmas verificações da CI, na raiz do repositório:

```sh
tools/dev/verificar.sh app
```

São elas: formatação, lint, tipos, testes, build e acessibilidade. O script usa
Docker e não escreve no repositório. Veja os [scripts de desenvolvimento](../../tools/dev/README.md).

Os outros comandos do npm também devem ser executados em container. Para instalar
as dependências:

```sh
docker run --rm -v "${PWD}/apps/web:/app" -w /app node:22-alpine npm ci
```

O projeto instala duas versões do TypeScript: `@typescript/native` é o TypeScript 7
e fornece o comando `tsc`; `typescript` é a versão 6, usada pelo
`typescript-eslint` e pelo `vue-tsc`, que ainda não aceitam a 7 como pacote
principal. Quando os dois aceitarem, basta voltar a uma única dependência `typescript`.

## Telas

As telas são componentes Vue em `src/ui`, em arquivos `.vue` com `<script setup lang="ts">`. O motivo e os limites estão na [arquitetura](../../docs/architecture.md#telas-em-vue).

- `montarApp(elemento, service)`, em `src/ui/app.ts`, continua sendo a entrada: monta as telas no elemento e recebe o serviço pronto.
- `npm run typecheck` e `npm run build` usam o `vue-tsc`, que verifica os tipos também dentro dos `.vue`.
- O lint reprova HTML em string em `src/`, nos `.vue` e em qualquer arquivo JavaScript ou TypeScript: `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `setHTMLUnsafe`, `parseHTMLUnsafe`, `createContextualFragment`, `DOMParser`, `document.write`, `document.writeln`, `srcdoc` e `v-html`. O nome entre colchetes, como em ``elemento[`innerHTML`]``, também é reprovado. Um nome montado durante a execução e um `document` guardado em outra variável não são detectados. Para mostrar um texto, use `{{ }}`, que o Vue já escapa.

### Campo Valor alvo

O campo aceita só números e mostra o valor formatado, sem o `R$`.

| Ação                                                 | Resultado                                            |
| ---------------------------------------------------- | ---------------------------------------------------- |
| Digitar `150000`                                     | `1.500,00`: os centavos entram pela direita          |
| Colar `1500`, `1500,00`, `1.500,00` ou `R$ 1.500,00` | `1.500,00`: o texto colado é lido como valor escrito |
| Digitar letras, mesmo com um trecho selecionado      | O campo não muda, sem aviso                          |
| Colar ou arrastar um texto inválido                  | O campo não muda, e a tela avisa                     |
| Apagar ou corrigir no meio                           | O cursor não pula                                    |
| Apagar tudo                                          | O campo fica vazio                                   |

- No celular, o campo abre o teclado numérico.
- O valor gravado, em centavos, é o mostrado no campo. Um dígito ou um texto colado que faça o valor passar do maior inteiro seguro do JavaScript não altera o campo.
- Colar um valor válido substitui todo o valor do campo e deixa o cursor no fim. Vale o mesmo para texto arrastado e para texto inserido de uma só vez, como a sugestão de alguns teclados de celular.
- Um texto é inválido quando, sem o `R$` do início e os espaços, não é aceito por `converterValorParaCentavos`. Exemplos: `1.50.0`, `-5` e `abc 12`.
- O aviso é "Valor alvo: o texto colado não é um valor válido. Exemplo: 1.500,00.", na área de mensagens do formulário, sem mover o foco. Ele some na próxima edição aceita do campo ou no envio, e é anunciado de novo se outro texto for recusado.
- Alguns teclados compõem o texto antes de confirmar. Nesse caso, a máscara é aplicada quando a composição termina ou no envio, e o valor gravado é sempre o que a máscara mostra. Uma composição cancelada não muda o valor. Se o texto composto for recusado, como uma letra sobre um trecho selecionado ou um valor grande demais, ele continua no campo, e o envio avisa em vez de gravar.
- Não é possível arrastar um trecho de dentro do campo.
- Desfazer com Ctrl+Z não funciona em todos os casos, por causa da máscara.
- Backspace logo depois de um ponto ou vírgula apaga o dígito anterior; Delete logo antes apaga o dígito seguinte.
- Digitar `0` mostra `0,00`. Apagar o último dígito diferente de zero, quando o resto é zero, deixa o campo vazio.
- O domínio continua validando o valor no envio. `converterValorParaCentavos` aceita ponto de milhar bem formado, como `1.500` e `1.500,00`, e recusa o que for ambíguo ou inválido. `0.01` e `10.50` continuam aceitos, com o ponto como decimal.

### Tela inicial

Aparece só no primeiro uso: quando não há nenhum plano e a pessoa ainda não tocou em "Começar" neste dispositivo.

- Apresenta o app e mostra uma ilustração de um plano mensal, identificada como "Exemplo". Os valores são fictícios e não são gravados.
- O botão "Começar" abre o dashboard, com o foco no título, e registra no `localStorage` que a apresentação já foi vista. Nenhum plano é criado.
- Quem reabre o app depois disso vai direto para o dashboard, mesmo sem planos. Se o navegador não permitir o registro, a tela inicial volta a aparecer enquanto não houver planos.
- Recuperar um backup ainda não é possível por aqui. A opção entra depois, com a [#16](https://github.com/Proviziona/proviziona/issues/16) e a [#101](https://github.com/Proviziona/proviziona/issues/101).

### Dashboard

É a tela principal. As telas usam a palavra "plano": cada linha da lista é um ciclo, com o nome do provisionamento.

| Situação              | O que mostra                                                           |
| --------------------- | ---------------------------------------------------------------------- |
| Sem planos            | "Nenhum plano ainda" e o botão "Criar meu primeiro plano"              |
| Com planos            | Próxima conta, total, lista e o botão "Novo plano"                     |
| Só planos incompletos | O aviso com os nomes deles e o botão "Novo plano"                      |
| Falha ao ler os dados | Um aviso de que os planos não puderam ser lidos e o botão "Novo plano" |

- A lista segue a data alvo, da mais próxima para a mais distante. Na mesma data, vale a ordem de criação.
- **Próxima conta:** o primeiro plano com data alvo de hoje em diante, no fuso do dispositivo. Se todas as datas já passaram, o quadro não aparece.
- **Total:** a soma do valor alvo de todos os planos da lista.
- **Dados incompletos:** um ciclo sem valor ou data válidos, como pode vir de um backup alterado, não esconde os outros. Ele fica fora da lista, da próxima conta e do total. O dashboard avisa quais planos têm um ciclo assim ou nenhum ciclo; os ciclos completos do mesmo plano continuam na lista. Nada é apagado.
- **Sem nome:** um plano salvo sem nome aparece como "Plano sem nome".
- O valor a guardar por mês e o progresso entram com a [#8](https://github.com/Proviziona/proviziona/issues/8).

### Novo plano

- Abre pelo dashboard, com o foco no campo Nome.
- "Criar plano" grava e volta ao dashboard, com o foco no título, e "Plano criado." é anunciado a leitores de tela. Se a gravação falhar ou um campo for inválido, a tela continua aberta, com a mensagem e os dados digitados.
- Se o plano for gravado e só a leitura da lista falhar, o dashboard avisa que ele foi salvo e que a lista não pôde ser atualizada.
- "Voltar ao dashboard" não grava nada e descarta o que foi digitado. Durante a gravação, o botão não responde.

O `src/ui/App.vue` decide qual tela mostrar. Cada tela é um componente em `src/ui`: `TelaInicial.vue`, `TelaDashboard.vue` e `TelaNovoPlano.vue`.

## Provisionamentos e ciclos

O provisionamento é o objetivo, como IPVA. O ciclo é uma ocorrência dele, com valor-alvo e data-alvo. O modelo está na [arquitetura](../../docs/architecture.md#modelo-de-domínio).

- O cadastro continua com Nome, Valor alvo e Data alvo. Ele cria o provisionamento e o primeiro ciclo juntos; se um falhar, nenhum é gravado.
- O primeiro ciclo recebe o nome do provisionamento e não é recorrente.
- No dashboard, cada ciclo é uma linha, com o nome do provisionamento. A próxima conta e o total também contam os ciclos.
- Criar outros ciclos, mudar o nome deles e marcar a recorrência ainda não é possível pela tela. Isso entra com a [#8](https://github.com/Proviziona/proviziona/issues/8).

## Formatação

O Prettier define o formato do código. Para formatar os arquivos, depois de `npm ci`:

```sh
docker run --rm -v "${PWD}/apps/web:/app" -w /app node:22-alpine npm run format
```

Para só verificar, sem alterar nada, use `tools/dev/verificar.sh app`.

- A configuração fica em `.prettierrc.json` e as exclusões, em `.prettierignore`.
- O EditorConfig cuida do básico em qualquer editor, o Prettier do formato e o ESLint da qualidade do código, sem regras de estilo.
- O container monta só `apps/web` e não enxerga o `.editorconfig` da raiz. Por isso, as opções equivalentes ficam explícitas no `.prettierrc.json`. Ao mudar um, mude o outro.
- Na CI, o check `Verificar app` reprova código fora do padrão antes dos testes. A CI nunca formata nem faz commits.

### No VS Code

Abra a raiz do repositório. O VS Code sugere as extensões do projeto: Prettier, ESLint e Vue.

- Ao salvar um arquivo de `apps/web`, o Prettier o formata com o mesmo resultado do comando acima.
- Para isso, execute `npm ci` antes e marque a pasta como confiável no VS Code. A extensão usa o Prettier de `apps/web/node_modules`; sem ele, usa a versão que vem com ela, e o resultado pode ser diferente. Em uma pasta não confiável, os arquivos não são formatados.
- O Prettier não altera arquivos de fora de `apps/web` ao salvar, porque a CI só verifica a formatação de `apps/web`.
- O Git inclui só `settings.json` e `extensions.json` de `.vscode/`. Outros arquivos dessa pasta continuam pessoais.

## Acessibilidade

A CI abre o app em um navegador real e o verifica com o axe, segundo a WCAG 2.2, níveis A e AA. Qualquer violação reprova o check `Verificar app`.

Para executar, use `tools/dev/verificar.sh app`.

- Toda tela ou estado novo precisa de um caso em `a11y/`: vazio, com dados, sucesso, erro e tela estreita.
- Uma exceção deve desativar somente a regra necessária, com a justificativa em comentário no próprio caso.
- A imagem do navegador usa a versão de `@playwright/test` do `package.json`.
- A ferramenta encontra só parte dos problemas. Ordem do foco, uso com teclado, sentido dos textos e leitor de tela precisam de revisão à parte.

## Persistência

> **Vai mudar:** o navegador será somente online, e os dados locais ficarão apenas nos aplicativos de celular e desktop. Veja a [arquitetura](../../docs/architecture.md#onde-os-dados-ficam). O texto abaixo descreve o código atual.

No navegador, os dados ficam no IndexedDB, no banco `proviziona-local`. A
interface de repositório fica separada do domínio para permitir substituir a
implementação sem alterar as regras da aplicação.

Ao abrir um banco da versão anterior, em que o valor e a data ficavam no
provisionamento, o app migra os dados: cada provisionamento mantém o ID e o nome
e ganha um ciclo com o mesmo nome, valor e data, não recorrente. A migração é
feita por inteiro ou não é feita: se falhar, os dados antigos ficam intactos.

Depois da migração, uma versão anterior do app não abre mais o banco. Os dados
continuam intactos, e a versão nova os abre normalmente.

Para a futura distribuição nativa com Capacitor, deve ser criado um adaptador
da mesma interface `ProvisionamentoRepository` usando SQLite. Essa integração
ainda não existe: não há fallback silencioso, sincronização ou simulação de
SQLite nesta versão.
