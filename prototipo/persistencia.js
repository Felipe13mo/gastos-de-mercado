// Adaptador da demonstração. Nunca abrir o banco do aplicativo instalado.
const demo = (() => {
  const copia = "ensaio-v2-revisao";
  const privado = location.hash === "#revisao";
  const nome = privado ? copia : "ensaio-v2-interface";
  function alternar(abrir) {
    location.hash = abrir ? "revisao" : "";
    location.reload();
  }
  async function abrirCopia(d) {
    const destino = await bancoV2.abrir(copia);
    try {
      if (d) {
        if (!d.estabelecimentos.length)
          throw Error("Cadastre uma loja antes de importar.");
        if (!d.categorias.some((c) => !c.paiId && c.nome === "Importados"))
          d.categorias.push({
            id: d.categorias.reduce((n, c) => Math.max(n, c.id), 0) + 1,
            nome: "Importados",
          });
        await bancoV2.restaurar(destino, {
          aplicativo: "Gastos de Mercado",
          versao: 2,
          dados: d,
        });
      } else if (!(await bancoV2.lerDados(destino)).estabelecimentos.length)
        throw Error("Nenhuma cópia encontrada. Analise um backup v1 primeiro.");
    } finally {
      destino.close();
    }
    alternar(true);
  }
  const siglas = { un: "UN", kg: "KG", g: "G", l: "L", ml: "ML" };
  const unidade = (u) => siglas[u.toLowerCase()] || "UN";
  const rotulo = (u) => (u === "L" ? u : u.toLowerCase());
  let dadosCatalogo,
    plano,
    db,
    servicos,
    exemplo,
    locais,
    ids,
    bases,
    revisao = null;
  const itensIniciais = () => {
    const dados = migracaoV2.vazio();
    const grupos = [...new Set(products.map((p) => p[1])), "Importados"];
    dados.categorias = grupos.map((nome, i) => ({ id: i + 1, nome }));
    dados.estabelecimentos = stores.map((nome, i) => ({
      id: i + 1,
      nome,
      cidade: "Cidade Exemplo",
    }));
    dados.produtosBase = products.map(([nome, g], i) => ({
      id: i + 1,
      nome,
      categoriaId: grupos.indexOf(g) + 1,
    }));
    dados.produtos = products.map((p, i) => ({
      id: i + 1,
      produtoBaseId: i + 1,
      venda: unidade(p[2]),
    }));
    dados.listaCompras = list.map((x, i) => ({
      id: i + 1,
      produtoId: x.id + 1,
      produtoBaseId: x.id + 1,
      quantidade: String(x.q),
      unidade: unidade(products[x.id][2]),
      comprado: x.done,
    }));
    for (const [i, c] of purchases.entries()) {
      dados.compras.push({
        id: i + 1,
        data: c.date,
        estabelecimentoId: c.store + 1,
      });
      for (const x of c.items) {
        const quantidade = String(x.q),
          precoUnitario = (x.p / 100).toFixed(2);
        dados.itensCompra.push({
          id: dados.itensCompra.length + 1,
          produtoId: x.id + 1,
          compraId: i + 1,
          quantidade,
          precoUnitario,
          totalCentavos: migracaoV2.centavos(quantidade, precoUnitario),
          origemTotal: "calculado",
          apresentacao: {
            base: products[x.id][0],
            venda: unidade(products[x.id][2]),
            origem: "cadastro",
          },
        });
      }
    }
    return { aplicativo: "Gastos de Mercado", versao: 2, dados };
  };

  function rotuloLoja(x) {
    return [x.nome, x.unidade, x.cidade].filter(Boolean).join(" · ");
  }
  function carregar(d) {
    dadosCatalogo = d;
    const grupos = new Map(
      d.categorias.map((x) => [x.id, catalogoUI.grupo(d, x)]),
    );
    const porBase = new Map(d.produtosBase.map((x) => [x.id, x]));
    locais = d.estabelecimentos.map((x) => x.id);
    ids = d.produtos.map((x) => x.id);
    bases = d.produtos.map((x) => x.produtoBaseId);
    stores.splice(
      0,
      stores.length,
      ...d.estabelecimentos.map((x) => (privado ? rotuloLoja(x) : x.nome)),
    );
    products.splice(
      0,
      products.length,
      ...d.produtos.map((x) => {
        const b = porBase.get(x.produtoBaseId);
        return [
          catalogoUI.nome(d, x),
          grupos.get(b.categoriaId) || "Sem classificação",
          rotulo(x.venda),
        ];
      }),
    );
    list.splice(
      0,
      list.length,
      ...d.listaCompras.map((x) => ({
        key: x.id,
        alvo: Object.fromEntries(
          ["produtoId", "produtoBaseId", "variacaoId"]
            .filter((k) => k in x)
            .map((k) => [k, x[k]]),
        ),
        unidade: x.unidade,
        q: Number(x.quantidade),
        done: x.comprado,
      })),
    );
    purchases.splice(
      0,
      purchases.length,
      ...d.compras
        .map((c) => ({
          key: c.id,
          date: c.data,
          store: locais.indexOf(c.estabelecimentoId),
          items: d.itensCompra
            .filter((x) => x.compraId === c.id)
            .map((x) => ({
              ...line(
                ids.indexOf(x.produtoId),
                Number(x.quantidade),
                Math.round(Number(x.precoUnitario) * 100),
              ),
              apresentacao: x.apresentacao,
              historico: catalogoUI.apresentacao(x.apresentacao),
              fiscal: x.totalCentavos,
            })),
        }))
        .sort((a, b) => b.date.localeCompare(a.date) || b.key - a.key),
    );
    const r = d.rascunhos[0];
    revisao = r?.revisao ?? null;
    draft = r
      ? {
          date: r.cabecalho.data,
          store: locais.indexOf(r.cabecalho.estabelecimentoId),
          items: r.linhas.map((x) => {
            let id = ids.indexOf(x.produtoId);
            if (id < 0)
              id =
                products.push([
                  x.descricao,
                  "Importados",
                  rotulo(x.unidade),
                  true,
                ]) - 1;
            return {
              ...line(
                id,
                Number(x.quantidade),
                Math.round(Number(x.precoUnitario) * 100),
              ),
              selected: x.selecionada,
              fiscal: x.totalFiscalCentavos,
              code: x.codigo,
              description: x.descricao,
              remember: x.memorizar,
            };
          }),
        }
      : null;
  }

  async function iniciar() {
    exemplo = itensIniciais();
    db = await bancoV2.abrir(nome, {
      bloqueado: () => alert("Feche as demais abas da demonstração."),
    });
    servicos = servicosV2(db);
    const d = await bancoV2.lerDados(db);
    if (!d.estabelecimentos.length) {
      if (privado) return alternar(false);
      await bancoV2.restaurar(db, exemplo);
    }
    await recarregar();
    month = purchases[0]?.date.slice(0, 7) ?? month;
  }
  async function recarregar() {
    carregar(await bancoV2.lerDados(db));
    plano = await servicos.planejar();
  }

  async function salvar() {
    const linhas = draft.items.map((x) => {
      const l = {
        selecionada: x.selected,
        quantidade: String(x.q),
        precoUnitario: (x.p / 100).toFixed(2),
      };
      if (x.code)
        Object.assign(l, {
          codigo: x.code,
          descricao: x.description,
          memorizar: !!x.remember,
        });
      if (ids[x.id]) l.produtoId = ids[x.id];
      else
        Object.assign(l, {
          descricao: products[x.id][0],
          unidade: unidade(products[x.id][2]),
        });
      if (x.fiscal != null) l.totalFiscalCentavos = x.fiscal;
      return l;
    });
    const r = await servicos.rascunho.salvar(
      {
        cabecalho: { data: draft.date, estabelecimentoId: locais[draft.store] },
        linhas,
      },
      revisao,
    );
    revisao = r.revisao;
  }

  async function importar(parsed) {
    const items = [];
    for (const x of parsed) {
      const identificacao = await servicos.identificar(locais[draft.store], {
        codigo: x.code,
        descricao: x.name,
      });
      let id = identificacao.revisar
        ? -1
        : ids.indexOf(identificacao.candidatos[0]);
      if (id >= 0 && unidade(products[id][2]) !== unidade(x.unit)) id = -1;
      if (id < 0)
        id = products.findIndex(
          ([n, , u]) =>
            norm(n) === norm(x.name) && unidade(u) === unidade(x.unit),
        );
      if (id < 0)
        id =
          products.push([x.name, "Importados", rotulo(unidade(x.unit)), true]) -
          1;
      items.push({
        ...line(id, x.q, x.p),
        fiscal: x.fiscal,
        code: x.code,
        description: x.name,
      });
    }
    draft.items.push(...items);
    await salvar();
  }

  async function finalizar() {
    const novos = { produtosBase: [], produtosPorLinha: {} };
    const grupo = (await servicos.categorias.listar()).find(
      (x) => x.nome === "Importados" && !x.paiId,
    );
    const criados = new Map();
    let proximo =
      Math.max(0, ...dadosCatalogo.produtosBase.map((x) => x.id)) + 1;
    for (const [i, x] of draft.items.entries()) {
      if (!x.selected || ids[x.id]) continue;
      const [nome, , u] = products[x.id];
      const chave = JSON.stringify([nome, u]);
      if (!criados.has(chave)) {
        const base = { id: proximo++, nome, categoriaId: grupo.id };
        novos.produtosBase.push(base);
        criados.set(chave, { produtoBaseId: base.id, venda: unidade(u) });
      }
      novos.produtosPorLinha[i] = criados.get(chave);
    }
    await servicos.rascunho.finalizar(revisao, novos);
    await recarregar();
  }

  async function produto(entrada) {
    const p = await servicos.salvarProduto(entrada);
    await recarregar();
    return ids.indexOf(p.id);
  }
  async function gerenciar(tipo, operacao, entrada) {
    if (
      ![
        "categorias",
        "produtosBase",
        "variacoes",
        "produtos",
        "identificacoesFiscais",
      ].includes(tipo)
    )
      throw Error("Cadastro inválido");
    try {
      await servicos[tipo][operacao](entrada);
    } catch (e) {
      if (operacao === "excluir")
        throw Error(
          "Não foi possível excluir. Verifique vínculos com outros cadastros, lista, rascunho e compras.",
        );
      throw e;
    }
    await recarregar();
  }
  async function loja(nome, cidade, unidade) {
    const nova = await servicos.estabelecimentos.criar({
      nome,
      cidade: privado ? cidade : "Cidade Exemplo",
      ...(unidade ? { unidade } : {}),
    });
    locais.push(nova.id);
    stores.push(privado ? rotuloLoja(nova) : nome);
    draft.store = locais.length - 1;
    await salvar();
  }

  async function atualizarLista(registro, key) {
    if (key) await servicos.listaCompras.atualizar({ ...registro, id: key });
    else await servicos.listaCompras.criar(registro);
    await recarregar();
  }

  async function exportar() {
    const dados = await bancoV2.lerDados(db);
    const arquivo = {
      aplicativo: "Gastos de Mercado",
      versao: 2,
      demonstracao: nome,
      dataExportacao: new Date().toISOString(),
      dados,
    };
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(arquivo)], { type: "application/json" }),
    );
    link.download = privado
      ? "gastos-de-mercado-backup-revisao.json"
      : "gastos-de-mercado-backup-demo.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  }
  async function substituir(arquivo = exemplo) {
    if (
      arquivo !== exemplo &&
      (arquivo.demonstracao !== nome || arquivo.versao !== 2)
    )
      throw Error("Selecione um backup desta demonstração.");
    migracaoV2.preparar(arquivo);
    const d = arquivo.dados;
    if (
      !d.estabelecimentos.length ||
      !d.categorias.some((x) => x.nome === "Importados" && !x.paiId) ||
      d.rascunhos.some(
        (r) =>
          !r.cabecalho.data ||
          !r.cabecalho.estabelecimentoId ||
          r.linhas.some(
            (x) =>
              !x.quantidade ||
              !x.precoUnitario ||
              (!x.produtoId && (!x.descricao || !x.unidade)),
          ),
      )
    )
      throw Error("Formato incompatível com a demonstração.");
    await bancoV2.restaurar(db, arquivo);
    await recarregar();
    month = purchases[0]?.date.slice(0, 7) ?? month;
    navigate("home");
  }
  return {
    nome,
    rotuloLoja,
    privado,
    abrirCopia,
    alternar,
    async revisarCategorias(linhas) {
      if (!privado) throw Error("Abra a cópia de revisão.");
      await bancoV2.alterar(db, (d) => revisaoV2.aplicarCategorias(d, linhas));
      await recarregar();
    },
    async revisar(base, linhas) {
      if (!privado) throw Error("Abra a cópia de revisão.");
      await bancoV2.alterar(db, (d) => revisaoV2.aplicar(d, base, linhas));
      await recarregar();
    },
    iniciar,
    salvar,
    importar,
    finalizar,
    produto,
    gerenciar,
    get catalogo() {
      return dadosCatalogo;
    },
    compararLojas: (a, b) => servicos.compararLojas(locais[a], locais[b]),
    get plano() {
      return plano;
    },
    loja,
    atualizarLista,
    exportar,
    substituir,
    async descartar() {
      await servicos.rascunho.descartar(revisao);
      await recarregar();
    },
    async remover(key) {
      await servicos.listaCompras.excluir(key);
      await recarregar();
    },
    async marcar(key, valor) {
      await servicos.marcar(key, valor);
      await recarregar();
    },
    async excluir(key) {
      await servicos.excluirCompra(key);
      await recarregar();
    },
  };
})();
