# Contribuindo com o Proviziona

Obrigado por considerar uma contribuição.

O projeto ainda está em fase inicial. Para evitar trabalho duplicado, abra uma issue antes de mudanças grandes, novas dependências ou alterações de arquitetura.

## Fluxo recomendado

1. Procure uma issue existente ou crie uma descrevendo o problema.
2. Faça um fork e crie uma branch curta e focada.
3. Implemente a mudança com testes quando aplicável.
4. Atualize a documentação afetada.
5. Rode [`tools/dev/verificar.sh`](tools/dev/README.md#verificar), que faz as mesmas verificações da CI. É preciso ter Docker, `flock` e `jq`.
6. Abra um pull request explicando o problema, a solução e como validar.

Commits no formato `tipo: descrição` são recomendados, por exemplo:

```text
feat: add provisioning cycle
fix: prevent duplicate sync movement
docs: explain self-host setup
```

## Critérios básicos

- mantenha cada pull request focado em um único objetivo;
- não inclua segredos, dados pessoais ou arquivos gerados;
- preserve o funcionamento offline e o caminho de self-host;
- evite dependências sem necessidade clara;
- trate as outras pessoas com respeito e discuta ideias, não indivíduos.

## Licença

O projeto é distribuído sob a `AGPL-3.0-or-later`, e as contribuições aceitas são distribuídas sob essa mesma licença.

### Acordo de contribuição (CLA)

Antes do merge da sua primeira contribuição, é necessário aceitar o [Acordo de Licença de Contribuição](CLA.md). Em resumo, e sem substituir o texto do acordo:

- você continua sendo titular do que criou;
- você autoriza Felipe dos Santos Cavalca, titular do projeto, a usar e licenciar a contribuição, inclusive sob outras licenças, como as comerciais;
- você declara que tem o direito de enviar a contribuição.

O aceite é feito uma única vez, pelo [CLA Assistant](https://cla-assistant.io): ele comenta no seu pull request com o link, você entra com a conta do GitHub e confirma. Se o texto do acordo mudar, um novo aceite será pedido. O serviço registra sua conta do GitHub, a data e os dados informados no formulário.

Todas as pessoas com commits no pull request precisam aceitar.
