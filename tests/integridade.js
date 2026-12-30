async () => {
  const ler = async () => (await obterDadosParaExportacao()).dados;
  const inicial = await ler();
  const antes = JSON.stringify(inicial);
  const memoria = () => JSON.stringify({
    produtosBase, produtos, estabelecimentos, compras, itensCompra, listaCompras
  });
  const estado = memoria();
  window.confirm = () => true;
  window.alert = () => {};
  function limpar() {
    return new Promise(resolve => {
      window.alert = resolve;
      document.querySelector('[data-acao="limpar-dados"]').click();
    });
  }

  async function preservar(acao, tipo) {
    let erro;
    try {
      await acao();
    } catch (e) {
      erro = e;
    }
    if (tipo && !(erro instanceof tipo)) throw new Error("Erro esperado em " + acao);
    if (JSON.stringify(await ler()) !== antes || memoria() !== estado) {
      throw new Error("Alteração parcial em " + acao);
    }
  }

  const item = inicial.itensCompra[0];
  const produto = inicial.produtos[0];
  for (const acao of [
    () => produtosRepository.excluir(2),
    () => estabelecimentosRepository.excluir(3),
    () => produtosBaseRepository.excluir(1),
    () => itensCompraRepository.criar({...item, id: 9, compraId: 99}),
    () => itensCompraRepository.atualizar({...item, produtoId: 99}),
    () => produtosRepository.atualizar({...produto, produtoBaseId: "1"}),
    () => produtosRepository.atualizar({...produto, id: 99}),
    () => listaComprasRepository.criar({id: 9, produtoBaseId: 99}),
    () => comprasRepository.criar({id: 9, estabelecimentoId: 99})
  ]) await preservar(acao, ErroIntegridade);

  // Interrompe a transação depois do evento de sucesso da requisição.
  for (const [metodo, nome, acao, tipo] of [
    ["add", "produtos", () => produtosRepository.criar({...produto, id: 9}), Error],
    ["put", "produtos", () => produtosRepository.atualizar({...produto, marca: "B"}), Error],
    ["delete", "itensCompra", () => excluirCompra(4)],
    ["clear", "listaCompras", () => limpar()],
    ["clear", "listaCompras", () => limparListaCompras()]
  ]) {
    const original = IDBObjectStore.prototype[metodo];
    let abortou = false;
    IDBObjectStore.prototype[metodo] = function (...args) {
      const pedido = original.apply(this, args);
      if (this.name === nome) pedido.addEventListener("success", () => {
        abortou = true;
        this.transaction.abort();
      });
      return pedido;
    };
    try {
      await preservar(acao, tipo);
      if (!abortou) throw new Error("Falha não exercitada em " + acao);
    } finally {
      IDBObjectStore.prototype[metodo] = original;
    }
  }

  await comprasRepository.criar({...inicial.compras[0], id: 8});
  await itensCompraRepository.criar({...item, id: 9, compraId: 8});
  await comprasRepository.excluir(8);
  if (JSON.stringify(await ler()) !== antes) throw new Error("Exclusão seletiva");
  await excluirCompra(4);
  if (compras.length || itensCompra.length || (await ler()).itensCompra.length) {
    throw new Error("Exclusão de compra");
  }
  await produtosRepository.excluir(2);
  await preservarVinculoLista();
  async function preservarVinculoLista() {
    try {
      await produtosBaseRepository.excluir(1);
    } catch (erro) {
      if (erro instanceof ErroIntegridade) return;
      throw erro;
    }
    throw new Error("Base vinculada apenas à lista foi excluída");
  }
  await limparListaCompras();
  await produtosBaseRepository.excluir(1);
  await restaurarDadosAtomico(inicial);
  await limpar();
  if (Object.values(await ler()).some(lista => lista.length) ||
      Object.values(JSON.parse(memoria())).some(lista => lista.length)) {
    throw new Error("Limpeza incompleta");
  }
}
