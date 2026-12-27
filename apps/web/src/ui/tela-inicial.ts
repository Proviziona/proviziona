const COLUNAS_DO_EXEMPLO = 10;

/** Mostra a tela do primeiro uso. O plano da ilustração é fictício. */
export function mostrarTelaInicial(
  elemento: HTMLElement,
  aoComecar: () => void,
): void {
  elemento.innerHTML = `
    <main class="inicial">
      <section class="inicial-exemplo" aria-label="Exemplo de plano">
        <p class="inicial-marca">Proviziona</p>
        <div class="inicial-plano">
          <div class="inicial-resumo">
            <div>
              <p class="inicial-legenda">Exemplo: IPVA em janeiro</p>
              <p class="inicial-parcela">R$&nbsp;120 por mês</p>
            </div>
            <p class="inicial-total">R$&nbsp;1.200</p>
          </div>
          <div class="inicial-grafico" role="img" aria-label="Dez colunas crescentes, de março a dezembro: o valor guardado chega a R$&nbsp;1.200">
            ${'<span></span>'.repeat(COLUNAS_DO_EXEMPLO)}
          </div>
          <div class="inicial-meses inicial-legenda" aria-hidden="true"><span>março</span><span>dezembro</span></div>
        </div>
      </section>

      <section class="inicial-convite" aria-labelledby="inicial-titulo">
        <div class="inicial-conteudo">
          <div>
            <h1 id="inicial-titulo" class="inicial-titulo">Planeje hoje.<br />Respire amanhã.</h1>
            <p class="inicial-texto">Aquela conta que chega todo ano, dividida em partes que cabem no seu mês.</p>
          </div>
          <button type="button" class="inicial-botao">Criar meu primeiro plano</button>
          <p class="inicial-nota">Grátis e sem conta. Seus dados ficam só neste aparelho.</p>
        </div>
      </section>
    </main>
  `;

  elemento.querySelector('button')?.addEventListener('click', aoComecar);
}
