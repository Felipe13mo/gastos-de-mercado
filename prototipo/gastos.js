// Leitura do mesmo retrato local usado pelo resumo da tela inicial.
function painelGastos(mes) {
  const d = demo.catalogo;
  const categorias = new Map(d.categorias.map((c) => [c.id, c]));
  const bases = new Map(d.produtosBase.map((b) => [b.id, b]));
  const porCategoria = new Map(),
    porLoja = new Map();
  const data = new Date(mes + "-01T12:00");
  data.setMonth(data.getMonth() + 1);
  const [proximo, ...meses] = Array.from({ length: 7 }, () => {
    const chave =
      String(data.getFullYear()).padStart(4, "0") +
      "-" +
      String(data.getMonth() + 1).padStart(2, "0");
    const nome = data.toLocaleDateString("pt-BR", {
      month: "short",
      year: "numeric",
    });
    data.setMonth(data.getMonth() - 1);
    return { chave, nome, valor: 0, compras: 0 };
  });
  function somar(mapa, id, nome, valor) {
    const grupo = mapa.get(id) || { nome, valor: 0 };
    grupo.valor += valor;
    mapa.set(id, grupo);
  }
  for (const compra of purchases) {
    const periodo = meses.find((m) => compra.date.startsWith(m.chave));
    if (!periodo) continue;
    const valor = total(compra.items);
    periodo.valor += valor;
    periodo.compras++;
    if (periodo !== meses[0]) continue;
    somar(porLoja, compra.store, stores[compra.store], valor);
    for (const item of compra.items) {
      const base = bases.get(d.produtos[item.id].produtoBaseId);
      const cat = categorias.get(base.categoriaId);
      const raiz = categorias.get(cat?.paiId) || cat;
      somar(
        porCategoria,
        raiz?.id,
        raiz?.nome || "Sem classificação",
        total([item]),
      );
    }
  }
  const [atual, anterior] = meses;
  const delta = atual.valor - anterior.valor;
  const percentual = (n) =>
    n.toLocaleString("pt-BR", { style: "percent", maximumFractionDigits: 1 });
  const comparacao = !atual.compras
    ? "Nenhuma compra registrada neste mês."
    : !anterior.compras
      ? "Sem compras registradas em " + anterior.nome + " para comparar."
      : !delta
        ? "Mesmo valor de " + anterior.nome
        : money(Math.abs(delta)) +
          (anterior.valor
            ? " (" + percentual(Math.abs(delta) / anterior.valor) + ")"
            : "") +
          (delta > 0 ? " a mais que em " : " a menos que em ") +
          anterior.nome;
  function barra(valor, max) {
    return (
      '<div class="track"><i style="width:' +
      (100 * valor) / (max || 1) +
      '%"></i></div>'
    );
  }
  function distribuicao(titulo, mapa) {
    if (!mapa.size) return "";
    return (
      section(titulo) +
      panel(
        '<div class="pad">' +
          [...mapa.values()]
            .sort((a, b) => b.valor - a.valor)
            .map(
              (g) =>
                '<div class="split"><b>' +
                esc(g.nome) +
                "</b><span>" +
                money(g.valor) +
                "</span></div>" +
                (atual.valor
                  ? "<small>" +
                    percentual(g.valor / atual.valor) +
                    " do mês</small>"
                  : "") +
                barra(g.valor, atual.valor),
            )
            .join("") +
          "</div>",
      )
    );
  }
  const max = Math.max(...meses.map((m) => m.valor));
  const evolucao = meses
    .map((m) =>
      btn(
        "periodo:" + m.chave,
        '<span class="grow">' +
          esc(m.nome) +
          barra(m.valor, max) +
          "</span><b>" +
          (m.compras ? money(m.valor) : "Sem compras") +
          "</b>",
        "row",
      ),
    )
    .join("");
  modal(
    "Gastos · " + atual.nome,
    '<div class="split">' +
      btn("periodo:" + anterior.chave, "← Anterior", "link") +
      btn("periodo:" + proximo.chave, "Próximo →", "link") +
      "</div>" +
      panel(
        '<div class="pad"><h2>' +
          money(atual.valor) +
          "</h2>" +
          comparacao +
          "</div>",
      ) +
      section("Últimos seis meses") +
      "<small>Toque em um mês para consultar os detalhes.</small>" +
      panel(evolucao) +
      distribuicao("Por categoria", porCategoria) +
      (porCategoria.size
        ? "<small>A classificação atual do catálogo também se aplica às compras anteriores.</small>"
        : "") +
      distribuicao("Por estabelecimento", porLoja),
  );
}
