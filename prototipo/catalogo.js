const catalogoUI = (() => {
  const tipos = {
    produtos: "Produtos",
    produtosBase: "Bases",
    variacoes: "Variações",
    categorias: "Categorias",
  };
  const unidades = { UN: "un", KG: "kg", G: "g", L: "L", ML: "ml" };
  const buscar = (d, t, id) => d[t].find((x) => x.id === id);
  const grupo = (d, c) =>
    [buscar(d, "categorias", c.paiId)?.nome, c.nome]
      .filter(Boolean)
      .join(" › ");
  function apresentacao(a) {
    const conteudo =
      a.conteudo && a.origem !== "legado"
        ? fmt(Number(a.conteudo.quantidade)) +
          " " +
          unidades[a.conteudo.unidade]
        : "";
    return [a.base, a.variacao, a.marca, a.complemento, conteudo]
      .filter(Boolean)
      .join(" · ");
  }
  function nome(d, p) {
    return apresentacao({
      ...p,
      base: buscar(d, "produtosBase", p.produtoBaseId).nome,
      variacao: buscar(d, "variacoes", p.variacaoId)?.nome,
    });
  }
  let tipo = "produtos",
    termo = "";
  function resultados() {
    const d = demo.catalogo;
    const linhas = d[tipo]
      .map((x, i) => {
        let titulo = x.nome,
          sub = "";
        if (tipo === "produtos") {
          titulo = nome(d, x);
          sub =
            products[i][1] +
            " · " +
            unidades[x.venda] +
            (x.ean ? " · " + x.ean : "");
        } else if (tipo === "categorias") {
          titulo = grupo(d, x);
          sub = x.paiId ? "Subcategoria" : "Categoria";
        } else if (tipo === "variacoes")
          sub = buscar(d, "produtosBase", x.produtoBaseId).nome;
        else {
          const c = buscar(d, "categorias", x.categoriaId);
          sub = c ? grupo(d, c) : "Sem classificação";
        }
        return { titulo, sub, id: x.id };
      })
      .filter((x) =>
        norm(termo)
          .split(/\s+/)
          .every((w) => norm(x.titulo + " " + x.sub).includes(w)),
      );
    linhas.sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"));
    return (
      linhas
        .map((x) => row("manage:" + x.id, x.titulo, x.sub, icon("edit")))
        .join("") || '<p class="pad">Nenhum cadastro encontrado.</p>'
    );
  }
  function tela() {
    return `<div class="split"><h1>Catálogo</h1>${btn("manage", icon("plus") + "Novo", "link")}</div>
   ${demo.privado ? btn("review", "Revisar cadastros antigos", "soft") : ""}
   <div class="tabs">${Object.entries(tipos)
     .map(([k, v]) => btn("tab:" + k, v, k === tipo ? "soft" : "link"))
     .join("")}</div>
   <input id="findCatalog" type="search" aria-label="Pesquisar catálogo" placeholder="Pesquisar no catálogo" value="${esc(termo)}">
   <div class="panel" id="catalogRows">${resultados()}</div>`;
  }
  function opcoes(lista, valor) {
    return lista
      .map(
        ([k, v]) =>
          `<option value="${esc(k)}" ${k === valor ? "selected" : ""}>${esc(v)}</option>`,
      )
      .join("");
  }
  const sugestoes = (id, lista) =>
    `<datalist id="${id}">${[...new Set(lista.filter(Boolean))]
      .sort()
      .map((s) => `<option value="${esc(s)}"></option>`)
      .join("")}</datalist>`;
  const opcional = (titulo, k, v = "", attrs = "") =>
    `<label>${titulo}<input name="${k}" value="${esc(v)}" ${attrs}></label>`;
  function voltar() {
    termo = "";
    navigate("catalog");
  }
  function remover(t, id) {
    modal(
      "Excluir cadastro?",
      "<p>A exclusão será bloqueada se houver registros vinculados.</p>" +
        submit("Confirmar exclusão"),
      async () => {
        await demo.gerenciar(t, "excluir", id);
        voltar();
      },
    );
  }
  function auxiliar(id) {
    const d = demo.catalogo,
      x = buscar(d, tipo, id) || {};
    const reservado =
      tipo === "categorias" && x.nome === "Importados" && !x.paiId;
    if (reservado)
      return modal(
        "Importados",
        "<p>Grupo reservado para os produtos criados a partir do cupom.</p>",
      );
    const [destino, campo, titulo] = {
      categorias: ["categorias", "paiId", "Categoria acima"],
      produtosBase: ["categorias", "categoriaId", "Classificação"],
      variacoes: ["produtosBase", "produtoBaseId", "Produto base"],
    }[tipo];
    const lista = d[destino]
      .filter((v) => tipo !== "categorias" || (!v.paiId && v.id !== id))
      .map((v) => [v.id, destino === "categorias" ? grupo(d, v) : v.nome]);
    const exige = tipo === "variacoes";
    modal(
      tipos[tipo],
      field("Nome", "nome", x.nome || "") +
        `<label>${titulo}<select name="alvo" ${exige ? "required" : ""}><option value="">${exige ? "Selecione" : tipo === "categorias" ? "Categoria principal" : "Sem classificação"}</option>${opcoes(lista, x[campo])}</select></label>` +
        submit("Salvar") +
        (id
          ? btn("copyPack:" + id, "Cadastrar outra embalagem", "soft") +
            btn("removeCatalog:" + id, "Excluir", "danger")
          : ""),
      async (f) => {
        const nome = f.nome.trim();
        if (!nome) throw Error("Informe um nome.");
        const alvo = Number(f.alvo) || undefined;
        if (
          d[tipo].some(
            (v) =>
              v.id !== id &&
              norm(v.nome) === norm(nome) &&
              (tipo === "produtosBase" || v[campo] === alvo),
          )
        )
          throw Error("Este nome já existe nesse grupo.");
        const dados = { nome };
        if (id) dados.id = id;
        if (alvo) dados[campo] = alvo;
        await demo.gerenciar(tipo, id ? "atualizar" : "criar", dados);
        voltar();
      },
    );
  }
  function formulario(id, modo = "catalog", texto = "", copiar) {
    const d = demo.catalogo,
      p = buscar(d, "produtos", id) || {};
    if (copiar) {
      const origem = buscar(d, "produtos", copiar);
      Object.assign(p, {
        produtoBaseId: origem.produtoBaseId,
        variacaoId: origem.variacaoId,
        marca: origem.marca,
        complemento: origem.complemento,
        venda: origem.venda,
      });
    }
    const base = buscar(d, "produtosBase", p.produtoBaseId);
    const v = buscar(d, "variacoes", p.variacaoId);
    const usado = d.itensCompra.some((x) => x.produtoId === id);
    const codigos = d.identificacoesFiscais.filter((x) => x.produtoId === id);
    const escolhas = Object.entries(unidades);
    const corpo =
      field(
        "Produto base",
        "name",
        base?.nome || texto,
        'list="bases" autocomplete="off"',
      ) +
      sugestoes(
        "bases",
        d.produtosBase.map((x) => x.nome),
      ) +
      '<small id="classificacao"></small><div id="novaBase">' +
      opcional("Categoria", "categoria", "", "list=grupos") +
      sugestoes(
        "grupos",
        d.categorias.filter((x) => !x.paiId).map((x) => x.nome),
      ) +
      opcional("Subcategoria", "subcategoria", "", "list=subgrupos") +
      '<div id="opSub"></div></div>' +
      opcional("Variação", "variation", v?.nome, 'list="variantes"') +
      '<div id="opVar"></div>' +
      opcional("Marca", "brand", p.marca, 'list="marcas"') +
      sugestoes(
        "marcas",
        d.produtos.map((x) => x.marca),
      ) +
      opcional("Complemento", "extra", p.complemento) +
      `<fieldset ${id ? "disabled" : ""}><legend>Apresentação</legend>
   <label>Vendido por<select name="unit">${opcoes(escolhas, p.venda)}</select></label>
   <div class="pair">${opcional("Conteúdo", "quantidade", p.conteudo?.quantidade.replace(".", ","), 'inputmode="decimal" placeholder="Opcional"')}
   <label>Medida<select name="medida">${opcoes(escolhas, p.conteudo?.unidade || "G")}</select></label></div>
   <label class="row"><input type="checkbox" name="kit" ${p.kit ? "checked" : ""}>Kit de produtos</label></fieldset>` +
      (id
        ? "<small>Para outra embalagem, crie um produto. " +
          (usado ? "O histórico mantém a apresentação da compra." : "") +
          "</small>"
        : "") +
      opcional("Código de barras (EAN)", "ean", p.ean, 'inputmode="numeric"') +
      submit("Salvar produto") +
      (id
        ? btn("copyPack:" + id, "Cadastrar outra embalagem", "soft") +
          btn("removeCatalog:" + id, "Excluir produto", "danger")
        : "") +
      (codigos.length
        ? "<h3>Identificações fiscais</h3>" +
          codigos
            .map((x) =>
              row(
                "unlink:" + x.id,
                buscar(d, "estabelecimentos", x.estabelecimentoId).nome,
                [x.codigo, x.descricao].filter(Boolean).join(" · "),
                "Remover",
              ),
            )
            .join("")
        : "");
    modal(id ? "Editar produto" : "Novo produto", corpo, async (f) => {
      const campos = {
        venda: id ? p.venda : f.unit,
        marca: f.brand.trim(),
        complemento: f.extra.trim(),
        ean: f.ean.trim(),
        kit: id ? p.kit : !!f.kit,
      };
      if (p.conteudo) campos.conteudo = p.conteudo;
      if (f.quantidade?.trim()) {
        const q = f.quantidade.trim().replace(",", ".");
        if (
          !/^\d+(\.\d{1,3})?$/.test(q) ||
          Number(q) <= 0 ||
          Number(q) > 999999
        )
          throw Error("Confira o conteúdo da embalagem.");
        campos.conteudo = { quantidade: String(Number(q)), unidade: f.medida };
      }
      const index = await demo.produto({
        id,
        base: f.name.trim(),
        variacao: f.variation.trim(),
        categoria: f.categoria.trim(),
        subcategoria: f.subcategoria.trim(),
        campos,
      });
      if (modo === "catalog") return voltar();
      render();
      return action(modo + ":" + index);
    });
    const form = dialog.querySelector("form"),
      c = form.elements;
    function atualizar() {
      const b = d.produtosBase.find(
        (x) => x.nome.toLowerCase() === c.name.value.trim().toLowerCase(),
      );
      const cat = buscar(d, "categorias", b?.categoriaId);
      $("#novaBase").hidden = !!b;
      $("#classificacao").textContent = b
        ? cat
          ? grupo(d, cat)
          : "Sem classificação"
        : "Escolha uma base existente ou digite uma nova.";
      $("#opVar").innerHTML = sugestoes(
        "variantes",
        d.variacoes.filter((x) => x.produtoBaseId === b?.id).map((x) => x.nome),
      );
      const pai = d.categorias.find(
        (x) => !x.paiId && norm(x.nome) === norm(c.categoria.value),
      );
      $("#opSub").innerHTML = sugestoes(
        "subgrupos",
        d.categorias
          .filter((x) => pai && x.paiId === pai.id)
          .map((x) => x.nome),
      );
    }
    c.name.oninput = () => {
      c.variation.value = "";
      atualizar();
    };
    c.categoria.oninput = atualizar;
    atualizar();
  }
  function alvoLista(x) {
    const d = demo.catalogo;
    const b = buscar(d, "produtosBase", x.produtoBaseId);
    const cat = buscar(d, "categorias", b.categoriaId);
    const titulo = x.produtoId
      ? nome(d, buscar(d, "produtos", x.produtoId))
      : [b.nome, buscar(d, "variacoes", x.variacaoId)?.nome]
          .filter(Boolean)
          .join(" · ");
    return { titulo, grupo: cat ? grupo(d, cat) : "Sem classificação" };
  }
  function sugestoesLista(words) {
    const d = demo.catalogo;
    const linhas = [];
    for (const x of d.produtosBase) {
      if (words.every((w) => norm(x.nome).includes(w)))
        linhas.push(
          row("baseList:" + x.id, x.nome, "Qualquer variação", icon("plus")),
        );
    }
    for (const v of d.variacoes) {
      const titulo =
        buscar(d, "produtosBase", v.produtoBaseId).nome + " · " + v.nome;
      if (words.every((w) => norm(titulo).includes(w)))
        linhas.push(
          row("varList:" + v.id, titulo, "Qualquer marca", icon("plus")),
        );
    }
    return linhas.join("");
  }
  function pedido(acao, i) {
    const d = demo.catalogo;
    const antigo = acao === "editList" ? list[i] : null;
    let alvo, medida;
    if (antigo) {
      alvo = antigo.alvo;
      medida = antigo.unidade;
    } else if (acao === "baseList") alvo = { produtoBaseId: i };
    else if (acao === "varList")
      alvo = {
        produtoBaseId: buscar(d, "variacoes", i).produtoBaseId,
        variacaoId: i,
      };
    else {
      const p = d.produtos[i];
      alvo = { produtoBaseId: p.produtoBaseId, produtoId: p.id };
      medida = p.conteudo?.unidade || p.venda;
    }
    modal(
      alvoLista(alvo).titulo,
      field(
        "Quantidade desejada",
        "q",
        String(antigo?.q ?? 1).replace(".", ","),
        'inputmode="decimal"',
      ) +
        '<label>Medida<select name="medida">' +
        opcoes(Object.entries(unidades), medida) +
        "</select></label>" +
        "<p>Informe o conteúdo desejado. Para uma caixa de 8 unidades, use 8 un.</p>" +
        submit(antigo ? "Salvar alterações" : "Adicionar") +
        (antigo ? btn("remove:" + i, "Remover item", "link") : ""),
      async (f) => {
        const q = f.q.trim().replace(",", ".");
        if (
          !/^\d+([.]\d{1,3})?$/.test(q) ||
          Number(q) <= 0 ||
          Number(q) > 999999
        )
          throw Error("Confira a quantidade.");
        await demo.atualizarLista(
          {
            ...alvo,
            quantidade: String(Number(q)),
            unidade: f.medida,
            comprado: antigo?.done ?? false,
          },
          antigo?.key,
        );
        dialog.close();
        render();
      },
    );
  }
  function historicoLista(i) {
    const { alvo, key } = list[i];
    const item = demo.plano.grupos
      .flatMap((g) => g.itens)
      .find((x) => x.id === key);
    const referencia = item?.referencia;
    const d = demo.catalogo;
    const linhas = [];
    for (const [j, c] of purchases.entries()) {
      for (const x of c.items) {
        const p = d.produtos[x.id];
        if (
          p.produtoBaseId !== alvo.produtoBaseId ||
          (alvo.variacaoId && alvo.variacaoId !== p.variacaoId) ||
          (alvo.produtoId && alvo.produtoId !== p.id)
        )
          continue;
        linhas.push(
          row(
            "detail:" + j,
            x.historico,
            day(c.date) + " · " + stores[c.store],
            money(x.p) + "/" + unidades[p.venda],
          ),
        );
      }
    }
    modal(
      alvoLista(alvo).titulo,
      (referencia
        ? '<div class="panel pad"><b>Estimativa · ' +
          money(item.estimativaCentavos) +
          "</b><small>" +
          esc(apresentacao(referencia.apresentacao)) +
          " · " +
          esc(
            demo.privado
              ? demo.rotuloLoja(referencia.estabelecimento)
              : referencia.estabelecimento.nome,
          ) +
          " · " +
          day(referencia.data) +
          "</small></div>"
        : "") +
        panel(
          linhas.join("") || '<p class="pad">Sem histórico de compras.</p>',
        ),
    );
  }
  return {
    alvoLista,
    sugestoesLista,
    pedido,
    historicoLista,
    tela,
    nome,
    grupo,
    apresentacao,
    formulario,
    abrir: (id) => (tipo === "produtos" ? formulario(id) : auxiliar(id)),
    remover: (id) => remover(tipo, id),
    desvincular: (id) => remover("identificacoesFiscais", id),
    aba: (k) => {
      tipo = k;
      voltar();
    },
    pesquisar: (q) => {
      termo = q;
      $("#catalogRows").innerHTML = resultados();
    },
  };
})();
