# Arquitetura inicial

Este documento registra a direção do projeto. Ele não congela detalhes que ainda precisam ser testados no MVP.

## Objetivos

- funcionar integralmente offline nos aplicativos de celular e desktop, sem conexão com qualquer servidor;
- manter os dados financeiros acessíveis no dispositivo em que o aplicativo está instalado;
- oferecer o navegador somente para uso online, sem guardar dados financeiros nele;
- oferecer sincronização opt-in, paga na nuvem oficial e gratuita no self-host;
- sincronizar múltiplos dispositivos de forma idempotente quando o recurso estiver habilitado;
- usar a mesma API e o mesmo protocolo na nuvem oficial e no self-host;
- atender celular, desktop e navegador com o mesmo código de aplicativo;
- preservar histórico e autoria das movimentações.

## Componentes

```mermaid
flowchart TD
    A["Aplicativo de celular ou desktop"] --> B["SQLite local"]
    H["Navegador"] -- "Somente online" --> D
    B -. "Opt-in: nuvem paga ou self-host" .-> C["Log de mudanças do dispositivo"]
    C -.-> D["API PHP/Elavora"]
    D --> E["PostgreSQL"]
    F["Assistente de IA"] -. "MCP" .-> D
    G["Open Finance"] -.-> D
```

### Onde os dados ficam

| Versão | Guarda dados no dispositivo | Funciona sem internet |
|---|---|---|
| Celular: Android; iOS no futuro | Sim, em SQLite | Sim |
| Desktop: Windows e Linux | Sim, em SQLite | Sim |
| Navegador | Não | Não |

Decisão de 27/12/2026, registrada na [#138](https://github.com/Proviziona/proviziona/issues/138). Ela substitui o plano de guardar os dados em SQLite no navegador. No navegador, os dados são lidos e gravados pelo servidor, com conta: na nuvem oficial, o uso é pago; no self-host, é grátis.

A primeira versão sai para Android e navegador. O desktop e o iOS vêm depois.

As funções locais descritas neste documento se referem aos aplicativos de celular e desktop.

O código atual de `apps/web` ainda guarda os dados no navegador e será ajustado.

O SQLite atende imediatamente às operações do usuário e é a fonte operacional do aplicativo. Todas as funções locais devem continuar disponíveis sem conta, plano ou conexão com o servidor. A rede não participa do caminho crítico da interface nem é requisito para ler ou alterar os dados locais.

O servidor só participa quando o usuário ativa voluntariamente um recurso que depende dele, na nuvem oficial, com plano pago, ou em um servidor próprio. Na sincronização, ele autentica dispositivos, recebe operações, evita duplicatas e devolve alterações ainda não conhecidas pelo cliente.

### Tecnologias

- **Aplicativo:** um único código web em TypeScript, com telas em Vue, usado no navegador e nas distribuições nativas.
- **Desktop:** Tauri, empacotando esse mesmo código web para Windows e Linux.
- **Celular:** Capacitor, começando pelo Android; o iOS fica para o futuro.
- **Servidor:** PHP com o framework Elavora. A nuvem oficial e o self-host executam a mesma API. Hoje existe só a fundação, que responde em `/health`; veja o [README do servidor](../server/README.md).
- **Banco do servidor:** PostgreSQL, na nuvem oficial e no self-host.
- **Banco do aplicativo:** SQLite local, somente no celular e no desktop.

## Estrutura de pastas

```text
apps/
  web/          Código do aplicativo, base de todas as distribuições
  desktop/      Shell Tauri (previsto; ainda não existe)
server/         API PHP/Elavora, comum à nuvem oficial e ao self-host
infra/
  self-host/    Infraestrutura para executar o servidor por conta própria
docs/           Decisões, arquitetura e roteiro
```

- `apps/` reúne o que roda no dispositivo do usuário; `server/`, o que roda no servidor; `infra/`, como o servidor é distribuído e operado.
- Os shells nativos ficam em pastas próprias de `apps/` e não duplicam telas nem regras de domínio.
- Pastas previstas só são criadas junto com o primeiro código.

Dentro de `apps/web/src`, as dependências apontam para o domínio:

```text
domain/         Entidades e regras, sem dependência de interface, banco ou rede
application/    Casos de uso e contratos de repositório
infra/          Implementações dos contratos, como a persistência local
ui/             Interface do usuário, em componentes Vue
```

### Telas em Vue

As telas são montadas com componentes Vue 3. Decisão de 27/12/2026, registrada na [#147](https://github.com/Proviziona/proviziona/issues/147).

- **Motivo:** dividir as telas em componentes, não montar HTML em string e verificar os tipos também na tela.
- **Limite:** o Vue fica em `ui/`. Domínio, serviço e repositório não dependem dele.
- **Custo:** o JavaScript do app passou de 5,23 KB para 73,90 KB (compactado, de 2,33 KB para 29,10 KB).

## Modelo de acesso

O aplicativo local é gratuito e completo. É pago, na nuvem oficial, somente o que precisa de servidor. O self-host é gratuito.

| Recurso | App local | Nuvem oficial | Self-host |
|---|---|---|---|
| Funções locais | Grátis | Grátis | Grátis |
| Uso pelo navegador | — | Pago | Grátis |
| Sincronização entre dispositivos | — | Pago | Grátis |
| Orçamento compartilhado | — | Pago | Grátis |
| MCP para conectar IA ao orçamento | — | Pago | Grátis |
| Importação via Open Finance | — | Pago | A definir |

A disponibilidade do Open Finance no self-host está em aberto porque depende de credenciais e contratos com terceiros.

O cancelamento do plano encerra os serviços de nuvem, mas não remove, bloqueia nem limita os dados e as funções locais. Os níveis, limites e demais condições dos planos serão definidos futuramente.

## Banco de dados

O servidor usa **PostgreSQL**; MySQL foi a alternativa considerada. O aplicativo continua usando SQLite local. Decisão de 26/12/2026.

Consequências:

- a nuvem oficial e o self-host usam o mesmo banco, com o mesmo schema e as mesmas migrations;
- o servidor se conecta pela extensão [`api-database-postgresql`](https://github.com/Elavora/api-database-postgresql) do Elavora;
- o projeto não mantém compatibilidade com MySQL no servidor;
- os schemas do servidor e do aplicativo são independentes: a troca de dados acontece pelo protocolo de sincronização, não pela estrutura das tabelas;
- mudar de banco depois exigiria reescrever o schema e as migrations e migrar os dados do servidor, sem afetar os dados locais dos usuários.

A versão mínima do PostgreSQL será definida com o schema do servidor.

## Modelo de domínio

### Provisionamento

Representa o objetivo contínuo, como IPVA, assinatura anual ou troca de equipamento. Tem ID, nome e data de criação. O valor-alvo e a data-alvo ficam no ciclo.

### Ciclo

Representa uma ocorrência do objetivo, como `IPVA 2027` ou a renovação anual de uma assinatura.

- Tem ID gerado no cliente, ID do provisionamento, nome, valor-alvo em centavos, data-alvo, indicação de recorrente e data de criação.
- Não tem intervalo de datas: só a data-alvo.
- Um provisionamento pode ter mais de um ciclo aberto ao mesmo tempo.
- A indicação de recorrente só fica registrada. Criar o próximo ciclo é da [#7](https://github.com/Proviziona/proviziona/issues/7), e concluir um ciclo, da [#95](https://github.com/Proviziona/proviziona/issues/95).

Decisões de 26 e 27/12/2026, registradas na [#3](https://github.com/Proviziona/proviziona/issues/3).

### Movimentação

Registra aportes, retiradas, ajustes e consumo do valor provisionado. O saldo é derivado dessas movimentações, não armazenado como a única fonte histórica.

- Tem ID gerado no cliente, ID do ciclo, tipo, valor em centavos, data, autoria local e data de registro. A autoria é obrigatória.
- Um lançamento pode ser editado para corrigir um erro. A versão anterior fica guardada, com o autor e o momento em que foi registrada, para auditoria. A data de registro passa a ser a da edição; a da criação é a da primeira versão guardada.
- O ciclo de um lançamento não muda na edição.
- Nenhuma criação ou edição pode deixar o saldo do ciclo negativo. Vale o saldo de todos os lançamentos do ciclo, sem conferir o saldo em cada data passada.

| Tipo | Quando usar | Valor | Efeito no saldo |
|---|---|---|---|
| Aporte | Guardar dinheiro | Maior que zero | Soma |
| Consumo | Pagar aquilo para que o dinheiro foi guardado | Maior que zero | Subtrai |
| Retirada | Tirar o dinheiro para outra coisa | Maior que zero | Subtrai |
| Ajuste | Acertar o saldo com o valor real | Positivo ou negativo, menos zero | Soma ou subtrai |

Decisões de 27/12/2026, registradas na [#5](https://github.com/Proviziona/proviziona/issues/5).

## Diretrizes de sincronização

- a sincronização deve ser opt-in e permanecer desativada por padrão;
- na nuvem oficial, conta, sincronização e múltiplos dispositivos exigem um plano pago ativo; no self-host, não;
- o cancelamento do plano não pode apagar nem restringir dados ou funções locais;
- indisponibilidade, remoção ou ausência do servidor não pode bloquear funções locais;
- todo registro usa UUID gerado no cliente;
- cada dispositivo mantém um log das próprias mudanças, e o servidor troca esses logs entre os dispositivos;
- CRDT só será adotado se houver conflitos reais que essa abordagem não resolva;
- toda operação enviada deve possuir uma chave idempotente;
- repetir uma requisição não pode duplicar uma movimentação;
- exclusões relevantes devem ser representadas por tombstones ou eventos equivalentes;
- horários ajudam na ordenação, mas não podem ser a única regra de conflito;
- a edição de uma movimentação preserva as versões anteriores, para auditoria;
- o protocolo deve ser versionado antes da primeira versão pública estável.

## Limites de confiança

O banco local é a fonte operacional para a experiência do usuário. O servidor é apenas a fonte compartilhada para os recursos que dependem dele e nunca substitui a capacidade local de operar offline.

Autenticação, permissões de conta e associação de dispositivos pertencem ao servidor. Regras de domínio que possam ser executadas localmente não devem depender da nuvem.

## Decisões ainda abertas

- formato final do log de mudanças;
- política detalhada de resolução de conflitos;
- criptografia adicional de dados sincronizados;
- estratégia de migração do banco local e do protocolo;
- disponibilidade do Open Finance no self-host;
- acesso aos dados de quem usa só o navegador e cancela o plano da nuvem oficial.

Essas decisões devem ser registradas conforme forem implementadas e testadas.
