# Tarefa 004 — Fluxos de uso e requisitos

Este documento orienta mudanças futuras. O [contexto técnico](../PROJECT_CONTEXT.md) descreve o aplicativo atual. A definição do esquema e a migração ficam para a próxima etapa.

## Rotina e objetivos

A lista é preparada com antecedência e consultada no supermercado. Em casa, o usuário registra pelo celular os itens do cupom que entram nos gastos de mercado. As prioridades são acompanhar os gastos mensais, consultar os últimos preços por estabelecimento, planejar a compra e reduzir a digitação. Os fluxos locais devem funcionar offline.

## Lista de compras

Manter **uma lista contínua**, agrupada por categoria e subcategoria. O usuário edita a mesma lista entre visitas e decide o que manter, remover ou desmarcar. Itens sem classificação devem permanecer acessíveis.

1. Pesquisar e incluir uma necessidade genérica, uma variação ou um produto específico. Informar quantidade e unidade sem exigir marca para itens genéricos.
2. Permitir a consulta do histórico de preços a partir da lista.
3. Marcar ou desmarcar com um toque. Essa ação altera apenas a marcação, sem pedir preço, escolher marca, gerar despesa ou excluir o item.
4. Preservar a lista e as marcações após fechar e reabrir o aplicativo. Importar um cupom ou finalizar uma compra não identifica, marca nem remove itens da lista.

Ficam fora do escopo listas múltiplas, sugestões de recompra por recorrência e sincronização automática entre cupom e lista.

A estimativa deve indicar quantos itens têm referência de preço compatível. Exemplo fictício — se uma caixa de 12 unidades custa R$ 18, pedir 12 unidades corresponde a uma caixa. Sem conversão confiável entre o pedido e a apresentação, indicar ausência de estimativa. A regra de escolha entre preços e o tratamento de itens marcados ainda precisam ser definidos.

## Catálogo e cadastro pelo celular

O produto base surgiu como filtro para reduzir a rolagem de seletores. O uso de níveis diferentes de detalhe tornou difícil localizar e classificar produtos. Permitir pesquisa direta por termos do nome, tipo, marca, complemento e código, sem percorrer uma sequência obrigatória de seletores.

| Conceito | Uso proposto | Exemplo fictício |
| --- | --- | --- |
| Produto base | Necessidade geral, com classificação herdada pelo produto | Chá |
| Variação opcional | Tipo que pode ser solicitado independentemente da marca | Camomila |
| Produto comercial | Apresentação efetivamente adquirida | Chá de camomila Marca A, caixa com 15 sachês |
| Identificação fiscal | Como o estabelecimento descreve ou codifica o produto | CHA CAM A 15 |

Para alimentos identificáveis, usar o alimento como base e o preparo como variação. Reservar uma base de mistura para combinações. Registros ambíguos exigem revisão. Permitir reclassificação sem perder vínculos, quantidades, preços e características históricas da apresentação.

Proposta de cadastro integrado — selecionar ou criar a base no próprio formulário, manter os campos já preenchidos ao retornar, permitir variação, marca, complemento e EAN opcionais. Separar unidade de venda de conteúdo da embalagem. Evitar somar componentes diferentes de kits para comparar preços. Ao criar um produto durante a compra, voltar com ele selecionado.

## Estabelecimentos e preços

Permitir consultas por unidade e por rede. Distinguir unidades de mesmo nome por cidade e identificação local. O CNPJ é opcional. Apresentar preços finais em ordem cronológica decrescente, com data, estabelecimento, unidade de medida e identificação do produto. Distinguir variedades e apresentações incompatíveis.

## Registro de compras

1. Selecionar estabelecimento e data. A chave da NFC-e é opcional. Permitir copiar a chave e abrir a consulta oficial quando online. A URL genérica do portal não garante acesso direto ao documento.
2. Adicionar itens manualmente ou colar apenas o texto dos itens da NFC-e. Aceitar quantidades fracionárias, vírgula decimal, variações de unidades, códigos internos e linhas repetidas. Preservar a quantidade total de ocorrências. Sinalizar linhas incompletas para revisão.
3. Permitir desmarcar itens antes de identificar os produtos. Omiti-los da gravação e dos gastos sem solicitar justificativa ou criar cadastros e associações.
4. Tocar no item para corrigir o preço final. Usar o preço efetivamente pago no histórico. Dispensar preço original permanente, desconto geral e forma de pagamento.
5. Calcular a compra pela soma dos totais finais dos itens incluídos, sem armazenar um total independente da compra. Respeitar os centavos do total fiscal de cada linha importada até uma alteração de preço ou quantidade. A conferência opcional com o cupom é uma proposta.
6. Permitir retomar um rascunho após interrupção. Mantê-lo fora das estatísticas e do histórico de preços até a finalização. Finalizar atomicamente, sem duplicar registros em caso de falha e nova tentativa.

### Proposta de reconhecimento fiscal

Consultar EAN válido e vínculos de código ou descrição fiscal pelo estabelecimento. Um código interno pode apontar para produtos diferentes em lojas distintas. Em caso de conflito ou semelhança textual, pedir confirmação. Oferecer a memorização do vínculo confirmado para compras futuras e permitir corrigi-lo. A política de compartilhamento entre unidades da mesma rede permanece aberta. Reconhecer produtos do catálogo é independente da marcação da lista.

## Pendências para a modelagem

- Definir os campos obrigatórios, a classificação inicial e a representação de variações e embalagens, sem exigir um formulário por entidade.
- Avaliar o limite de rascunhos ativos, a recuperação por backup e se será permitida finalização sem detalhamento.
- Aplicar a soma dos itens também ao histórico. Antes de migrar, comparar os valores anteriores e recalculados por compra e mês. Destacar compras sem itens para decisão explícita, sem zerar ou descartar valores silenciosamente.
- Planejar versões independentes do IndexedDB e do JSON, importação de backups anteriores, reversão e ensaios com dados fictícios conforme o [roadmap](ROADMAP.md).

## Cenários de aceitação para implementação futura

| Situação | Resultado esperado |
| --- | --- |
| Marcar um item offline, reabrir e editar outro do mesmo grupo | Manter ambos e suas marcações independentes |
| Importar um produto também presente na lista e finalizar | Lista idêntica antes e depois, sem sugestões recorrentes |
| Desmarcar uma linha desconhecida e corrigir outra de R$ 9 para R$ 7 | Apenas R$ 7 entram na compra de duas linhas, sem cadastrar a linha ignorada |
| Interromper o lançamento e retomar | Rascunho disponível, com uma única contabilização após finalizar |
| Reclassificar uma apresentação | Histórico consultável com os preços e quantidades da época |
