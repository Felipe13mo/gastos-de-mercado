function servicosV2(conexao) {
  const repo = repositoriosV2(conexao);
  const catalogo = ["categorias", "produtosBase", "variacoes", "produtos", "redes",
    "estabelecimentos", "identificacoesFiscais", "listaCompras"];

  function exigir(ok, mensagem) {
    if (!ok) throw new Error(mensagem);
  }

  function atualizarProduto(r, registro) {
    const anterior = r.produtos.buscar(registro.id);
    for (const campo of ["venda", "conteudo", "kit"]) {
      exigir(JSON.stringify(anterior[campo]) === JSON.stringify(registro[campo]),
        "Crie um produto para a nova apresentação");
    }
    if (anterior.produtoBaseId !== registro.produtoBaseId) {
      for (const item of r.listaCompras.listar()) {
        if (item.produtoId === registro.id) {
          r.listaCompras.atualizar({ ...item, produtoBaseId: registro.produtoBaseId });
        }
      }
    }
    return r.produtos.atualizar(registro);
  }

  // Cada nome é resolvido no seu contexto. Cancelar uma etapa desfaz todo o cadastro.
  function salvarProduto(entrada) {
    const { id, base, variacao, categoria, subcategoria, campos } = structuredClone(entrada);
    const chave = s => s.trim().normalize("NFC").toLowerCase().replace(/\s+/g, " ");
    return repo.escrever(r => {
      function localizar(tabela, nome, escopo = {}) {
        const encontrados = tabela.listar().filter(x => chave(x.nome) === chave(nome) &&
          Object.entries(escopo).every(([k,v]) => x[k] === v));
        exigir(encontrados.length <= 1, "Há mais de um cadastro com este nome. Revise o catálogo.");
        return encontrados[0];
      }

      exigir(base.trim(), "Informe o produto base.");
      const anterior = id ? r.produtos.buscar(id) : null;
      let b = localizar(r.produtosBase, base);
      if (!b) {
        exigir(!subcategoria || categoria, "Informe a categoria da subcategoria.");
        let grupo;
        if (categoria) {
          grupo = localizar(r.categorias, categoria, { paiId: undefined }) ||
            r.categorias.criar({ nome: categoria.trim() });
          if (subcategoria) {
            const paiId = grupo.id;
            grupo = localizar(r.categorias, subcategoria, { paiId }) ||
              r.categorias.criar({ nome: subcategoria.trim(), paiId });
          }
        }
        b = r.produtosBase.criar({ nome: base.trim(), ...(grupo && { categoriaId: grupo.id }) });
      }
      const produto = { produtoBaseId: b.id, venda: campos.venda };
      if (variacao?.trim()) {
        const escopo = { produtoBaseId: b.id };
        const v = localizar(r.variacoes, variacao, escopo) ||
          r.variacoes.criar({ nome: variacao.trim(), ...escopo });
        produto.variacaoId = v.id;
      }
      for (const k of ["marca", "complemento", "ean", "conteudo", "kit"]) {
        if (campos[k]) produto[k] = campos[k];
      }
      if (produto.ean && produto.ean !== anterior?.ean) {
        exigir(eanValido(produto.ean), "Código de barras inválido. Confira os dígitos.");
        exigir(!r.produtos.listar().some(x => x.ean === produto.ean && x.id !== id),
          "Este código de barras já pertence a outro produto.");
      }
      if (anterior) {
        produto.id = id;
        if (anterior.kit === false && !produto.kit) produto.kit = false;
        return atualizarProduto(r, produto);
      }
      return r.produtos.criar(produto);
    });
  }

  function cadastro(nome) {
    return {
      listar: async () => (await repo.ler())[nome],
      criar: campos => repo.escrever(r => r[nome].criar(campos)),
      atualizar: registro => repo.escrever(r => {
        if (nome === "produtos") return atualizarProduto(r, registro);
        return r[nome].atualizar(registro);
      }),
      excluir: id => repo.escrever(r => r[nome].excluir(id))
    };
  }

  function conferir(r, revisao) {
    const atual = r.rascunhos.listar()[0];
    exigir(atual && atual.revisao === revisao, "Rascunho ausente ou alterado");
    return atual;
  }

  function salvar(dados, revisao = null) {
    const { cabecalho, linhas } = structuredClone(dados);
    return repo.escrever(r => {
      if (revisao === null) {
        exigir(!r.rascunhos.listar().length, "Já existe um rascunho");
        const [semente] = crypto.getRandomValues(new Uint32Array(1));
        return r.rascunhos.criar({ id: 1, revisao: semente, cabecalho, linhas });
      }
      const anterior = conferir(r, revisao);
      // Uma edição de preço ou quantidade invalida o total fiscal antigo.
      const novas = linhas.map((linha, i) => {
        const velha = anterior.linhas[i];
        const copia = { ...linha };
        if (velha && velha.produtoId === linha.produtoId &&
            (velha.quantidade !== linha.quantidade || velha.precoUnitario !== linha.precoUnitario)) {
          delete copia.totalFiscalCentavos;
        }
        return copia;
      });
      return r.rascunhos.atualizar({ id: 1, revisao: revisao + 1, cabecalho, linhas: novas });
    });
  }

  function apresentacao(r, produtoId) {
    const p = r.produtos.buscar(produtoId);
    const a = { origem: "cadastro", base: r.produtosBase.buscar(p.produtoBaseId).nome, venda: p.venda };
    if (p.variacaoId) a.variacao = r.variacoes.buscar(p.variacaoId).nome;
    for (const campo of ["marca", "complemento", "conteudo"]) {
      if (campo in p) a[campo] = p[campo];
    }
    return a;
  }

  function memorizar(r, estabelecimentoId, linha) {
    const { produtoId, codigo, descricao } = linha;
    const anterior = r.identificacoesFiscais.listar().find(x =>
      x.estabelecimentoId === estabelecimentoId &&
      (codigo ? x.codigo === codigo : !x.codigo && x.descricao === descricao));
    if (anterior) {
      exigir(anterior.produtoId === produtoId, "Identificação fiscal conflitante");
      return;
    }
    const vinculo = { estabelecimentoId, produtoId };
    if (codigo) vinculo.codigo = codigo;
    if (descricao) vinculo.descricao = descricao;
    r.identificacoesFiscais.criar(vinculo);
  }

  function finalizar(revisao, cadastros = {}, pendenciaId = null) {
    const novos = structuredClone(cadastros);
    return repo.escrever(r => {
      const { cabecalho, linhas } = conferir(r, revisao);
      const produtosPorLinha = novos.produtosPorLinha ?? {};
      delete novos.produtosPorLinha;
      for (const [nome, registros] of Object.entries(novos)) {
        exigir(["categorias", "produtosBase", "variacoes"].includes(nome), "Cadastro inválido");
        for (const registro of registros) r[nome].criar(registro);
      }
      if (pendenciaId !== null) {
        const { registroV1 } = r.pendenciasMigracao.buscar(pendenciaId);
        exigir(registroV1.estabelecimentoId === cabecalho.estabelecimentoId &&
          registroV1.data === cabecalho.data, "Pendência incompatível");
        cabecalho.id = registroV1.id;
        if (registroV1.descricao && !cabecalho.descricao) cabecalho.descricao = registroV1.descricao;
        r.pendenciasMigracao.excluir(pendenciaId);
      }
      const compra = r.compras.criar(cabecalho);
      const novosPorBase = new Map();
      for (const [indice, campos] of Object.entries(produtosPorLinha)) {
        const linha = linhas[indice];
        exigir(linha?.selecionada && !linha.produtoId, "Linha incompatível com produto novo");
        const chave = JSON.stringify(campos);
        if (!novosPorBase.has(chave)) novosPorBase.set(chave, r.produtos.criar(campos).id);
        linha.produtoId = novosPorBase.get(chave);
      }
      const selecionadas = linhas.filter(x => x.selecionada);
      exigir(selecionadas.length, "Selecione ao menos um item");
      for (const linha of selecionadas) {
        const { produtoId, quantidade, precoUnitario, totalFiscalCentavos } = linha;
        const calculado = migracaoV2.centavos(quantidade, precoUnitario);
        r.itensCompra.criar({
          compraId: compra.id, produtoId, quantidade, precoUnitario,
          totalCentavos: totalFiscalCentavos ?? calculado,
          origemTotal: totalFiscalCentavos === undefined ? "calculado" : "fiscal",
          apresentacao: apresentacao(r, produtoId)
        });
        if (linha.memorizar) memorizar(r, compra.estabelecimentoId, linha);
      }
      r.rascunhos.excluir(1);
      return compra;
    });
  }

  function excluirCompra(id) {
    return repo.escrever(r => {
      for (const item of r.itensCompra.listar()) {
        if (item.compraId === id) r.itensCompra.excluir(item.id);
      }
      r.compras.excluir(id);
    });
  }

  function eanValido(codigo) {
    if (typeof codigo !== "string" || !/^(?:\d{8}|\d{12,14})$/.test(codigo)) return false;
    const soma = [...codigo].reverse().reduce((s, n, i) => s + Number(n) * (i % 2 ? 3 : 1), 0);
    return soma % 10 === 0 && !/^0+$/.test(codigo);
  }

  async function identificar(estabelecimentoId, { codigo, descricao }) {
    const d = await repo.ler();
    const candidatos = new Set();
    let revisar = false;
    for (const p of d.produtos) {
      if (p.ean === codigo && eanValido(codigo)) candidatos.add(p.id);
    }
    for (const x of d.identificacoesFiscais) {
      if (x.estabelecimentoId !== estabelecimentoId) continue;
      if (codigo && x.codigo === codigo) {
        candidatos.add(x.produtoId);
        if (descricao && x.descricao && descricao !== x.descricao) revisar = true;
      } else if (descricao && descricao === x.descricao) {
        candidatos.add(x.produtoId);
        revisar = true;
      }
    }
    return { candidatos: [...candidatos], revisar: revisar || candidatos.size !== 1 };
  }

  async function historico(filtro) {
    return consultar(await repo.ler(), filtro);
  }

  function consultar(d, { produtoId, estabelecimentoId, redeId, mes } = {}) {
    const locais = new Map(d.estabelecimentos.map(x => [x.id, x]));
    const compras = new Map(d.compras.map(x => [x.id, x]));
    const resultado = [];
    for (const item of d.itensCompra) {
      const compra = compras.get(item.compraId);
      const local = locais.get(compra.estabelecimentoId);
      if (produtoId && item.produtoId !== produtoId) continue;
      if (estabelecimentoId && local.id !== estabelecimentoId) continue;
      if (redeId && local.redeId !== redeId) continue;
      if (mes && compra.data.slice(0, 7) !== mes) continue;
      resultado.push({ ...item, data: compra.data, estabelecimento: local });
    }
    return resultado.sort((a, b) => b.data.localeCompare(a.data) || b.compraId - a.compraId || b.id - a.id);
  }

  // Quantidades em milésimos da menor unidade compatível.
  function medida(quantidade, unidade) {
    const [parte, fracao = ""] = quantidade.split(".");
    const valor = BigInt(parte + fracao.padEnd(3, "0"));
    if (unidade === "KG") return ["G", valor * 1000n];
    if (unidade === "L") return ["ML", valor * 1000n];
    return [unidade, valor];
  }

  function estimar(item, registro) {
    const a = registro.apresentacao;
    const [tipo, pedido] = medida(item.quantidade, item.unidade);
    let [venda, porVenda] = medida("1", a.venda);
    if (a.venda === "UN" && a.conteudo) {
      [venda, porVenda] = medida(a.conteudo.quantidade, a.conteudo.unidade);
    }
    if (tipo !== venda) return null;
    const milesimos = a.venda === "UN"
      ? ((pedido + porVenda - 1n) / porVenda) * 1000n
      : (pedido * 1000n + porVenda / 2n) / porVenda;
    if (!milesimos) return null;
    const q = (milesimos / 1000n) + "." + String(milesimos % 1000n).padStart(3, "0");
    return migracaoV2.centavos(q, registro.precoUnitario);
  }

  async function planejar(filtro = {}) {
    return montarPlano(await repo.ler(), filtro);
  }

  async function compararLojas(a, b) {
    const d = await repo.ler();
    exigir(a !== b && [a, b].every(id => d.estabelecimentos.some(x => x.id === id)),
      "Escolha duas lojas diferentes.");
    const planos = [a, b].map(estabelecimentoId => montarPlano(d, { estabelecimentoId }));
    const mapas = planos.map(plano => new Map(plano.grupos.flatMap(g =>
      g.itens.filter(x => !x.comprado).map(x => [x.id, x]))));
    const itens = [...mapas[0].keys()].map(id => mapas.map(m => m.get(id)));
    const comuns = itens.filter(par => par.every(x => x.estimativaCentavos !== null));
    const totais = planos.map((_, i) =>
      comuns.reduce((s, par) => s + par[i].estimativaCentavos, 0));
    return { itens, quantidade: comuns.length, totais };
  }

  function montarPlano(d, filtro) {
    const precos = consultar(d, filtro);
    const categorias = new Map(d.categorias.map(x => [x.id, x]));
    const produtos = new Map(d.produtos.map(x => [x.id, x]));
    const grupos = new Map();
    let estimativaCentavos = 0, pendentes = 0, estimados = 0;
    for (const item of d.listaCompras) {
      const base = d.produtosBase.find(x => x.id === item.produtoBaseId);
      const cat = categorias.get(base.categoriaId);
      const grupo = cat?.paiId ? categorias.get(cat.paiId) : cat;
      const chave = cat?.id ?? null;
      if (!grupos.has(chave)) grupos.set(chave, {
        categoria: grupo?.nome ?? "Sem classificação",
        subcategoria: cat?.paiId ? cat.nome : null, itens: []
      });
      const resultado = { ...item, base: base.nome, estimativaCentavos: null };
      grupos.get(chave).itens.push(resultado);
      if (item.comprado) continue;
      pendentes++;
      for (const registro of precos) {
        const p = produtos.get(registro.produtoId);
        if (p.kit || p.produtoBaseId !== item.produtoBaseId) continue;
        if (item.produtoId && p.id !== item.produtoId) continue;
        if (item.variacaoId && p.variacaoId !== item.variacaoId) continue;
        const valor = estimar(item, registro);
        if (valor === null) continue;
        resultado.estimativaCentavos = valor;
        resultado.referencia = registro;
        estimativaCentavos += valor;
        exigir(Number.isSafeInteger(estimativaCentavos), "Estimativa fora da faixa");
        estimados++;
        break;
      }
    }
    return { grupos: [...grupos.values()].sort((a, b) => a.categoria.localeCompare(b.categoria, "pt-BR")),
      estimativaCentavos, pendentes, estimados };
  }

  async function gastos(filtro) {
    const itens = await historico(filtro);
    const total = itens.reduce((s, x) => s + x.totalCentavos, 0);
    exigir(Number.isSafeInteger(total), "Total fora da faixa");
    return total;
  }

  return {
    ...Object.fromEntries(catalogo.map(nome => [nome, cadastro(nome)])),
    rascunho: {
      obter: async () => (await repo.ler()).rascunhos[0] ?? null,
      salvar, finalizar,
      descartar: revisao => repo.escrever(r => {
        conferir(r, revisao);
        r.rascunhos.excluir(1);
      })
    },
    pendencias: async () => (await repo.ler()).pendenciasMigracao,
    salvarProduto, identificar, historico, gastos, excluirCompra, planejar, compararLojas,
    marcar: (id, comprado) => repo.escrever(r =>
      r.listaCompras.atualizar({ ...r.listaCompras.buscar(id), comprado }))
  };
}
