# Tarefa 005 — Proposta do modelo e da migração v2

Em revisão. O aplicativo continua em IndexedDB 1 e JSON 1. Esta proposta detalha os [requisitos](REQUISITOS.md) e deve ser validada antes da implementação. Todos os exemplos são fictícios.

## Relações propostas

```mermaid
erDiagram
  categorias o|--o{ categorias : agrupa
  categorias o|--o{ produtosBase : classifica
  produtosBase ||--o{ variacoes : possui
  produtosBase ||--o{ produtos : identifica
  variacoes o|--o{ produtos : especifica
  redes o|--o{ estabelecimentos : agrupa
  estabelecimentos ||--o{ compras : recebe
  estabelecimentos ||--o{ identificacoesFiscais : delimita
  produtos ||--o{ identificacoesFiscais : reconhecido
  compras ||--|{ itensCompra : contem
  produtos ||--o{ itensCompra : adquirido
  produtosBase ||--o{ listaCompras : solicita
  variacoes o|--o{ listaCompras : restringe
  produtos o|--o{ listaCompras : seleciona
```

Rascunho e pendências de migração são documentos separados, fora dos relatórios. As relações opcionais da lista obedecem às restrições abaixo. Cada coleção corresponde a um store com keyPath `id`. Manter IDs existentes como inteiros positivos seguros, únicos por coleção. Novos registros usam add e tratam colisão sem sobrescrever. Campos com ? podem ser omitidos. Demais campos obrigatórios. Referências terminadas em Id têm o mesmo tipo da chave referenciada. Nomes e demais textos são strings.

## Campos e decisões

| Store | Campos além de id | Regras |
|---|---|---|
| categorias | nome, paiId? | Dois níveis em um store. Pai deve ser raiz. Proibir ciclos e nomes equivalentes entre irmãos. |
| produtosBase | nome, categoriaId? | Categoria ou subcategoria. Sem vínculo fica visível em “Sem classificação”. |
| variacoes | produtoBaseId, nome | Nome único por base. Uma variedade pode atender a várias marcas. |
| produtos | produtoBaseId, variacaoId?, marca?, complemento?, ean?, venda, conteudo?, kit? | venda em UN, KG, G, L ou ML conforme o cadastro legado. EAN textual, com zeros iniciais. kit booleano impede comparação automática de componentes diferentes. |
| redes | nome | Compartilhamento de rede explícito. |
| estabelecimentos | nome, cidade, unidade?, redeId?, cnpj? | CNPJ textual opcional e único quando presente. Nome fantasia para pesquisa. |
| identificacoesFiscais | estabelecimentoId, produtoId, codigo?, descricao? | Exigir ao menos um dos dois textos. Código exato por unidade, sem remover zeros. |
| compras | estabelecimentoId, data, descricao?, chaveNfce? | Somente finalizadas. Data civil AAAA-MM-DD. Chave opcional de 44 dígitos validada e única. Sem total persistido. |
| itensCompra | compraId, produtoId, quantidade, precoUnitario, totalCentavos, origemTotal, apresentacao | Quantidade e preço decimais como texto. Total inteiro seguro. Origem calculado ou fiscal. |
| listaCompras | produtoBaseId, variacaoId?, produtoId?, quantidade, unidade, comprado | Quantidade decimal positiva, unidade UN, KG, G, L ou ML e marcação booleana. |
| rascunhos | revisao, cabecalho, linhas | Proposta de um documento com id 1. Revisão inteira crescente. |
| pendenciasMigracao | tipo, registroV1, motivo | Tipo textual identifica coleção de origem. Objeto original preservado até resolução explícita. |

**Escolhas de modelagem.** Uma categoria com pai evita dois cadastros para a mesma função. Uma variação reutilizável evita repetir a variedade em marcas diferentes. Marca continua como texto com sugestões. O rascunho separado permite salvar linhas ainda sem produto e impede que dados parciais afetem gastos.

- Conteúdo é um objeto com quantidade decimal positiva e unidade da lista. Venda indica como o caixa cobra. Uma caixa de 8 unidades atende ao pedido de 8 unidades com uma caixa. Aceitar conversões entre kg e g ou L e ml. Sem conteúdo confirmado, evitar estimativas entre unidades incompatíveis. Não extrair embalagem automaticamente de texto ambíguo.
- Apresentação é uma cópia histórica com nome da base, nome da variação se houver, marca, complemento, venda e conteúdo conhecidos no lançamento e origem (cadastro ou legado). O ID continua apontando para o catálogo. Reclassificação preserva a cópia. Mudança comercial de embalagem cria outra apresentação com novo produto. Na v1 só é possível reconstruir a partir do cadastro disponível.
- Lista genérica usa apenas a base. Para restringir, adicionar **ou** variação **ou** produto. O alvo deve pertencer à base. Reclassificar um produto da lista exige atualizar sua referência coerentemente. Marcação manual independente das compras. Estimativa proposta para itens pendentes pelo último preço compatível, com data e cobertura. Mostrar ausência de referência se a comparação for insegura.
- Cabeçalho de rascunho aceita os campos parciais da compra. Linhas contêm campos parciais do item, texto fiscal e código opcionais, seleção booleana e confirmação opcional de vínculo. Salvar localmente após edição e conferir revisão para evitar perda entre abas. Omitir linhas desmarcadas e seus vínculos da finalização. Descarte explícito. Não exportar texto integral do cupom.
- Comparar nomes para sugestões com espaços normalizados, sem distinguir caixa ou acentos. Não unir cadastros por similaridade. EAN válido pode identificar o produto. Descrição fiscal isolada sugere candidatos. Memorizar apenas associações confirmadas. Se houver conflito entre EAN, código e descrição, solicitar revisão. Compartilhar códigos entre lojas fica fora da primeira versão.

## Escrita, histórico e precisão

Validar as referências dentro da transação de escrita, incluindo compatibilidade de base e variação. Bloquear exclusão de alvo referenciado, inclusive por rascunho. Na exclusão explícita da compra, remover seus itens na mesma transação. Proibir excluir o último item de uma compra finalizada sem resolver a compra. Finalizar em uma transação que confira a revisão e a chave fiscal, grave novos cadastros, vínculos, compra e itens selecionados e remova o rascunho. Em erro, abortar e manter o rascunho. Atualizar memória após complete.

Indexar chaves estrangeiras para consultar dependências. Criar índices por data de compra e por produto nos itens. Usar índices únicos para chave fiscal, CNPJ e par estabelecimento/código quando preenchidos. Omitir campos ausentes nos índices opcionais. Antes de impor unicidade de EAN, avaliar conflitos legados. Consultar histórico por data decrescente, desempatar por ID, filtrar por unidade ou rede.

Usar ponto decimal sem expoente no JSON. Quantidade positiva com até três casas e preço final não negativo com até seis. Converter em inteiros escalados com BigInt somente em memória. Para milésimos de quantidade e milionésimos de real, arredondar o produto dividido por 10.000.000 ao centavo, com empate para cima. Rejeitar excesso de precisão ou valores fora de faixa. Em importação textual, preservar o total fiscal da linha até editar preço ou quantidade. Recalcular após edição. Guardar só o preço final. Somar centavos das linhas por compra e mês. Exemplo fictício — 0,375 kg a R$ 3,00 resulta em R$ 1,13 pelo cálculo. Se o cupom informar R$ 1,12, preservar os 112 centavos e permitir conferência.

## Contrato JSON 2

Versões do formato e do banco evoluem independentemente. Exemplo mínimo com compra completa. Omitir campos opcionais vazios. Exportar todas as coleções numa leitura consistente, inclusive rascunho e pendências. Manter data de exportação no fuso de São Paulo e avisos de integridade. Revalidar o conteúdo recebido independentemente dos avisos declarados.

```json
{
  "aplicativo": "Gastos de Mercado",
  "versao": 2,
  "dataExportacao": "2026-01-02T12:00:00-03:00",
  "integridade": {"valido": true, "avisos": []},
  "dados": {
    "categorias": [],
    "produtosBase": [{"id": 1, "nome": "Chá"}],
    "variacoes": [{"id": 2, "produtoBaseId": 1, "nome": "Verde"}],
    "produtos": [{"id": 3, "produtoBaseId": 1, "variacaoId": 2, "venda": "UN", "conteudo": {"quantidade": "8", "unidade": "UN"}}],
    "redes": [],
    "estabelecimentos": [{"id": 4, "nome": "Loja A", "cidade": "Cidade Exemplo"}],
    "identificacoesFiscais": [],
    "compras": [{"id": 5, "estabelecimentoId": 4, "data": "2026-01-01"}],
    "itensCompra": [{"id": 6, "compraId": 5, "produtoId": 3, "quantidade": "2", "precoUnitario": "3.25", "totalCentavos": 650, "origemTotal": "calculado", "apresentacao": {"base": "Chá", "variacao": "Verde", "venda": "UN", "conteudo": {"quantidade": "8", "unidade": "UN"}, "origem": "cadastro"}}],
    "listaCompras": [{"id": 7, "produtoBaseId": 1, "quantidade": "8", "unidade": "UN", "comprado": false}],
    "rascunhos": [],
    "pendenciasMigracao": []
  }
}
```

## Migração e recuperação propostas

1. Antes de abrir v2, disponibilizar exportação privada v1 e prévia somente leitura. Verificar versão, tipos, unicidade, referências e limites numéricos. Exibir totais anteriores, novos e diferenças por compra e mês. Não pedir confirmação dentro de uma transação ativa.
2. Usar a mesma transformação determinística para IndexedDB 1 e JSON 1. Preservar seis coleções de origem e IDs dos registros convertidos. Extrair categorias distintas por texto exato, em ordem estável, sem inferir subcategorias. Conservar marcas, complementos, descrições e códigos. Converter Unidade e Kg para UN e KG em venda e lista. Não inferir redes, variantes ou associações. Lista mantém base e marcação. Novas coleções sem fonte começam vazias.
3. Converter quantidade e valorUnitario sem arredondamento intermediário. Calcular linhas legadas pela regra acima. Total anterior serve à prévia. Compra sem itens vai integralmente para pendências, fora dos gastos até revisão, mantendo ID original reservado. Permitir completar os itens posteriormente. Não gerar produto fictício nem apagar o valor anterior. Interromper diante de referências inválidas, campos desconhecidos sem mapeamento ou colisões.
4. Em onupgradeneeded, distinguir instalação limpa de atualização. Reler dados na transação exclusiva e comparar com a prévia aprovada. Em divergência, abortar e refazer a prévia. Criar stores e índices, transformar, validar contagens, vínculos, IDs e somas antes de concluir. Não aguardar rede ou interação durante o upgrade. Tratar blocked e versionchange, fechar conexões antigas e orientar recarga. Abas v1 sem suporte podem exigir fechamento manual.
5. Para JSON 2, validar diretamente. Rejeitar versões desconhecidas antes de escrever. Substituir todas as coleções após confirmação em uma transação, com abort explícito em exceções síncronas. Reabrir e conferir equivalência da exportação. Um aborto durante upgrade preserva v1. Após commit, recuperar pelo backup em ambiente compatível isolado e verificado, preservando antes novas gravações. Não tentar abrir v2 com código v1.
6. Ensaiar com dados fictícios instalação limpa, migração repetida sem duplicar, compra pendente, preços fracionários, cancelamento, falta de espaço, falha na última escrita, duas abas, rascunho concorrente, reimportação e reabertura offline. Bloquear publicação se houver perda de itens, alterações de IDs ou diferenças financeiras não explicadas.

Pontos para validação antes de implementar — pendências sem itens, limite de um rascunho, precisão, estimativa e política de vínculos por unidade. A proposta não inclui compra simplificada sem itens.

## Tarefa 006 — Ensaio isolado

O [conversor](../js/db/migracaoV2.js) e o [adaptador](../js/db/bancoV2.js) são experimentais. A página e o Service Worker continuam carregando apenas a v1. O adaptador só abre e restaura bancos com prefixo `ensaio-v2-`. Nenhuma etapa exige importar arquivos pessoais para executar os testes.

- `migracaoV2.preparar(backup)` aceita v1 ou v2 já interpretado. A v1 gera dados novos e relatório de valores em centavos por compra e mês. Um valor calculado nulo indica pendência. A v2 passa por validação e cópia. A validação cobre o conteúdo das coleções, não autentica documentos fiscais.
- `bancoV2.previa(conexaoV1)` lê as seis coleções numa transação e retorna relatório e uma representação serializada dos dados para detectar alterações. Manter essa representação apenas na memória, sem logs. Fechar a conexão após a prévia. A confirmação pertence à futura interface.
- `bancoV2.abrir(nome, { aprovada, bloqueado, desatualizado })` recebe a prévia aprovada. O upgrade compara a base dentro da transação exclusiva e aborta em caso de alteração ou erro. Sem prévia só permite instalação limpa ou reabertura de v2. O callback de bloqueio deve orientar o fechamento de abas antigas. A conexão v2 fecha em versionchange.
- `bancoV2.exportar(db)` usa o relógio do aplicativo e uma leitura consistente. `bancoV2.restaurar(db, backup)` valida e substitui as doze coleções numa transação. É uma operação interna, sem caixa de confirmação própria. Falhas de validação bloqueiam a exportação experimental. A política de exportação de resgate com avisos deve ser resolvida antes de ativar a v2.
- A v1 aceita g, Litro e ml também na venda de produtos. O ensaio preserva essas opções em G, L e ML além de KG e UN, sem alterar o preço nem inferir conversões. Variações, redes e associações começam vazias.
- Antes da ativação, adaptar os repositórios, telas, cache e importação, definir o formato definitivo das linhas parciais de rascunho e concluir as verificações fiscais. Repetir ensaios com quota real, múltiplas abas, Firefox e WebKit. Os testes atuais simulam erros de gravação e uma conexão bloqueadora em Chromium.

Executar da raiz com Node 20 ou superior e com o ambiente Playwright descrito no [README](../README.md).

```sh
node --test tests/migracao.test.js
python tests/restauracao.py
```

## Tarefa 007 — Serviços de ensaio

Em um perfil descartável, carregar os scripts clássicos na ordem migracaoV2, bancoV2, repositoriosV2 e servicosV2. Os arquivos estão em js/db, exceto o último em js/services. Usar uma conexão aberta por bancoV2 com prefixo ensaio-v2-. Nenhum deles integra a página ou o cache v1.

```js
const conexao = await bancoV2.abrir("ensaio-v2-exemplo");
const servicos = servicosV2(conexao);
const loja = await servicos.estabelecimentos.criar({ nome: "Loja A", cidade: "Cidade" });
const base = await servicos.produtosBase.criar({ nome: "Chá" });
const produto = await servicos.produtos.criar({ produtoBaseId: base.id, venda: "UN" });
const rascunho = await servicos.rascunho.salvar({
  cabecalho: { estabelecimentoId: loja.id, data: "2026-01-10" },
  linhas: [{ selecionada: true, produtoId: produto.id, quantidade: "2", precoUnitario: "3.25" }]
});
await servicos.rascunho.finalizar(rascunho.revisao);
await servicos.gastos({ mes: "2026-01" }); // 650 centavos em uma base inicialmente vazia
conexao.close();
```

- Categorias, bases, variações, produtos, redes, estabelecimentos, identificações fiscais e lista oferecem listar, criar, atualizar (registro completo) e excluir. Reclassificar produto ajusta referências específicas da lista. Mudanças de embalagem exigem outro produto. Vínculos pendentes invalidam a transação.
- salvar(dados, revisao) exige a revisão lida por obter para substituir um rascunho. Omitir revisão apenas na criação. descartar e finalizar conferem a revisão. As linhas aceitam totalFiscalCentavos opcional. Ao editar quantidade ou preço da mesma linha, o total volta a ser calculado. A integração deve manter a ordem das linhas e remover o total fiscal ao alterar valores.
- finalizar(revisao, cadastros, pendenciaId) aceita cadastros opcionais de categorias, produtosBase e variacoes com IDs definidos, e produtosPorLinha indexado pela posição original, a partir de zero. Linhas desmarcadas não geram itens ou associações. memorizar exige confirmação da interface. O terceiro argumento é reservado à resolução explícita de uma pendência da mesma data e unidade, reaproveitando o ID legado. A exclusão explícita por excluirCompra remove seus itens.
- identificar recebe a unidade e um objeto com codigo e/ou descricao. Retorna IDs candidatos e a indicação revisar. Confere dígito de EAN, limita códigos internos à unidade e pede revisão de ambiguidades. A interpretação de texto da NFC-e fica para outra etapa.
- historico e gastos admitem filtros produtoId, estabelecimentoId, redeId e mes (AAAA-MM). planejar agrupa a lista e retorna cobertura e estimativa em centavos dos itens pendentes pelo preço compatível mais recente. Para conteúdo contado em UN, a quantidade solicitada representa unidades de conteúdo. Arredondar embalagens para cima. Kits e conversões incertas ficam sem referência. marcar altera somente o indicador de compra.
- O ensaio prioriza validação integral. Cada escrita lê as doze coleções dentro de uma transação e grava somente registros alterados. Avaliar desempenho em celular antes de ativar. Não há sincronização automática das telas entre abas. O controle de revisão protege o rascunho, não a edição simultânea do catálogo.
