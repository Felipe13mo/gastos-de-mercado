# Auditoria técnica inicial

Base analisada em develop, commit `7f0ece5`. Inspeção estática dos fluxos de persistência, cadastro, backup e cache. Apenas A1 foi reproduzido em execução, diretamente nas funções, sem passar pela interface. As referências de linha e a reprodução abaixo correspondem à revisão original.

**Atualização da Tarefa 002** — A1 e A6 corrigidos. A validação de A5 agora exige chaves numéricas e cobre também a lista. A revisão dos cadastros e as decisões sobre migração continuam pendentes. A reprodução de A1 agora deve indicar dados inválidos e preservar a compra mesmo ao chamar a camada de banco diretamente. Consulte [os testes](../README.md#testar-a-restauração).

**Atualização da Tarefa 003** — A2, A3 e A4 corrigidos nos fluxos de escrita. A suíte em tests/integridade.js exercita bloqueio de vínculos, exclusão seletiva e abortos tardios. Dados antigos inconsistentes não são modificados automaticamente. A7 e A8 seguem pendentes.

## A1 · Crítico — restauração pode apagar a base mesmo informando erro

[Validação](../js/app.js#L321-L349) exige seis arrays e verifica vínculos, mas aceita um item da lista sem chave. [Restauração](../js/db/database.js#L258-L327) usa uma única transação e aguarda sua conclusão no caminho de sucesso. Porém, após enfileirar os seis clear(), um add() pode lançar uma exceção síncrona. A Promise rejeitada não aborta por si só a transação. As operações já enfileiradas podem ser confirmadas.

**Reprodução em Chromium com Playwright**, em origem descartável, com database.js e a função de validação de app.js carregados. Executar somente em banco temporário vazio.

```js
await db.compras.criar({ id: 1 })
const dados = {
  compras: [], itensCompra: [], produtos: [], produtosBase: [],
  estabelecimentos: [], listaCompras: [{}]
}
console.log(validarIntegridadeDados(dados))
try {
  await restaurarDadosAtomico(dados)
} catch (erro) {
  console.log(erro.name)
}
console.log(await db.compras.listar())
```

Resultado observado em sequência — válido sem avisos, DataError e lista vazia. A compra 1 deveria continuar presente. Validar registros e chaves antes da confirmação e abortar explicitamente a transação em exceções síncronas. Verificar também abortos assíncronos por chave duplicada.

## A2 · Alto — exclusão pode tornar o próprio backup irrestaurável

[Produto](../js/modules/produtos/produtos.js#L723-L755) e [estabelecimento](../js/modules/estabelecimentos/estabelecimentos.js#L69-L86) são excluídos após confirmação sem consultar itens e compras vinculados. Os respectivos repositórios delegam a exclusão diretamente ao banco. O [validador](../js/app.js#L106-L170) aponta referências pendentes. A [exportação](../js/app.js#L181-L207) inclui avisos e a importação recusa o arquivo. Bloquear exclusão vinculada na mesma transação e avaliar arquivamento após revisar os cadastros. Não apagar o histórico em cascata.

## A3 · Alto — operações compostas podem terminar parcialmente

A [exclusão da compra](../js/modules/compras/compras.js#L989-L992) remove [itens em paralelo](../js/db/itensCompraRepository.js#L22-L31) antes de excluir a compra. A [limpeza geral](../js/app.js#L428-L435) também usa Promise.all com [transações individuais](../js/db/database.js#L202-L256). Uma falha tardia pode deixar uma compra sem itens ou apenas parte das coleções vazias. Usar uma transação readwrite por operação lógica e testar falha após a primeira remoção.

## A4 · Alto — sucesso comunicado antes da confirmação

[Criação](../js/db/database.js#L74-L99), [atualização, exclusão e limpeza](../js/db/database.js#L170-L256) resolvem no sucesso da requisição. Se a transação abortar depois, a memória pode divergir do banco. Resolver em complete e tratar abort e error. Comparar tela e leitura persistida após falha induzida.

## A5 · Alto — vínculos aceitos com chaves incompatíveis

Em [app.js, linhas 106–166](../js/app.js#L106-L166), Number equipara "7" a 7 e as condições ignoram vínculos nulos. Já o banco preserva o tipo recebido em add e [busca produtos por número](../js/db/database.js#L383-L387). Um produto com chave textual "7" pode passar na validação de um item que referencia 7 e não ser encontrado por essa consulta. Definir obrigatoriedade por fluxo, verificar tipos e unicidade e tratar colisões na migração sem mesclar registros silenciosamente.

## A6 · Médio — exposição local do backup

[app.js, linhas 361–377](../js/app.js#L361-L377) registra o objeto completo no console inclusive antes da confirmação. Um log compartilhado pode expor compras mesmo após cancelar. Remover o conteúdo pessoal dos diagnósticos e testar cancelamento.

## A7 · Médio — remoção de caches de outros projetos

Na [ativação](../service-worker.js#L38-L49), todo cache da origem com nome diferente do atual é apagado. Outras aplicações em subpastas do mesmo domínio podem perder recursos offline. Restringir a remoção às versões anteriores deste aplicativo e testar com um cache vizinho.

## A8 · Médio — atualização bloqueada por aba antiga

[Abertura do banco](../js/db/database.js#L21-L68) cria stores ausentes e trata close, sem tratar versionchange na conexão ou blocked na abertura. Uma aba antiga pode impedir um upgrade futuro. Fechar a conexão obsoleta, orientar recarga e ensaiar a atualização com duas abas antes de mudar a versão.
