async () => {
  const original = {
    produtosBase: [{id: 1, nome: "Arroz FICTICIO", categoria: "Grãos"}],
    produtos: [{id: 2, produtoBaseId: 1, marca: "A", unidadePreco: "kg", complemento: "", ean: ""}],
    estabelecimentos: [{id: 3, nome: "Loja", cidade: "X", unidade: "A"}],
    compras: [{id: 4, estabelecimentoId: 3, data: "2026-01-01", valorTotal: 10, descricao: ""}],
    itensCompra: [{id: 5, compraId: 4, produtoId: 2, quantidade: 2, valorUnitario: 5}],
    listaCompras: [{id: 6, produtoBaseId: 1, quantidade: 1, unidade: "kg", comprado: false}]
  };
  await abrirBanco();
  await restaurarDadosAtomico(original);
  const backup = await obterDadosParaExportacao();
  const ler = async () => JSON.stringify((await obterDadosParaExportacao()).dados);
  const antes = await ler();
  const novo = structuredClone(backup);
  novo.dados.compras[0].valorTotal = 14;
  novo.dados.itensCompra[0].valorUnitario = 7;

  const semChave = structuredClone(novo.dados);
  delete semChave.listaCompras[0].id;
  const resultado = await restaurarDadosAtomico(semChave).then(
    () => "sucesso", erro => erro.name
  );
  if (resultado !== "DataError" || await ler() !== antes) throw new Error("Registro sem chave");

  for (const modo of ["síncrono", "assíncrono"]) {
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (registro) {
      if (this.name === "listaCompras") {
        if (modo === "síncrono") throw new Error("Falha simulada");
        add.call(this, registro); // segunda inclusão falha por chave repetida
      }
      return add.call(this, registro);
    };
    let falhou = false;
    try {
      await restaurarDadosAtomico(novo.dados);
    } catch {
      falhou = true;
    } finally {
      IDBObjectStore.prototype.add = add;
    }
    if (!falhou || await ler() !== antes) throw new Error("Rollback " + modo);
  }

  let confirmacoes = 0, mensagem;
  window.confirm = () => { confirmacoes++; return false; };
  window.alert = texto => { mensagem = texto; };
  async function importar(objeto) {
    mensagem = "";
    const arquivo = new File([JSON.stringify(objeto)], "teste.json");
    await selecionarArquivoImportacao({target: {files: [arquivo]}});
  }
  for (const alterar of [
    b => delete b.dados.listaCompras[0].id,
    b => b.dados.produtos.push(b.dados.produtos[0]),
    b => b.dados.compras[0].id = "4",
    b => b.dados.itensCompra[0].produtoId = "2",
    b => b.dados.itensCompra[0].compraId = null,
    b => b.dados.produtos[0].produtoBaseId = 99,
    b => b.dados.compras[0].estabelecimentoId = 99,
    b => b.dados.listaCompras[0].produtoBaseId = 99,
    b => b.dados.itensCompra[0].valorUnitario = -1,
    b => b.dados.produtosBase.push(null),
    b => delete b.dados.compras,
    b => b.versao = 2
  ]) {
    const invalido = structuredClone(novo);
    alterar(invalido);
    await importar(invalido);
    if (confirmacoes || !mensagem || await ler() !== antes) throw new Error(String(alterar));
  }
  await importar(novo);
  if (confirmacoes !== 1 || await ler() !== antes) throw new Error("Cancelamento");
  window.confirm = () => true;
  await importar(novo);
  sessionStorage.esperado = JSON.stringify(novo.dados);
  if (!mensagem.includes("sucesso") || await ler() !== sessionStorage.esperado) throw new Error(mensagem);
}
