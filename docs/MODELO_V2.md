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
| produtos | produtoBaseId, variacaoId?, marca?, complemento?, ean?, venda, conteudo?, kit? | venda em UN ou KG na primeira versão. EAN textual, com zeros iniciais. kit booleano impede comparação automática de componentes diferentes. |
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
