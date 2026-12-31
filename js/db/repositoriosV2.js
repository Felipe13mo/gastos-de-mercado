// Os repositórios de escrita só existem durante a transação.
function repositoriosV2(conexao) {
  function colecoes(dados) {
    function repositorio(nome) {
      const linhas = dados[nome];
      function indice(id) {
        const i = linhas.findIndex(x => x.id === id);
        if (i < 0) throw new Error("Registro inexistente em " + nome);
        return i;
      }
      return {
        listar: () => structuredClone(linhas),
        buscar: id => structuredClone(linhas[indice(id)]),
        criar(campos) {
          const id = campos.id ?? gerarId();
          if (linhas.some(x => x.id === id)) throw new Error("ID repetido em " + nome);
          const novo = { ...structuredClone(campos), id };
          linhas.push(novo);
          return structuredClone(novo);
        },
        atualizar(registro) {
          linhas[indice(registro.id)] = structuredClone(registro);
          return structuredClone(registro);
        },
        excluir(id) {
          linhas.splice(indice(id), 1);
        }
      };
    }
    return Object.fromEntries(migracaoV2.storesV2.map(nome => [nome, repositorio(nome)]));
  }

  // IDs independentes do relógio e da ordem de inclusão. Colisões abortam o lote.
  function gerarId() {
    const [alto, baixo] = crypto.getRandomValues(new Uint32Array(2));
    return (alto & 0xfffff) * 4294967296 + baixo + 1;
  }

  return {
    ler: () => bancoV2.lerDados(conexao),
    escrever: executar => bancoV2.alterar(conexao, dados => executar(colecoes(dados)))
  };
}
