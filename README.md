# Proviziona

**Planejamento financeiro local-first para transformar despesas futuras em aportes possíveis hoje.**

> Eu precisava disso.  
> Construí.  
> Você pode usar também.

O Proviziona ajuda a planejar gastos futuros — como impostos, assinaturas, manutenção, viagens ou compras maiores — dividindo cada objetivo em aportes acompanháveis ao longo do tempo.

O projeto está em fase inicial. Este repositório contém a fundação técnica e documental; ainda não há uma versão pronta para uso.

## Princípios

- **Local-first e offline-first:** os aplicativos de celular e desktop devem funcionar normalmente sem internet. O navegador é somente online e não guarda dados. A primeira versão sai para Android e navegador.
- **Dados sob controle do usuário:** exportação e self-host fazem parte do produto.
- **Grátis de verdade:** as funções principais e o uso local não terão limitações artificiais.
- **Uma API, duas opções:** Proviziona Cloud e servidores self-hosted usarão a mesma API; o self-host é gratuito.
- **Nuvem opcional:** a cobrança será pela infraestrutura e pela comodidade, não pelo acesso aos próprios dados.

> **O software é o produto. A nuvem é um serviço.**

> Você paga pela comodidade da nossa nuvem, não para ter acesso aos seus próprios dados.

## Modelo de domínio

O histórico financeiro não será representado apenas por um saldo acumulado:

```text
Provisionamento
└── Ciclo
    ├── Movimentação
    ├── Movimentação
    └── Movimentação
```

Exemplo:

```text
IPVA
├── Ciclo 2026
│   ├── aporte de R$ 100
│   ├── aporte de R$ 150
│   └── aporte de R$ 200
└── Ciclo 2027
```

Essa estrutura preserva histórico, simplifica auditoria e favorece recorrências e sincronização offline.

## Arquitetura planejada

```mermaid
flowchart TD
    A["Aplicativo de celular ou desktop"] --> B["SQLite local"]
    N["Navegador, somente online"] --> D
    B --> C["Mecanismo de sincronização"]
    C --> D["API PHP"]
    D --> E["PostgreSQL do servidor"]
```

- **Aplicativo:** Vue, CSS, TypeScript e Vite, com desktop em Tauri (Windows e Linux) e celular em Capacitor (Android; iOS no futuro) a partir do mesmo código.
- **Persistência local:** SQLite, somente no celular e no desktop.
- **Servidor:** PHP com o [framework Elavora](https://github.com/Elavora) e PostgreSQL.
- **Base da API:** [Elavora API Skeleton](https://github.com/Elavora/api-skeleton).
- **Distribuição futura:** aplicativo local, self-host por Docker Compose e Proviziona Cloud.

Veja [a arquitetura inicial](docs/architecture.md) e [o roteiro do projeto](docs/roadmap.md).

## Estrutura do monorepo

```text
apps/web/           Código do aplicativo
server/             API em PHP/Elavora, comum à nuvem e ao self-host
infra/self-host/    Infraestrutura para self-host
docs/               Decisões, arquitetura e documentação
```

O aplicativo e a fundação do servidor já têm código. `infra/self-host/` ainda é um ponto de partida.

## Contribuições

O projeto está começando, mas contribuições já são bem-vindas. Antes de implementar uma mudança grande, abra uma issue para alinhar a solução.

Na primeira contribuição, é necessário aceitar o [CLA](CLA.md). Leia o [guia de contribuição](CONTRIBUTING.md) e a [política de segurança](SECURITY.md).

## Licença e autoria

Copyright © 2026 [Felipe dos Santos Cavalca](https://github.com/Felipe-Cavalca).

O Proviziona é software livre: você pode redistribuí-lo e modificá-lo sob os termos da GNU Affero General Public License, publicada pela Free Software Foundation, na versão 3 da licença ou, a seu critério, em qualquer versão posterior (`AGPL-3.0-or-later`). O texto completo está em [LICENSE](LICENSE).

O Proviziona é distribuído na expectativa de que seja útil, mas **sem nenhuma garantia**, nem mesmo a garantia implícita de comercialização ou de adequação a uma finalidade específica.

A licença permite uso, estudo, modificação e distribuição, inclusive comercial, desde que suas condições sejam respeitadas — incluindo disponibilizar o código-fonte das modificações cobertas quando o software for oferecido como serviço pela rede.

O projeto foi idealizado e criado por Felipe Cavalca e é mantido por ele com a ajuda de contribuidores. O histórico de commits, pull requests, releases e contribuidores registra a evolução e a autoria do trabalho.
