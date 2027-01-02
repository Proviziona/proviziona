# Agentes do Proviziona

Cada papel do desenvolvimento usa um GitHub App próprio. Assim, commits, comentários e revisões mostram quem fez o quê.

Os apps cobrem somente o repositório `Proviziona/proviziona`. A `ScriptPlayerAgent` continua como conta principal.

## Quem faz cada etapa

| Etapa | Papel | App | O que faz |
|---|---|---|---|
| 1 | `docs` | `proviziona-docs` | Documenta o que foi pedido e commita |
| 2 | `testes` | `proviziona-testes` | Cria os testes, confirma que falham e commita |
| 3 | `dev` | `proviziona-dev` | Implementa até os testes passarem, commita e abre o PR |
| 4 | `revisao` | `proviziona-revisao` | Comenta erros e divergências entre código e documentação |
| 4 | `acessibilidade` | `proviziona-acessibilidade` | Comenta o que a verificação automática não avalia, quando há mudança de tela |
| 4 | `seguranca` | `proviziona-seguranca` | Comenta riscos no código e nas dependências |
| 4 | `manutenibilidade` | `proviziona-manutenibilidade` | Comenta o que dificulta manter o código, quando há mudança de código |
| 5 | Felipe | — | Aprova e faz o merge |

- As etapas seguem essa ordem; as quatro revisões da etapa 4 podem ocorrer ao mesmo tempo.
- O papel `manutenibilidade` avalia código repetido que vale reutilizar, abstração sem necessidade, responsabilidades misturadas, nomes confusos, dependência dispensável e código difícil de testar. Só sugere reutilizar quando fizer sentido. Erros e divergências com a documentação continuam com `revisao`.
- Cada papel commita somente a própria etapa. Se uma revisão pedir mudança, quem corrige é o papel responsável pelo arquivo: `docs`, `testes` ou `dev`.
- Se o código não corresponder à documentação, o fluxo volta à etapa 1.
- Commits não levam `Co-Authored-By`. PRs, revisões e comentários não levam "Generated with Claude Code". O autor já aparece pelo app do papel.
- Todo PR leva as labels corretas e o Felipe como revisor.
- Toda issue e todo PR desenvolvidos pelos agentes têm a `ScriptPlayerAgent` como responsável (assignee).
- Toda issue nasce com labels, milestone, Type, Priority e, quando houver, issue pai e bloqueios registrados em Relationships. O PR é ligado à issue em Development.
- Toda issue aberta tem Effort. Start date e Target date ficam só nas issues Todo, In progress e In review: uma issue em Backlog só ganha datas quando sai dele. O ritmo planejado é de duas issues Low ou Medium por dia útil; uma High ocupa dois dias. As datas são previsões: seguem a prioridade e as dependências e mudam quando o plano muda. O roadmap ([#82](https://github.com/Proviziona/proviziona/issues/82)) é permanente e não tem Effort nem datas.
- O status da issue acompanha o trabalho: Backlog para depois, Todo para o que já pode começar, In progress no desenvolvimento, inclusive com o PR em rascunho, e In review quando o Felipe precisa ver algo. Isso vale para um PR pronto e também para um modelo ou uma pergunta sem PR. Se o trabalho voltar para correção, a issue volta para In progress.
- Os agentes comentam, mas não aprovam PRs, não fazem merge e não enviam commits para a `main`.
- A `ScriptPlayerAgent` cuida das issues, dos PRs só de documentação, dos PRs do Dependabot e das mudanças em `.github/workflows`.

As permissões de cada app estão em [`manifestos/`](manifestos). Nenhum app tem acesso a administração, segredos ou workflows.

### Scripts antes de IA

A regra vale para desenvolvimento, testes e análises. O objetivo é ter resultados sempre iguais e gastar menos tokens.

- O que um script consegue fazer ou verificar fica com o script; as verificações rodam de preferência na CI.
- Os agentes ficam com as decisões e o uso das ferramentas: escolher o que fazer, preencher o que é específico da tarefa e avaliar o que exige julgamento.
- A CI verifica vulnerabilidades dos pacotes do app e do servidor e assinaturas dos pacotes npm, e procura segredos. Imagens Docker e actions não são auditadas. O papel `seguranca` não repete isso: avalia se a mudança cria um risco novo.
- Em cada tela do app, a CI também verifica buscas fora do app, zoom, texto ampliado, foco e alto contraste. O papel `acessibilidade` não repete isso: avalia o sentido dos textos e o uso com leitor de tela.
- Os testes são scripts. Um agente pode escrever um teste, mas o resultado vem da execução dele, não da leitura do código.

Os scripts de desenvolvimento ficam em [`tools/dev/`](../dev/README.md): `nova-tarefa.sh` cria a branch e a worktree de uma issue, `commitar.sh` faz o commit de cada papel, `verificar.sh` roda as mesmas verificações da CI, e `abrir-pr.sh` abre o PR com labels, milestone, responsável e revisor e avisa o status que falta pôr na issue. As próximas verificações e os outros scripts estão propostos na [#142](https://github.com/Proviziona/proviziona/issues/142), inclusive os que medem código duplicado, código sem uso, complexidade e dependências entre camadas.

## Criar os apps

É preciso ser dono da organização e ter o Docker em execução. Nada é instalado no computador.

1. Na raiz do repositório, executar:

   ```bash
   tools/agentes/criar-apps.sh
   ```

2. Abrir <http://localhost:8765> no navegador em que a conta dona da organização está conectada.
3. Em cada papel, clicar em **Criar app**. O GitHub abre com o nome preenchido; confirmar em **Create GitHub App**.
4. O navegador volta à página local, e a chave privada é salva automaticamente.
5. Clicar em **Instalar**, escolher a organização Proviziona, marcar **Only select repositories**, selecionar somente `proviziona` e confirmar.
6. Voltar à página local e atualizá-la. O papel deve aparecer como **Pronto**.
7. Repetir para os sete papéis e encerrar o script com `Ctrl+C`.

A página acusa um app instalado em repositórios a mais ou com permissões diferentes das do manifesto. O avatar de cada app pode ser alterado depois, nas configurações dele.

A volta do GitHub para a página local precisa acontecer em até uma hora. Se a chave não for salva, recarregar a página de retorno.

### Criar só o app que falta

Quando surge um papel novo, usar o mesmo script, no mesmo computador em que estão as chaves dos outros apps. A página mostra os apps já configurados como **Pronto** e o novo com o botão **Criar app**. Seguir os passos 3 a 6 só para ele; as chaves e os apps existentes não mudam.

### Se a página local não funcionar

1. Criar o app em **Proviziona > Settings > Developer settings > GitHub Apps > New GitHub App**, com o nome e as permissões do manifesto, **Webhook > Active** desmarcado e **Only on this account**.
2. Em **Private keys**, gerar a chave e movê-la:

   ```bash
   mkdir -p -m 700 ~/.config/proviziona/agentes
   mv ~/Downloads/ARQUIVO.pem ~/.config/proviziona/agentes/PAPEL.pem
   chmod 600 ~/.config/proviziona/agentes/PAPEL.pem
   ```

3. Registrar o App ID e o nome da URL do app em `~/.config/proviziona/agentes/apps.json`:

   ```json
   { "docs": { "id": 123456, "slug": "proviziona-docs" } }
   ```

## Chaves

| Arquivo em `~/.config/proviziona/agentes/` | Conteúdo | Acesso |
|---|---|---|
| `PAPEL.pem` | Chave privada do app | Somente o usuário (`600`) |
| `apps.json` | App ID e nome de cada app; não é segredo | Somente o usuário (`600`) |

- As chaves nunca vão para repositório, issue, log ou chat.
- A chave só gera tokens, que expiram em uma hora e valem só para `proviziona`. Os agentes recebem o token, não a chave.
- Se uma chave vazar, apagá-la em **Private keys** na página do app, gerar outra e substituir o arquivo.
- Para usar outra pasta, definir `PROVIZIONA_AGENTES_DIR`.

## Agir como um papel

```bash
tools/agentes/agente.sh PAPEL COMANDO [ARGUMENTOS]
```

Exemplos, a partir da worktree da tarefa:

```bash
tools/agentes/agente.sh docs git commit -m "docs: descreve o ciclo"
tools/agentes/agente.sh docs git push origin feat/ciclo
tools/agentes/agente.sh dev tools/dev/abrir-pr.sh ISSUE --titulo "feat: adiciona ciclo" --corpo ~/pr.md
tools/agentes/agente.sh acessibilidade gh pr review NUMERO --comment --body-file revisao.md
```

O script gera o token em Docker e define o autor e a credencial somente para o comando executado. O Git global e a conta ativa do `gh` não mudam. Ele recusa aprovação, merge e envio para a `main`; isso evita enganos, mas a barreira real é a proteção da branch.

## Filtrar por papel

- Commits: `git log --author='proviziona-testes'`.
- Pull requests: `author:app/proviziona-dev` na busca do GitHub.
- Comentários e revisões aparecem com o nome e o avatar do app.

## CLA

Quando o CLA Assistant for ativado, incluir na lista de dispensados `proviziona-docs[bot]`, `proviziona-testes[bot]` e `proviziona-dev[bot]`, que são os papéis que fazem commits.

## Testes

```bash
tools/dev/verificar.sh agentes
```

O GitHub é simulado nos testes; nenhum app é criado.
