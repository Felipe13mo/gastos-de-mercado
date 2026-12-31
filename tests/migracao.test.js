const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { converter, preparar, validarV2, centavos } = require("../js/db/migracaoV2.js");

const modelo = JSON.parse(fs.readFileSync("docs/MODELO_V2.md", "utf8").split("```json")[1].split("```")[0]);
const original = {
  produtosBase: [{ id: 1, nome: "Chá", categoria: "Bebidas" }],
  produtos: [{ id: 2, produtoBaseId: 1, unidadePreco: "Kg", marca: "A", ean: "001" }],
  estabelecimentos: [{ id: 3, nome: "Loja A", cidade: "Cidade" }],
  compras: [4, 5].map(id => ({ id, data: "2026-02-01", estabelecimentoId: 3, valorTotal: 2 })),
  itensCompra: [{ id: 6, compraId: 4, produtoId: 2, quantidade: 0.375, valorUnitario: 3 }],
  listaCompras: [{ id: 7, produtoBaseId: 1, quantidade: 2, unidade: "Unidade", comprado: false }]
};

test("prévia determinística, preservação dos IDs e do legado sem itens", () => {
  const copia = structuredClone(original);
  const resultado = preparar({ aplicativo: modelo.aplicativo, versao: 1, dados: copia });
  assert.deepEqual(copia, original);
  assert.deepEqual(resultado, converter(original));
  const { dados, relatorio } = resultado;
  assert.deepEqual(relatorio.meses["2026-02"], { anterior: 400, calculado: 113, pendentes: 1 });
  assert.equal(relatorio.compras[1].calculado, null);
  assert.deepEqual(dados.pendenciasMigracao[0].registroV1, original.compras[1]);
  assert.equal(dados.produtos[0].ean, "001");
  assert.equal(dados.itensCompra[0].apresentacao.marca, "A");
  assert.equal(dados.compras[0].id, 4);
  assert.equal(dados.compras[0].valorTotal, undefined);
  assert.deepEqual(preparar(JSON.parse(JSON.stringify({ ...modelo, dados }))).dados, dados);
});

test("precisão, limites e conservação do total fiscal", () => {
  assert.equal(centavos("0.375", "3"), 113);
  assert.equal(centavos("1", "1.005"), 101);
  assert.equal(centavos("1000", "0.000005"), 1);
  for (const args of [["0", "1"], ["1.0001", "2"], ["1", "1.0000001"], ["1", "-1"],
    ["9999999999999999", "1"]]) assert.throws(() => centavos(...args));
  const dados = preparar(modelo).dados;
  Object.assign(dados.itensCompra[0], { origemTotal: "fiscal", totalCentavos: 649 });
  assert.equal(validarV2(dados).get(5), 649);
});

test("unidades disponíveis na v1", () => {
  for (const [unidade, sigla] of Object.entries({ Kg: "KG", g: "G", Litro: "L", ml: "ML", Unidade: "UN" })) {
    const copia = structuredClone(original);
    copia.produtos[0].unidadePreco = copia.listaCompras[0].unidade = unidade;
    const { dados } = converter(copia);
    assert.equal(dados.produtos[0].venda, sigla);
    assert.equal(dados.listaCompras[0].unidade, sigla);
  }
});

test("rejeita perda silenciosa, referências inválidas e versões desconhecidas", () => {
  for (const alterar of [
    d => d.produtos.push(d.produtos[0]), d => d.compras[0].data = "2025-02-29",
    d => d.produtos[0].extra = 1, d => d.itensCompra[0].produtoId = "2",
    d => d.listaCompras[0].unidade = "???", d => d.produtosBase[0].id = 0,
    d => d.itensCompra[0].quantidade = -1, d => d.compras[0].estabelecimentoId = 99
  ]) {
    const d = structuredClone(original);
    alterar(d);
    assert.throws(() => converter(d));
  }
  assert.throws(() => preparar({ ...modelo, versao: 3 }));
  for (const alterar of [
    d => d.categorias.push({ id: 1, nome: "A", paiId: 1 }),
    d => d.itensCompra.pop(), d => d.itensCompra[0].totalCentavos++,
    d => d.listaCompras[0].variacaoId = 99,
    d => d.rascunhos.push({ id: 2, revisao: 1, cabecalho: {}, linhas: [] }),
    d => d.identificacoesFiscais.push(...[1, 2].map(id =>
      ({ id, estabelecimentoId: 4, produtoId: 3, codigo: "123" })))
  ]) {
    const d = structuredClone(modelo.dados);
    alterar(d);
    assert.throws(() => validarV2(d));
  }
});
