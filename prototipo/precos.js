// Usa a apresentação registrada na compra, sem inferir medidas pelo nome.
function precoProporcional(preco, apresentacao, kit) {
  if (kit) return null;
  const { venda, conteudo } = apresentacao;
  if (venda === "UN" && !conteudo) return null;
  const medida =
    venda === "UN" ? conteudo : { quantidade: "1", unidade: venda };
  const unidade = { G: "kg", KG: "kg", ML: "L", L: "L", UN: "un" }[
    medida.unidade
  ];
  if (!unidade) return null;
  const fator = ["G", "ML"].includes(medida.unidade) ? 1000 : 1;
  return { unidade, valor: (preco * fator) / Number(medida.quantidade) };
}

function abrirPrecos(id) {
  const produtos = demo.catalogo.produtos;
  const produto = produtos[id];
  const todos = history(id);
  const proporcional = (x) =>
    precoProporcional(x.p, x.apresentacao, produtos[x.id].kit);
  const venda = (a) =>
    a.venda === "UN" && a.conteudo
      ? "pacote"
      : a.venda === "L"
        ? "L"
        : a.venda.toLowerCase();
  const rotulo = (p) => money(p.valor) + "/" + p.unidade;
  const referencia = proporcional({ id, p: 0, apresentacao: produto });
  const alternativas = [];
  if (referencia) {
    const vistos = new Set();
    for (const [index, compra] of purchases.entries()) {
      for (const x of compra.items) {
        const p = produtos[x.id];
        if (
          p.produtoBaseId !== produto.produtoBaseId ||
          p.variacaoId !== produto.variacaoId
        )
          continue;
        const valor = proporcional(x);
        const chave = x.id + ":" + compra.store;
        if (valor?.unidade !== referencia.unidade || vistos.has(chave))
          continue;
        vistos.add(chave);
        alternativas.push({
          ...x,
          index,
          store: compra.store,
          date: compra.date,
          valor,
        });
      }
    }
  }
  function atualizar() {
    const loja = $("#filter").value;
    const incluir = (x) => loja === "" || x.store === Number(loja);
    const linhas = todos.filter(incluir);
    const ultimos = new Map();
    for (const x of linhas) if (!ultimos.has(x.store)) ultimos.set(x.store, x);
    const ultimo = linhas[0];
    const anterior = linhas.find((x) => x.index !== ultimo.index);
    const diferenca = anterior ? ultimo.p - anterior.p : null;
    const variacao = !anterior
      ? ""
      : diferenca === 0
        ? "Mesmo preço da compra anterior"
        : money(Math.abs(diferenca)) +
          (diferenca > 0 ? " a mais" : " a menos") +
          " que na compra anterior";
    const resumo = ultimo
      ? panel(
          '<div class="pad"><small>Último preço · ' +
            esc(stores[ultimo.store]) +
            " · " +
            day(ultimo.date) +
            "</small><h2>" +
            money(ultimo.p) +
            "/" +
            esc(venda(ultimo.apresentacao)) +
            "</h2>" +
            variacao +
            "</div>",
        )
      : "<p>Nenhum preço registrado.</p>";
    const porLoja =
      ultimos.size > 1
        ? section("Último preço por loja") +
          panel(
            [...ultimos.values()]
              .sort((a, b) => a.p - b.p)
              .map((x) =>
                row(
                  "detail:" + x.index,
                  stores[x.store],
                  day(x.date),
                  money(x.p),
                ),
              )
              .join(""),
          )
        : "";
    const compativeis = alternativas
      .filter(incluir)
      .sort((a, b) => a.valor.valor - b.valor.valor);
    const medidas = compativeis.length
      ? section("Preço por " + referencia.unidade) +
        "<small>Último registro por produto e loja da mesma base e variação. Confira a marca e a data.</small>" +
        panel(
          compativeis
            .map((x) =>
              row(
                "detail:" + x.index,
                x.historico,
                stores[x.store] +
                  " · " +
                  day(x.date) +
                  " · " +
                  money(x.p) +
                  "/" +
                  venda(x.apresentacao),
                rotulo(x.valor),
              ),
            )
            .join(""),
        )
      : "";
    const max = linhas.reduce((v, x) => Math.max(v, x.p), 0);
    const historico = linhas.length
      ? section("Histórico") +
        panel(
          linhas
            .map((x) =>
              btn(
                "detail:" + x.index,
                '<span class="grow">' +
                  esc(stores[x.store]) +
                  "<small>" +
                  day(x.date) +
                  " · " +
                  esc(x.historico) +
                  '</small><span class="track" style="display:block"><i style="width:' +
                  (100 * x.p) / (max || 1) +
                  '%"></i></span></span><b>' +
                  money(x.p) +
                  "</b>",
                "row",
              ),
            )
            .join(""),
        )
      : "";
    $("#precosDetalhes").innerHTML = resumo + porLoja + medidas + historico;
  }
  modal(
    products[id][0],
    '<select aria-label="Filtrar por loja" id="filter"><option value="">Todas as lojas</option>' +
      stores
        .map(
          (nome, i) => '<option value="' + i + '">' + esc(nome) + "</option>",
        )
        .join("") +
      '</select><div id="precosDetalhes"></div>',
  );
  $("#filter").onchange = atualizar;
  atualizar();
}
