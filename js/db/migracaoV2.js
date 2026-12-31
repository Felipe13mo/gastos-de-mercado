// Conversão pura para scripts clássicos. Nenhum acesso ao banco ou ao DOM.
const migracaoV2 = (() => {
  "use strict";
  const unidades = new Map([
    ["Unidade", "UN"], ["Kg", "KG"], ["g", "G"], ["Litro", "L"], ["ml", "ML"]
  ]);
  const camposV1 = {
    produtosBase: "nome categoria?",
    produtos: "produtoBaseId marca? complemento? ean? unidadePreco",
    estabelecimentos: "nome cidade unidade?",
    compras: "estabelecimentoId data descricao? valorTotal",
    itensCompra: "compraId produtoId quantidade valorUnitario",
    listaCompras: "produtoBaseId quantidade unidade comprado"
  };
  const camposV2 = {
    categorias: "nome paiId?",
    produtosBase: "nome categoriaId?",
    variacoes: "produtoBaseId nome",
    produtos: "produtoBaseId variacaoId? marca? complemento? ean? venda conteudo? kit?",
    redes: "nome",
    estabelecimentos: "nome cidade unidade? redeId? cnpj?",
    identificacoesFiscais: "estabelecimentoId produtoId codigo? descricao?",
    compras: "estabelecimentoId data descricao? chaveNfce?",
    itensCompra: "compraId produtoId quantidade precoUnitario totalCentavos origemTotal apresentacao",
    listaCompras: "produtoBaseId variacaoId? produtoId? quantidade unidade comprado",
    rascunhos: "revisao cabecalho linhas",
    pendenciasMigracao: "tipo registroV1 motivo"
  };
  const referencias = {
    paiId: "categorias", categoriaId: "categorias", produtoBaseId: "produtosBase",
    variacaoId: "variacoes", redeId: "redes", estabelecimentoId: "estabelecimentos",
    produtoId: "produtos", compraId: "compras"
  };

  function exigir(ok, campo) {
    if (!ok) throw new Error("Dados inválidos em " + campo);
  }

  function objeto(x, campos, local) {
    exigir(x && Object.getPrototypeOf(x) === Object.prototype, local);
    const chaves = campos.split(" ").filter(Boolean);
    for (const chave of chaves) {
      if (!chave.endsWith("?")) exigir(Object.hasOwn(x, chave), local + "." + chave);
    }
    for (const chave of Object.keys(x)) {
      exigir(chaves.includes(chave) || chaves.includes(chave + "?"), local + " (campo desconhecido)");
      exigir(x[chave] != null, local + "." + chave);
    }
  }

  function inteiro(n) {
    exigir(Number.isSafeInteger(n) && n >= 0, "inteiro");
    return n;
  }

  function escala(texto, casas) {
    exigir(typeof texto === "string" && texto.length <= 24 &&
      /^(0|[1-9]\d*)(\.\d+)?$/.test(texto), "decimal");
    const [parte, fracao = ""] = texto.split(".");
    exigir(fracao.length <= casas, "precisão decimal");
    return BigInt(parte + fracao.padEnd(casas, "0"));
  }

  function centavos(quantidade, preco) {
    const q = escala(quantidade, 3);
    exigir(q > 0n, "quantidade");
    return inteiro(Number((q * escala(preco, 6) + 5000000n) / 10000000n));
  }

  function decimalV1(n) {
    exigir(Number.isFinite(n) && n >= 0 && n <= Number.MAX_SAFE_INTEGER, "número v1");
    return String(n);
  }

  function dataValida(data) {
    return typeof data === "string" && /^\d{4}-\d{2}-\d{2}$/.test(data) &&
      Number.isFinite(Date.parse(data)) && new Date(data).toISOString().slice(0, 10) === data;
  }

  function validarCampos(x, mapas, local) {
    for (const [k, valor] of Object.entries(x)) {
      if (Object.hasOwn(referencias, k)) exigir(mapas[referencias[k]].has(valor), local + "." + k);
      if (["nome", "cidade", "unidade", "descricao", "categoria", "marca", "complemento",
        "ean", "codigo", "motivo", "base", "variacao"].includes(k)) {
        exigir(typeof valor === "string", local + "." + k);
      }
    }
    if ("nome" in x) exigir(x.nome.trim(), local + ".nome");
    if ("data" in x) exigir(dataValida(x.data), local + ".data");
    if ("chaveNfce" in x) {
      exigir(typeof x.chaveNfce === "string" && /^\d{44}$/.test(x.chaveNfce), "chave NFC-e");
    }
    if ("comprado" in x) exigir(typeof x.comprado === "boolean", local);
    if ("kit" in x) exigir(typeof x.kit === "boolean", local);
    if ("venda" in x) exigir([...unidades.values()].includes(x.venda), local);
    if ("conteudo" in x) {
      objeto(x.conteudo, "quantidade unidade", "conteudo");
      exigir(escala(x.conteudo.quantidade, 3) > 0n &&
        [...unidades.values()].includes(x.conteudo.unidade), "conteudo");
    }
  }

  function indexar(dados, esquema) {
    objeto(dados, Object.keys(esquema).join(" "), "coleções");
    const mapas = {};
    for (const [nome, campos] of Object.entries(esquema)) {
      exigir(Array.isArray(dados[nome]), nome);
      const mapa = mapas[nome] = new Map();
      for (const x of dados[nome]) {
        objeto(x, "id " + campos, nome);
        exigir(inteiro(x.id) > 0 && !mapa.has(x.id), nome + ".id");
        mapa.set(x.id, x);
      }
    }
    for (const nome of Object.keys(esquema)) {
      for (const x of dados[nome]) validarCampos(x, mapas, nome);
    }
    return mapas;
  }

  function validarV2(d) {
    const m = indexar(d, camposV2);
    const vistos = new Set();
    function unico(...partes) {
      const chave = JSON.stringify(partes);
      exigir(!vistos.has(chave), partes[0] + " duplicado");
      vistos.add(chave);
    }
    for (const x of [...d.categorias, ...d.variacoes]) {
      if (x.paiId) exigir(!m.categorias.get(x.paiId).paiId, "profundidade da categoria");
      unico("nome", x.paiId, x.produtoBaseId, x.nome.trim().normalize("NFC").toLowerCase());
    }
    for (const x of [...d.produtos, ...d.listaCompras]) {
      if (x.variacaoId) exigir(m.variacoes.get(x.variacaoId).produtoBaseId === x.produtoBaseId, "variação");
      if (x.produtoId) exigir(!x.variacaoId &&
        m.produtos.get(x.produtoId).produtoBaseId === x.produtoBaseId, "produto da lista");
    }
    for (const x of d.listaCompras) {
      exigir(escala(x.quantidade, 3) > 0n && [...unidades.values()].includes(x.unidade), "lista");
    }
    for (const x of d.estabelecimentos) {
      if ("cnpj" in x) {
        exigir(typeof x.cnpj === "string" && /^[A-Z0-9]{12}\d{2}$/.test(x.cnpj), "cnpj");
        unico("cnpj", x.cnpj);
      }
    }
    for (const x of d.identificacoesFiscais) {
      exigir(x.codigo?.trim() || x.descricao?.trim(), "identificação");
      if ("codigo" in x) {
        exigir(x.codigo.trim() === x.codigo && x.codigo, "código");
        unico("código", x.estabelecimentoId, x.codigo);
      }
    }
    const totais = new Map();
    for (const x of d.itensCompra) {
      const calculado = centavos(x.quantidade, x.precoUnitario);
      exigir(x.origemTotal === "fiscal" ||
        (x.origemTotal === "calculado" && x.totalCentavos === calculado), "total do item");
      totais.set(x.compraId, inteiro((totais.get(x.compraId) ?? 0) + inteiro(x.totalCentavos)));
      const a = x.apresentacao;
      objeto(a, "base variacao? marca? complemento? venda conteudo? origem", "apresentação");
      validarCampos(a, m, "apresentação");
      exigir(a.base.trim() && ["legado", "cadastro"].includes(a.origem), "apresentação");
    }
    for (const x of d.compras) {
      exigir(totais.has(x.id), "compra sem itens");
      if ("chaveNfce" in x) {
        unico("chave", x.chaveNfce);
      }
    }
    for (const x of d.pendenciasMigracao) {
      const r = x.registroV1;
      objeto(r, "id " + camposV1.compras, "pendência");
      validarCampos(r, m, "pendência");
      exigir(x.tipo === "compras" && r.id === x.id && !m.compras.has(x.id), "ID reservado");
      inteiro(Number(escala(decimalV1(r.valorTotal), 2)));
    }
    for (const x of d.rascunhos) {
      exigir(x.id === 1 && inteiro(x.revisao) >= 0 && Array.isArray(x.linhas), "rascunho");
      objeto(x.cabecalho, "data? estabelecimentoId? descricao? chaveNfce?", "cabeçalho");
      validarCampos(x.cabecalho, m, "cabeçalho");
      for (const linha of x.linhas) {
        objeto(linha, "selecionada produtoId? quantidade? precoUnitario? codigo? descricao? memorizar? totalFiscalCentavos? unidade?", "linha");
        validarCampos(linha, m, "linha");
        exigir(typeof linha.selecionada === "boolean" &&
          (!("memorizar" in linha) || typeof linha.memorizar === "boolean"), "linha");
        if ("unidade" in linha) exigir([...unidades.values()].includes(linha.unidade), "unidade");
        if ("totalFiscalCentavos" in linha) inteiro(linha.totalFiscalCentavos);
        if ("quantidade" in linha) exigir(escala(linha.quantidade, 3) > 0n, "quantidade");
        if ("precoUnitario" in linha) escala(linha.precoUnitario, 6);
      }
    }
    return totais;
  }

  function vazio() {
    return Object.fromEntries(Object.keys(camposV2).map(nome => [nome, []]));
  }

  function converter(d) {
    const m = indexar(d, camposV1);
    const novo = vazio();
    const nomes = [...new Set(d.produtosBase.map(x => x.categoria).filter(Boolean))].sort();
    novo.categorias = nomes.map((nome, i) => ({ id: i + 1, nome }));
    novo.produtosBase = d.produtosBase.map(({ id, nome, categoria }) =>
      categoria ? { id, nome, categoriaId: nomes.indexOf(categoria) + 1 } : { id, nome });
    novo.produtos = d.produtos.map(({ unidadePreco, ...p }) =>
      ({ ...p, venda: unidades.get(unidadePreco) }));
    novo.estabelecimentos = structuredClone(d.estabelecimentos);
    novo.listaCompras = d.listaCompras.map(x =>
      ({ ...x, unidade: unidades.get(x.unidade), quantidade: decimalV1(x.quantidade) }));

    const comItens = new Set();
    for (const { id, compraId, produtoId, quantidade, valorUnitario } of d.itensCompra) {
      const p = m.produtos.get(produtoId);
      const apresentacao = {
        base: m.produtosBase.get(p.produtoBaseId).nome,
        venda: unidades.get(p.unidadePreco), origem: "legado"
      };
      for (const campo of ["marca", "complemento"]) {
        if (campo in p) apresentacao[campo] = p[campo];
      }
      const q = decimalV1(quantidade);
      const preco = decimalV1(valorUnitario);
      novo.itensCompra.push({
        id, compraId, produtoId, quantidade: q, precoUnitario: preco,
        totalCentavos: centavos(q, preco), origemTotal: "calculado", apresentacao
      });
      comItens.add(compraId);
    }
    for (const compra of d.compras) {
      const { valorTotal, ...cabecalho } = compra;
      if (comItens.has(compra.id)) novo.compras.push(cabecalho);
      else novo.pendenciasMigracao.push({
        id: compra.id, tipo: "compras", registroV1: structuredClone(compra), motivo: "Sem itens"
      });
    }

    const totais = validarV2(novo);
    const meses = {};
    const compras = d.compras.map(x => {
      const anterior = inteiro(Number(escala(decimalV1(x.valorTotal), 2)));
      const calculado = totais.get(x.id) ?? null;
      const mes = meses[x.data.slice(0, 7)] ??= { anterior: 0, calculado: 0, pendentes: 0 };
      mes.anterior = inteiro(mes.anterior + anterior);
      mes.calculado = inteiro(mes.calculado + (calculado ?? 0));
      if (calculado === null) mes.pendentes++;
      return { id: x.id, anterior, calculado };
    });
    return { dados: novo, relatorio: { compras, meses } };
  }

  function preparar(backup) {
    exigir(backup?.aplicativo === "Gastos de Mercado", "aplicativo");
    if (backup.versao === 1) return converter(backup.dados);
    exigir(backup.versao === 2, "versão");
    validarV2(backup.dados);
    return { dados: structuredClone(backup.dados), relatorio: null };
  }

  return Object.freeze({
    preparar, converter, validarV2, vazio, centavos,
    storesV1: Object.freeze(Object.keys(camposV1)),
    storesV2: Object.freeze(Object.keys(camposV2))
  });
})();

if (typeof module !== "undefined") module.exports = migracaoV2;
