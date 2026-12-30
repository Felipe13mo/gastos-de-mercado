const DB_CONFIG = {
  nome: "GastosDeMercado",
  versao: 1,

  stores: {
    produtos: "produtos",
    produtosBase: "produtosBase",
    estabelecimentos: "estabelecimentos",
    compras: "compras",
    itensCompra: "itensCompra",
    listaCompras: "listaCompras"
  }
};

let bancoDB = null;


/*
 * Abre o banco
 */
function abrirBanco() {
  return new Promise((resolve, reject) => {

    if (bancoDB) {
      resolve(bancoDB);
      return;
    }

    const request = indexedDB.open(
      DB_CONFIG.nome,
      DB_CONFIG.versao
    );

    request.onupgradeneeded = event => {

      const db = event.target.result;

      Object.values(DB_CONFIG.stores).forEach(nomeStore => {

        if (!db.objectStoreNames.contains(nomeStore)) {

          db.createObjectStore(nomeStore, {
            keyPath: "id"
          });

        }

      });

    };

    request.onsuccess = event => {

      bancoDB = event.target.result;

      bancoDB.onclose = () => {
        bancoDB = null;
      };

      resolve(bancoDB);
    };

    request.onerror = () => {
      reject(request.error);
    };

  });
}


// As mesmas relações orientam a escrita, a exclusão e a validação do backup.
const vinculosDB = [
  ["produtos", "produtoBaseId", "produtosBase"],
  ["compras", "estabelecimentoId", "estabelecimentos"],
  ["itensCompra", "compraId", "compras"],
  ["itensCompra", "produtoId", "produtos"],
  ["listaCompras", "produtoBaseId", "produtosBase"]
];

class ErroIntegridade extends Error {}

// Enfileirar apenas operações IndexedDB. O sucesso de uma requisição
// ainda pode ser seguido pelo aborto da transação inteira.
async function escrever(stores, executar) {
  const banco = await abrirBanco();
  return new Promise((resolve, reject) => {
    const tx = banco.transaction(stores, "readwrite");
    let causa;
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(causa || tx.error || new Error("Gravação cancelada."));

    function proteger(acao) {
      if (causa) return;
      try {
        acao();
      } catch (erro) {
        causa = erro;
        tx.abort();
      }
    }

    function aoLer(pedido, usar) {
      pedido.onsuccess = () => proteger(() => usar(pedido.result));
    }

    proteger(() => executar(nome => tx.objectStore(nome), aoLer));
  });
}

async function gravarRegistro(nome, dados, editar) {
  const registro = structuredClone(dados);
  if (!Number.isSafeInteger(registro.id) || registro.id <= 0) {
    throw new ErroIntegridade("Identificador inválido.");
  }
  const referencias = vinculosDB.filter(([origem]) => origem === nome);
  const stores = [nome, ...referencias.map(([, , destino]) => destino)];
  await escrever(stores, (store, aoLer) => {
    function exigirRegistro(destino, id) {
      if (!Number.isSafeInteger(id) || id <= 0) {
        throw new ErroIntegridade("Referência inválida.");
      }
      aoLer(store(destino).getKey(id), chave => {
        if (chave === undefined) {
          throw new ErroIntegridade("Cadastro inexistente. Recarregue os dados.");
        }
      });
    }

    if (editar) exigirRegistro(nome, registro.id);
    for (const [, campo, destino] of referencias) {
      exigirRegistro(destino, registro[campo]);
    }
    // As leituras anteriores podem abortar a escrita antes do commit.
    if (editar) store(nome).put(registro);
    else store(nome).add(registro);
  });
  return registro;
}

function criarRegistro(nome, dados) {
  return gravarRegistro(nome, dados, false);
}

function atualizarRegistro(nome, dados) {
  return gravarRegistro(nome, dados, true);
}

/*
 * Busca um registro pelo ID
 */
async function buscarRegistro(storeName, id) {

  const db = await abrirBanco();

  return new Promise((resolve, reject) => {

    const transaction = db.transaction(
      storeName,
      "readonly"
    );

    const store = transaction.objectStore(
      storeName
    );

    const request = store.get(id);

    request.onsuccess = () => {
      resolve(request.result || null);
    };

    request.onerror = () => {
      reject(request.error);
    };

  });
}


/*
 * Lista todos os registros
 */
async function listarRegistros(storeName) {

  const db = await abrirBanco();

  return new Promise((resolve, reject) => {

    const transaction = db.transaction(
      storeName,
      "readonly"
    );

    const store = transaction.objectStore(
      storeName
    );

    const request = store.getAll();

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      reject(request.error);
    };

  });
}


async function excluirRegistro(nome, id) {
  const dependencias = vinculosDB.filter(([, , destino]) => destino === nome);
  const stores = [nome, ...dependencias.map(([origem]) => origem)];
  await escrever(stores, (store, aoLer) => {
    for (const [origem, campo] of dependencias) {
      aoLer(store(origem).getAll(), registros => {
        for (const registro of registros) {
          if (Number(registro[campo]) !== id) continue;
          if (nome === "compras" && origem === "itensCompra") {
            store(origem).delete(registro.id);
          } else {
            throw new ErroIntegridade("Cadastro em uso. A exclusão foi bloqueada para preservar os vínculos.");
          }
        }
      });
    }
    store(nome).delete(id);
  });
  return true;
}

function limparTudo() {
  const nomes = Object.values(DB_CONFIG.stores);
  return escrever(nomes, store => {
    for (const nome of nomes) store(nome).clear();
  });
}

async function restaurarDadosAtomico(dados) {
  const banco = await abrirBanco();
  const nomesStores = Object.values(DB_CONFIG.stores);

  return new Promise((resolve, reject) => {
    const transacao = banco.transaction(nomesStores, "readwrite");
    let erroSincrono;

    transacao.oncomplete = () => resolve();
    transacao.onabort = () => {
      reject(erroSincrono || transacao.error || new Error("Restauração cancelada."));
    };

    try {
      for (const nome of nomesStores) {
        const store = transacao.objectStore(nome);
        store.clear();
        for (const registro of dados[nome]) {
          store.add(registro);
        }
      }
    } catch (erro) {
      // Uma exceção ao enfileirar requisições não desfaz as anteriores.
      erroSincrono = erro;
      transacao.abort();
    }
  });
}

/*
 * API pública da camada DB
 */
const db = {

  limparTudo,

  produtos: {

    listar() {
      return listarRegistros(
        DB_CONFIG.stores.produtos
      );
    },

    buscarPorId(id) {
      return buscarRegistro(
        DB_CONFIG.stores.produtos,
        Number(id)
      );
    },

    criar(dados) {
      return criarRegistro(
        DB_CONFIG.stores.produtos,
        dados
      );
    },

    atualizar(dados) {
      return atualizarRegistro(
        DB_CONFIG.stores.produtos,
        dados
      );
    },

    excluir(id) {
      return excluirRegistro(
        DB_CONFIG.stores.produtos,
        Number(id)
      );
    }

  },


  produtosBase: {

    listar() {
      return listarRegistros(
        DB_CONFIG.stores.produtosBase
      );
    },

    buscarPorId(id) {
      return buscarRegistro(
        DB_CONFIG.stores.produtosBase,
        Number(id)
      );
    },

    criar(dados) {
      return criarRegistro(
        DB_CONFIG.stores.produtosBase,
        dados
      );
    },

    atualizar(dados) {
      return atualizarRegistro(
        DB_CONFIG.stores.produtosBase,
        dados
      );
    },

    excluir(id) {
      return excluirRegistro(
        DB_CONFIG.stores.produtosBase,
        Number(id)
      );
    }

  },


  estabelecimentos: {

    listar() {
      return listarRegistros(
        DB_CONFIG.stores.estabelecimentos
      );
    },

    buscarPorId(id) {
      return buscarRegistro(
        DB_CONFIG.stores.estabelecimentos,
        Number(id)
      );
    },

    criar(dados) {
      return criarRegistro(
        DB_CONFIG.stores.estabelecimentos,
        dados
      );
    },

    atualizar(dados) {
      return atualizarRegistro(
        DB_CONFIG.stores.estabelecimentos,
        dados
      );
    },

    excluir(id) {
      return excluirRegistro(
        DB_CONFIG.stores.estabelecimentos,
        Number(id)
      );
    }

  },


  compras: {

    listar() {
      return listarRegistros(
        DB_CONFIG.stores.compras
      );
    },

    buscarPorId(id) {
      return buscarRegistro(
        DB_CONFIG.stores.compras,
        Number(id)
      );
    },

    criar(dados) {
      return criarRegistro(
        DB_CONFIG.stores.compras,
        dados
      );
    },

    atualizar(dados) {
      return atualizarRegistro(
        DB_CONFIG.stores.compras,
        dados
      );
    },

    excluir(id) {
      return excluirRegistro(
        DB_CONFIG.stores.compras,
        Number(id)
      );
    }

  },


  itensCompra: {

    listar() {
      return listarRegistros(
        DB_CONFIG.stores.itensCompra
      );
    },

    buscarPorId(id) {
      return buscarRegistro(
        DB_CONFIG.stores.itensCompra,
        Number(id)
      );
    },

    criar(dados) {
      return criarRegistro(
        DB_CONFIG.stores.itensCompra,
        dados
      );
    },

    atualizar(dados) {
      return atualizarRegistro(
        DB_CONFIG.stores.itensCompra,
        dados
      );
    },

    excluir(id) {
      return excluirRegistro(
        DB_CONFIG.stores.itensCompra,
        Number(id)
      );
    }

  },


  listaCompras: {
    limpar() {
      return escrever(["listaCompras"], store => store("listaCompras").clear());
    },


    listar() {
      return listarRegistros(
        DB_CONFIG.stores.listaCompras
      );
    },

    buscarPorId(id) {
      return buscarRegistro(
        DB_CONFIG.stores.listaCompras,
        Number(id)
      );
    },

    criar(dados) {
      return criarRegistro(
        DB_CONFIG.stores.listaCompras,
        dados
      );
    },

    atualizar(dados) {
      return atualizarRegistro(
        DB_CONFIG.stores.listaCompras,
        dados
      );
    },

    excluir(id) {
      return excluirRegistro(
        DB_CONFIG.stores.listaCompras,
        Number(id)
      );
    }

  }

};