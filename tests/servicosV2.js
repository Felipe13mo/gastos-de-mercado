async () => {
  const nome = "ensaio-v2-servicos";
  const db = await bancoV2.abrir(nome);
  const outra = await bancoV2.abrir(nome);
  const s = servicosV2(db);
  const t = servicosV2(outra);
  function ok(condicao, mensagem) {
    if (!condicao) throw new Error(mensagem);
  }
  async function rejeitar(acao, mensagem) {
    const antes = JSON.stringify(await bancoV2.lerDados(db));
    let falhou = false;
    try { await acao(); } catch { falhou = true; }
    ok(falhou && JSON.stringify(await bancoV2.lerDados(db)) === antes, mensagem);
  }

  await s.categorias.criar({ id: 1, nome: "Alimentos" });
  await s.categorias.criar({ id: 2, paiId: 1, nome: "Grãos" });
  await rejeitar(() => s.categorias.criar({ paiId: 2, nome: "Terceiro nível" }), "profundidade");
  await s.produtosBase.criar({ id: 1, categoriaId: 2, nome: "Grão A" });
  await s.produtosBase.criar({ id: 2, nome: "Grão B" });
  await s.variacoes.criar({ id: 1, produtoBaseId: 1, nome: "Integral" });
  const produto = await s.produtos.criar({ id: 1, produtoBaseId: 1, variacaoId: 1, venda: "KG" });
  await s.redes.criar({ id: 1, nome: "Rede Exemplo" });
  for (const id of [1, 2]) {
    await s.estabelecimentos.criar({ id, redeId: 1, nome: "Loja " + id, cidade: "Exemplo" });
  }
  for (const alvo of [{}, { variacaoId: 1 }, { produtoId: 1 }]) {
    await s.listaCompras.criar({ produtoBaseId: 1, ...alvo, quantidade: "1", unidade: "KG", comprado: false });
  }
  const lista = await s.listaCompras.listar();
  const linha = {
    selecionada: true, produtoId: 1, codigo: "001", memorizar: true, descricao: "GR A",
    quantidade: "0.375", precoUnitario: "3", totalFiscalCentavos: 112
  };
  const dados = {
    cabecalho: { estabelecimentoId: 1, data: "2026-01-01" },
    linhas: [linha, { selecionada: false, memorizar: true, codigo: "999" }]
  };
  const a = await s.rascunho.salvar(dados);
  ok(await s.gastos() === 0, "rascunho fora dos gastos");
  await rejeitar(() => s.estabelecimentos.excluir(1), "estabelecimento do rascunho");
  const disputa = await Promise.allSettled([
    s.rascunho.salvar(dados, a.revisao), t.rascunho.salvar(dados, a.revisao)
  ]);
  ok(disputa.filter(x => x.status === "fulfilled").length === 1, "concorrência");
  await rejeitar(() => s.rascunho.finalizar(a.revisao), "revisão antiga");
  const b = await t.rascunho.obter();
  const excluir = IDBObjectStore.prototype.delete;
  let atingiu = false;
  IDBObjectStore.prototype.delete = function (id) {
    const pedido = excluir.call(this, id);
    if (this.name === "rascunhos") pedido.onsuccess = () => {
      atingiu = true;
      this.transaction.abort();
    };
    return pedido;
  };
  try {
    await rejeitar(() => s.rascunho.finalizar(b.revisao), "rollback");
    ok(atingiu, "aborto tardio");
  } finally {
    IDBObjectStore.prototype.delete = excluir;
  }
  const compra = await s.rascunho.finalizar(b.revisao);
  await rejeitar(() => t.rascunho.finalizar(b.revisao), "dupla finalização");
  ok((await s.identificacoesFiscais.listar()).length === 1, "ignorar desmarcado");
  ok(!(await s.identificar(1, linha)).revisar, "vínculo confirmado");
  ok((await s.identificar(2, linha)).candidatos.length === 0, "escopo por unidade");
  ok((await s.identificar(1, { ...linha, descricao: "OUTRO" })).revisar, "descrição divergente");
  ok(JSON.stringify(await s.listaCompras.listar()) === JSON.stringify(lista), "lista independente");
  ok(await s.gastos() === 112, "centavos fiscais");
  const c = await s.rascunho.salvar(dados);
  dados.linhas[0].precoUnitario = "2";
  dados.cabecalho = { estabelecimentoId: 2, data: "2026-02-01" };
  const corrigido = await t.rascunho.salvar(dados, c.revisao);
  await s.rascunho.finalizar(corrigido.revisao);
  ok(await s.gastos({ mes: "2026-02" }) === 75, "correção");
  ok(await s.gastos({ redeId: 1 }) === 187, "rede");
  ok(await s.gastos({ estabelecimentoId: 1 }) === 112, "unidade");
  await s.produtos.atualizar({ id: 1, produtoBaseId: 2, venda: produto.venda });
  ok((await s.listaCompras.listar()).find(x => x.produtoId).produtoBaseId === 2, "reclassificação");
  const h = await s.historico({ produtoId: 1 });
  ok(h[0].data === "2026-02-01" && h[0].apresentacao.base === "Grão A", "histórico");
  await rejeitar(() => s.produtos.excluir(1), "produto em uso");
  await s.excluirCompra(compra.id);
  ok(await s.gastos() === 75, "exclusão seletiva");
  const generico = lista.find(x => !x.produtoId && !x.variacaoId);
  await s.marcar(generico.id, true);
  const plano = await s.planejar();
  ok(plano.grupos.length === 2 && plano.pendentes === 2 && plano.estimados === 1 &&
    plano.estimativaCentavos === 200, "agrupamento e cobertura");
  const novo = await s.rascunho.salvar({
    cabecalho: { estabelecimentoId: 1, data: "2026-03-01" },
    linhas: [{ selecionada: true, quantidade: "1", precoUnitario: "12" }]
  });
  await rejeitar(() => s.rascunho.finalizar(novo.revisao, {
    produtosPorLinha: { 0: { produtoBaseId: 99, venda: "UN" } }
  }), "cadastro integrado inválido");
  const pacote = await s.rascunho.finalizar(novo.revisao, {
    produtosPorLinha: { 0: { id: 88, produtoBaseId: 2, venda: "UN",
      conteudo: { quantidade: "8", unidade: "UN" } } }
  });
  const pedido = await s.listaCompras.criar({ produtoBaseId: 2, produtoId: 88,
    quantidade: "9", unidade: "UN", comprado: false });
  ok((await s.planejar()).estimativaCentavos === 2600, "duas embalagens inteiras");
  await s.listaCompras.excluir(pedido.id);
  await s.excluirCompra(pacote.id);
  db.close();
  outra.close();
  const reaberta = await bancoV2.abrir(nome);
  ok(await servicosV2(reaberta).gastos() === 75, "persistência");
  const legado = await bancoV2.exportar(reaberta);
  legado.dados.pendenciasMigracao.push({ id: 10, tipo: "compras", motivo: "Sem itens",
    registroV1: { id: 10, data: "2026-04-01", estabelecimentoId: 2, valorTotal: 2 } });
  await bancoV2.restaurar(reaberta, legado);
  const u = servicosV2(reaberta);
  const pendente = await u.rascunho.salvar({
    cabecalho: { data: "2026-04-01", estabelecimentoId: 2 },
    linhas: [{ selecionada: true, produtoId: 1, quantidade: "1", precoUnitario: "2" }]
  });
  const resolvida = await u.rascunho.finalizar(pendente.revisao, {}, 10);
  ok(resolvida.id === 10 && !(await u.pendencias()).length && await u.gastos() === 275,
    "resolver pendência sem dupla contagem");
  reaberta.close();
}
