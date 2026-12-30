# Scripts de desenvolvimento

Executar a partir da raiz do repositório. É preciso ter Docker, Git, `flock` e `jq`; o `abrir-pr.sh` também usa o `gh`. Nada é instalado no computador.

| Código de saída | Significado |
|---|---|
| `0` | Tudo certo |
| `1` | Uma verificação falhou, ou o script recusou ou não conseguiu continuar |
| `2` | Uso errado |

## nova-tarefa

Cria a branch e a worktree de uma issue, põe a issue em In progress e a `ScriptPlayerAgent` como responsável. Executar como `ScriptPlayerAgent`, porque os apps dos papéis não mudam o status.

```bash
tools/dev/nova-tarefa.sh 142 feat/nova-tarefa
tools/dev/nova-tarefa.sh 162 fix/leitura --base feat/ciclos  # parte de um PR ainda aberto
```

- A branch tem o formato `tipo/nome-curto`, com os mesmos tipos do título de PR.
- A worktree parte da versão da base que está no GitHub, sem alterar a pasta principal. Ela fica em `PROVIZIONA_WORKTREES` (caminho completo) ou, sem essa variável, em `worktrees`, ao lado da pasta principal.
- Recusa issue fechada, branch que já existe, aqui ou no GitHub, e pasta que já existe.
- Se só o GitHub falhar no fim, a worktree fica pronta, e o script avisa o que faltou.

## commitar

Faz o commit da etapa de um papel. O papel vem da identidade definida pelo `agente.sh`.

```bash
tools/agentes/agente.sh docs tools/dev/commitar.sh 142 "docs: descreve o ciclo"
tools/agentes/agente.sh testes tools/dev/commitar.sh 142 "test: cobre o ciclo"
tools/agentes/agente.sh dev tools/dev/commitar.sh 142 "feat: adiciona o ciclo"
```

| Papel | Arquivos | Tipos |
|---|---|---|
| `docs` | `*.md` | `docs` |
| `testes` | Pastas `tests` e `a11y`, e arquivos `*.test.*` | `test` |
| `dev` | Os outros | `feat`, `fix`, `refactor`, `chore` e `ci` |

- Entram só os arquivos do papel. Os outros ficam como estão, e o script os lista. Se nenhum for do papel, recusa.
- A mensagem termina com `Refs #N`.
- Na etapa `testes`, roda os testes antes e só faz o commit se eles falharem, porque o código ainda não existe. Para testes que devem passar, como os de um comportamento que já existe, usar `--passam`: o script exige que passem. Se uns devem falhar e outros passar, fazer dois commits. Se os testes não chegarem ao fim, por exemplo com o Docker parado, recusa.
- Os testes em `a11y` rodam só no `verificar.sh`. Quando só eles mudam, o script avisa que não os conferiu.

## verificar

Roda as mesmas verificações da CI. A CI chama este script, para não haver duas listas.

```bash
tools/dev/verificar.sh             # só as partes que mudaram
tools/dev/verificar.sh app agentes # as partes informadas
tools/dev/verificar.sh --tudo      # todas as partes
tools/dev/verificar.sh --testes app # só a instalação e os testes, sem registrar
```

| Parte | Pasta | Verificações |
|---|---|---|
| `segredos` | Todas | Busca de senhas, tokens e chaves com o [gitleaks](https://github.com/gitleaks/gitleaks) |
| `app` | `apps/web` | Vulnerabilidades e assinaturas dos pacotes, formatação, lint, tipos, testes, build e acessibilidade |
| `servidor` | `server` | [`imagem.sh`](../../server/tests/imagem.sh), vulnerabilidades dos pacotes, lint, testes e análise |
| `agentes` | `tools/agentes` | Testes |
| `dev` | `tools/dev` | Testes |

- **Partes que mudaram:** compara com a `origin/main` já baixada e conta o que ainda não foi commitado. Mudança em `tools/dev` ou em `.github/workflows/ci.yml` conta como todas as partes; outros arquivos fora das pastas da tabela contam só para `segredos`. Se nada mudou, avisa e sai com `0`.
- **Saída:** uma linha por etapa, com o resultado e o tempo. A falha mostra só o trecho útil e o caminho do log completo. Na CI, mostra o log completo.
- **Falhas:** uma falha não impede as outras etapas, mas cada etapa, como o `check`, para no primeiro erro. Se a instalação falhar, as etapas que dependem dela não rodam.
- **Repositório:** nada é escrito nele. `node_modules`, `dist` e `vendor` ficam em área temporária, apagada no fim, inclusive com `Ctrl+C`.
- **Computador:** uma execução por vez para cada usuário; a próxima espera a vez, inclusive durante o `imagem.sh`. A trava é o arquivo `${XDG_RUNTIME_DIR:-/tmp}/proviziona-verificar-UID.lock`, em que `UID` é o número do usuário. A prioridade é baixa e o limite é de 3 CPUs; para mudar, definir `VERIFICAR_CPUS`. O limite vale para os contêineres das verificações, não para a construção de imagens nem para o `imagem.sh`. Na CI, não há limite.
- **Rede:** só para baixar imagens e pacotes e para consultar as vulnerabilidades e assinaturas deles. As outras verificações rodam sem rede.
- **Vulnerabilidades:** no app, reprova as de gravidade alta ou crítica; no servidor, todas. Uma vulnerabilidade publicada hoje pode reprovar um PR que não mexeu em pacotes: atualizar o pacote em um PR próprio.
- **Segredos:** a busca é no conteúdo atual dos arquivos, não nos commits antigos. O gitleaks pula imagens, PDFs e arquivos como o `package-lock.json`. O valor encontrado não aparece na saída. Um segredo que já foi enviado precisa ser trocado, mesmo depois de apagado. O comentário `gitleaks:allow` não vale. Um alarme falso é liberado com a impressão digital (`Fingerprint`) dele em `.gitleaksignore`, na raiz.

Quando todas as partes que mudaram passam, o script registra, fora do repositório, o conteúdo verificado. O `abrir-pr.sh` usa esse registro.

## abrir-pr

Abre o PR da branch atual ou atualiza o que já existe.

```bash
tools/agentes/agente.sh dev tools/dev/abrir-pr.sh 142 \
  --titulo "feat: adiciona ciclo" --corpo ~/pr.md --label enhancement
```

O arquivo do `--corpo` fica fora da pasta do projeto. Dentro dela, ele conta como alteração não commitada, e o script recusa.

| Opção | Uso |
|---|---|
| `ISSUE` | Número da issue. Obrigatório |
| `--titulo` | Título no formato `tipo: descrição`. Obrigatório |
| `--corpo` | Arquivo com o texto do PR. Obrigatório |
| `--base` | Branch de destino, para um PR que depende de outro. O padrão é `main`; num PR que já existe, a base só muda com esta opção |
| `--refs` | Liga com `Refs #N`, sem fechar a issue. O padrão é `Closes #N` |
| `--label` | Label a mais. Pode ser repetida |
| `--pronto` | Abre pronto para revisão. O padrão é rascunho |
| `--simular` | Mostra o que faria, sem escrever nada nem rodar o `verificar.sh` |

### O que recusa

- branch `main` ou alteração não commitada;
- título fora do formato. Tipos aceitos: `feat`, `fix`, `docs`, `test`, `refactor`, `chore` e `ci`, com escopo opcional, como `chore(deps): descrição`;
- corpo sem uma das seções do [modelo de PR](../../.github/PULL_REQUEST_TEMPLATE.md) ou com seção vazia;
- corpo com `Generated with` ou `Co-Authored-By`;
- corpo com `Closes #N` da mesma issue junto com `--refs`;
- issue fechada ou inexistente, ou base que não está no GitHub;
- branch com mudança em `.github/workflows` ainda não enviada. O app `dev` não tem essa permissão: a `ScriptPlayerAgent` envia a branch antes. Um merge da `main` não é recusado se a pasta ficar igual à da `origin/main`.

Itens desmarcados no checklist e `Closes` de outra issue são aceitos.

### O que faz

1. Confere se o commit atual passou no `verificar.sh`. Se não houver registro dele, roda o `verificar.sh` e para se algo falhar.
2. Envia a branch e abre o PR. Se já houver um PR aberto da branch, atualiza o título e o texto dele. PRs de fork são ignorados.
3. Acrescenta `Closes #N` ou `Refs #N` ao texto, se faltar.
4. Aplica as labels informadas e as da issue que servem para PR: `bug`, `enhancement`, `documentation`, `security`, `type: infrastructure`, `type: test` e as `area:`. Não remove labels.
5. Aplica a milestone da issue, a `ScriptPlayerAgent` como responsável e o Felipe como revisor.
6. Termina com uma linha que diz o status que falta pôr na issue: In review com o PR pronto, In progress com rascunho. O script não muda o status, porque o app `dev` não tem essa permissão; quem muda é a `ScriptPlayerAgent`.

Executar de novo com a mesma entrada dá o mesmo resultado. Um PR que já está pronto não volta a rascunho. O script nunca mostra tokens.

## Testes

```bash
tools/dev/verificar.sh dev
```

Os testes rodam na imagem de [`tests/Dockerfile`](tests/Dockerfile). O Git é de verdade, em um repositório temporário; só o `gh` e o Docker são simulados. Nenhum PR é aberto.
