async () => {
  const nome = "ensaio-v2-migracao";
  const exigir = (ok, motivo) => { if (!ok) throw new Error(motivo); };
  async function falha(acao) {
    try { await acao(); } catch (erro) { return erro; }
    throw new Error("Falha esperada");
  }
  const v1 = {
    aplicativo: "Gastos de Mercado", versao: 1,
    dados: {
      produtosBase: [{ id: 1, nome: "Teste", categoria: "Exemplo" }],
      produtos: [{ id: 2, produtoBaseId: 1, unidadePreco: "Kg" }],
      estabelecimentos: [{ id: 3, nome: "Mercado", cidade: "Exemplo" }],
      compras: [4, 5].map(id => ({ id, estabelecimentoId: 3, data: "2026-03-01", valorTotal: 9 })),
      itensCompra: [{ id: 6, compraId: 4, produtoId: 2, quantidade: 2, valorUnitario: 4.5 }],
      listaCompras: [{ id: 7, produtoBaseId: 1, quantidade: 3, unidade: "Kg", comprado: true }]
    }
  };
  function legado() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(nome, 1);
      req.onupgradeneeded = () => {
        for (const [store, linhas] of Object.entries(v1.dados)) {
          const s = req.result.createObjectStore(store, { keyPath: "id" });
          for (const linha of linhas) s.add(linha);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  let db = await legado();
  const antiga = await bancoV2.previa(db);
  const tx = db.transaction("listaCompras", "readwrite");
  v1.dados.listaCompras[0].comprado = false;
  tx.objectStore("listaCompras").put(v1.dados.listaCompras[0]);
  const aprovada = await bancoV2.previa(db);
  db.close();
  const erro = await falha(() => bancoV2.abrir(nome, { aprovada: antiga }));
  exigir(erro.message.includes("prévia"), "prévia desatualizada");

  async function interromper(acao, duplicar) {
    const add = IDBObjectStore.prototype.add;
    let atingiu = false;
    IDBObjectStore.prototype.add = function (linha) {
      if (this.name === "pendenciasMigracao") {
        atingiu = true;
        if (!duplicar) throw new Error("Falha simulada");
        add.call(this, linha);
      }
      return add.call(this, linha);
    };
    try {
      await falha(acao);
      exigir(atingiu, "última gravação não exercitada");
    } finally {
      IDBObjectStore.prototype.add = add;
    }
  }

  for (const duplicar of [false, true]) {
    await interromper(() => bancoV2.abrir(nome, { aprovada }), duplicar);
    db = await legado();
    exigir(db.version === 1 && db.objectStoreNames.length === 6, "esquema anterior");
    exigir((await bancoV2.previa(db)).assinatura === aprovada.assinatura, "dados anteriores");
    db.close();
  }

  const aba = await legado();
  let bloqueou = false;
  db = await bancoV2.abrir(nome, { aprovada, bloqueado() { bloqueou = true; aba.close(); } });
  exigir(bloqueou && db.version === 2, "conexão bloqueada");
  const dados = await bancoV2.lerDados(db);
  exigir(dados.itensCompra[0].totalCentavos === 900 && !dados.listaCompras[0].comprado &&
    dados.pendenciasMigracao[0].id === 5, "conversão");
  db.close();
  db = await bancoV2.abrir(nome);
  const conferir = async esperado => {
    const atual = await bancoV2.lerDados(db);
    for (const k of migracaoV2.storesV2) {
      exigir(JSON.stringify(atual[k]) === JSON.stringify(esperado[k]), k);
    }
  };
  await conferir(dados);
  const backup = JSON.parse(JSON.stringify(await bancoV2.exportar(db)));
  exigir(backup.versao === 2 && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}-03:00$/.test(backup.dataExportacao),
    "versão e formato de data");
  const vazio = migracaoV2.vazio();
  await bancoV2.restaurar(db, { ...v1, versao: 2, dados: vazio });
  for (const duplicar of [false, true]) {
    await interromper(() => bancoV2.restaurar(db, v1), duplicar);
    await conferir(vazio);
  }
  await bancoV2.restaurar(db, v1);
  await conferir(dados);
  await falha(() => bancoV2.restaurar(db, { ...v1, versao: 99 }));
  await conferir(dados);
  db.close();
  db = await bancoV2.abrir("ensaio-v2-instalacao");
  await conferir(vazio);
  await bancoV2.restaurar(db, backup);
  await conferir(dados);
  db.close();
}
