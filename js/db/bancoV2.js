// Adaptador experimental. A abertura do banco em produção permanece em database.js.
const bancoV2 = (() => {
  "use strict";
  const { storesV1, storesV2, converter, validarV2, preparar } = migracaoV2;
  const indices = {
    categorias: ["paiId"], produtosBase: ["categoriaId"], variacoes: ["produtoBaseId"],
    produtos: ["produtoBaseId", "variacaoId", "ean"], estabelecimentos: ["redeId", "cnpj"],
    compras: ["data", "estabelecimentoId", "chaveNfce"], itensCompra: ["produtoId", "compraId"],
    identificacoesFiscais: ["estabelecimentoId", "produtoId", ["estabelecimentoId", "codigo"]],
    listaCompras: ["produtoBaseId", "produtoId", "variacaoId"]
  };

  function esquema(db, tx) {
    for (const nome of storesV2) {
      const store = db.objectStoreNames.contains(nome)
        ? tx.objectStore(nome) : db.createObjectStore(nome, { keyPath: "id" });
      if (store.keyPath !== "id" || store.autoIncrement) throw new Error("Esquema incompatível");
      for (const campo of indices[nome] || []) {
        const composto = Array.isArray(campo);
        store.createIndex(composto ? "codigoPorUnidade" : campo, campo, {
          unique: composto || campo === "cnpj" || campo === "chaveNfce"
        });
      }
    }
  }

  // Somente requisições da própria transação entre leitura e escrita.
  function ler(tx, nomes, pronto) {
    const dados = {};
    let restantes = nomes.length;
    for (const nome of nomes) {
      const pedido = tx.objectStore(nome).getAll();
      pedido.onsuccess = () => {
        dados[nome] = pedido.result;
        if (--restantes === 0) pronto(dados);
      };
    }
  }

  function gravar(tx, dados) {
    for (const nome of storesV2) {
      const store = tx.objectStore(nome);
      store.clear();
      for (const registro of dados[nome]) store.add(registro);
    }
  }

  function transacionar(db, nomes, modo, executar) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(nomes, modo);
      let resultado, causa;
      tx.oncomplete = () => resolve(resultado);
      tx.onabort = () => reject(causa || tx.error || new Error("Transação cancelada"));
      try {
        executar(tx, valor => { resultado = valor; }, erro => {
          causa = erro;
          tx.abort();
        });
      } catch (erro) {
        causa = erro;
        tx.abort();
      }
    });
  }

  function assinatura(dados) {
    return JSON.stringify(storesV1.map(nome => dados[nome]));
  }

  async function previa(db) {
    if (db.version !== 1) throw new Error("Prévia requer v1");
    const dados = await transacionar(db, storesV1, "readonly", txLerV1);
    return { assinatura: assinatura(dados), relatorio: converter(dados).relatorio };
  }

  function txLerV1(tx, pronto) {
    ler(tx, storesV1, pronto);
  }

  function abrir(nome, { aprovada, bloqueado, desatualizado } = {}) {
    if (!nome.startsWith("ensaio-v2-")) throw new Error("Use um banco de ensaio");
    return new Promise((resolve, reject) => {
      let causa;
      const pedido = indexedDB.open(nome, 2);
      pedido.onblocked = () => bloqueado?.();
      pedido.onerror = () => reject(causa || pedido.error);
      pedido.onupgradeneeded = evento => {
        const db = pedido.result;
        const tx = pedido.transaction;
        function cancelar(erro) {
          causa = erro;
          tx.abort();
        }
        try {
          if (evento.oldVersion === 0) {
            if (aprovada) throw new Error("Base da prévia ausente");
            esquema(db, tx);
            return;
          }
          if (!aprovada || db.objectStoreNames.length !== storesV1.length) {
            throw new Error("Prévia ou esquema incompatível");
          }
          ler(tx, storesV1, dados => {
            try {
              if (assinatura(dados) !== aprovada.assinatura) throw new Error("Refaça a prévia");
              const novo = converter(dados).dados;
              esquema(db, tx);
              gravar(tx, novo);
            } catch (erro) {
              cancelar(erro);
            }
          });
        } catch (erro) {
          cancelar(erro);
        }
      };
      pedido.onsuccess = () => {
        const db = pedido.result;
        db.onversionchange = () => {
          db.close();
          desatualizado?.();
        };
        resolve(db);
      };
    });
  }

  async function lerDados(db) {
    const dados = await transacionar(db, storesV2, "readonly", (tx, pronto) => ler(tx, storesV2, pronto));
    validarV2(dados);
    return dados;
  }

  async function exportar(db) {
    return {
      aplicativo: "Gastos de Mercado", versao: 2,
      dataExportacao: dataHoraSaoPaulo(),
      integridade: { valido: true, avisos: [] },
      dados: await lerDados(db)
    };
  }

  async function restaurar(db, backup) {
    if (!db.name.startsWith("ensaio-v2-") || db.version !== 2) throw new Error("Banco incompatível");
    const { dados } = preparar(backup);
    await transacionar(db, storesV2, "readwrite", tx => gravar(tx, dados));
  }

  // O callback é síncrono. A leitura e a validação pertencem à mesma
  // transação exclusiva que aplica somente as diferenças por chave.
  async function alterar(db, mutacao) {
    if (!db.name.startsWith("ensaio-v2-") || db.version !== 2) throw new Error("Banco incompatível");
    return transacionar(db, storesV2, "readwrite", (tx, pronto, cancelar) => {
      ler(tx, storesV2, dados => {
        try {
          const anteriores = {};
          for (const nome of storesV2) {
            anteriores[nome] = new Map(dados[nome].map(x => [x.id, JSON.stringify(x)]));
          }
          const resultado = mutacao(dados);
          if (resultado?.then) throw new Error("Mutação assíncrona");
          validarV2(dados);
          for (const nome of storesV2) {
            const store = tx.objectStore(nome);
            const antes = anteriores[nome];
            const atuais = new Set(dados[nome].map(x => x.id));
            for (const id of antes.keys()) {
              if (!atuais.has(id)) store.delete(id);
            }
            for (const x of dados[nome]) {
              if (!antes.has(x.id)) store.add(x);
              else if (antes.get(x.id) !== JSON.stringify(x)) store.put(x);
            }
          }
          pronto(resultado);
        } catch (erro) {
          cancelar(erro);
        }
      });
    });
  }

  return Object.freeze({ alterar, previa, abrir, lerDados, exportar, restaurar });
})();
