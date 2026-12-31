# Roadmap de desenvolvimento

A tarefa 001 estabelece a documentação. As fases seguintes são propostas para PRs em develop. A [auditoria](AUDITORIA_TECNICA.md) identifica os riscos por código.

| Ordem | Trabalho | Critério para concluir |
| --- | --- | --- |
| 1 | Automatizar A1 e proteger a restauração. Remover o log A6. | Entrada inválida, cancelamento e aborto deixam as seis coleções intactas e o console sem conteúdo privado. |
| 2 | Corrigir A2–A5 no modelo vigente. Centralizar transações em database.js e coordenar operações pelos repositórios. | Exclusões vinculadas são bloqueadas. Falhas não deixam gravações parciais. O histórico exportado volta a ser importável em uma base limpa. |
| 3 | Revisar cadastros com o usuário. Mapear criação de base dentro do produto, marca, embalagem, unidade, estabelecimento, inclusão de itens e independência entre lista e compra. | Registrar frequência, dificuldades, duplicidades e correções em exemplos fictícios. Validar quais campos são obrigatórios e quais alterações devem preservar a descrição e o preço originais. |
| 4 | Só então propor o modelo, comparar alternativas e planejar migrações, incluindo A8. | Documentar relações, regras de exclusão, precisão, compatibilidade e resultados dos ensaios abaixo antes de alterar a base. |
| 5 | Revisar UI/UX pelos fluxos mais usados, testar em celular e reavaliar a tela de preços. Tratar A7. | Comparar passos e erros nas tarefas observadas. Validar teclado, foco dos modais, histórico, atualização do cache e uso offline em subpasta. |

As tarefas 002 e 003 implementaram as proteções de escrita das etapas 1 e 2. A Tarefa 004 registrou os [fluxos e requisitos](REQUISITOS.md) da etapa 3. A próxima etapa é propor o modelo e a migração, considerando as pendências documentadas. A recuperação de dados legados inconsistentes exige avaliação separada.

## Migração segura

1. Versionar banco e JSON separadamente. Criar amostras fictícias de cada versão suportada e registrar os resultados esperados por ID, data, quantidade, preço e total.
2. Antes da atualização, prever exportação privada verificável na versão anterior. Ensaiar a recuperação em ambiente descartável. Não depender de abrir um banco novo com código antigo.
3. No IndexedDB, aplicar etapas por oldVersion em onupgradeneeded dentro da transação de upgrade. Validar vínculos e abortar em falha. Tratar abas antigas. Verificar que a reabertura não reaplica transformações.
4. No JSON, identificar a versão, recusar versões desconhecidas sem escrita e converter versões suportadas em memória. Validar antes de confirmar a substituição. Preservar o original e interromper em caso de ambiguidade.
5. Comparar as seis coleções, vínculos e histórico após reabrir e após exportar e restaurar. Em falha, verificar a versão e os dados anteriores antes de tentar de novo. Bloquear a entrega se houver diferença não explicada.

## Estratégia de testes automatizados

A Tarefa 002 iniciou a suíte com Playwright para Python em tests/restauracao.py. As demais camadas seguem como proposta. Usar o executor nativo node:test para regras isoláveis e Playwright como ferramenta de desenvolvimento para IndexedDB real, interface e Service Worker. Servir em localhost sob /gastos-de-mercado/ com perfil novo por caso. Usar somente dados sintéticos, sem conexão com produção.

- **Amostra comum** — base Arroz, produto Marca A de 1 kg, lojas A e B, duas compras em datas distintas a R$ 5 e R$ 7 por unidade, dois itens e uma entrada de lista. Fixar IDs e datas. Com duas unidades na primeira compra e uma na segunda, esperar R$ 17 e dois preços históricos distintos.
- **Unidade** — validar chaves ausentes, repetidas e de tipos diferentes, cada vínculo rompido, versão futura, arredondamento e conversões por versão.
- **Integração** — reproduzir A1, forçar aborto após escrita e durante exclusão e limpeza, comparar registros ordenados por ID antes e depois. Testar instalação limpa, upgrade interrompido, nova tentativa e duas abas. Comparar exportação e reimportação desconsiderando somente metadados variáveis.
- **Ponta a ponta** — criar base pelo modal de produto e conferir seleção sem perder campos. Cadastrar compra, editar, consultar histórico e marcar a lista. Esperar controle do Service Worker, cortar a rede, recarregar, registrar outra compra e reabrir. Verificar atualização com cache externo preservado.
- **Automação proposta** — em cada PR para develop executar unidades e Chromium. Antes de migrar, repetir a matriz de versões em Firefox e WebKit. Registrar falhas com exemplos fictícios. Exigir regressões verdes para os fluxos alterados e nenhum desvio de histórico.

A Tarefa 005 apresenta a [proposta de modelo e migração v2](MODELO_V2.md). A implementação depende da revisão das decisões pendentes e dos ensaios com dados fictícios.
