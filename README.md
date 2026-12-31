# Gastos de Mercado

PWA pessoal para organizar a lista de compras, cadastrar produtos e estabelecimentos e acompanhar compras e preços. A tela de preços está temporariamente oculta. O aplicativo funciona sem backend e guarda os dados no navegador, no dispositivo e na origem usados.

## Executar localmente

Na raiz do projeto, com Python 3, execute `python3 -m http.server 8000 --bind 127.0.0.1` e abra [localhost](http://127.0.0.1:8000/). Não há etapa de compilação. Use um perfil separado e dados fictícios.

Para verificar o modo offline, abra o aplicativo com o servidor ativo, aguarde a ativação do Service Worker, recarregue e simule a desconexão nas ferramentas do navegador. Reabra a página e confira se uma compra fictícia continua disponível. Volte ao modo online ao terminar.

## Cuidados com os dados

O Service Worker armazena arquivos do aplicativo. O IndexedDB guarda os registros. Limpar os dados do site pode apagar o histórico. Não há sincronização automática entre navegadores ou origens.

Exporte o JSON para um local privado fora do repositório. Confira `integridade.avisos` e mantenha uma cópia anterior. A importação substitui toda a base. Verifique a cópia em um perfil descartável antes de usá-la. O aplicativo bloqueia a exclusão de cadastros vinculados. Excluir uma compra após confirmação remove também seus itens.

## Testar a restauração

Na raiz, em ambiente Python isolado, execute `python -m pip install playwright`, `python -m playwright install chromium` e `python tests/restauracao.py`. O teste prefere o Chromium do sistema quando disponível. Usa servidor temporário em loopback, perfil descartável e dados fictícios. Verifica validação, cancelamento, reversão por falhas síncronas e assíncronas, importação válida e reabertura offline. Não há dependência nova na aplicação.

## Desenvolvimento

O HTML carrega scripts clássicos em ordem. `js/app.js` coordena a navegação, os módulos em `js/modules/` usam os repositórios em `js/db/` e o estado fica em `js/state/appState.js`. O banco GastosDeMercado e o JSON estão na versão 1, com versões independentes.

Consulte o [contexto](PROJECT_CONTEXT.md), as [orientações de contribuição](AGENTS.md), a [auditoria](docs/AUDITORIA_TECNICA.md) e o [roadmap com proposta de testes](docs/ROADMAP.md). Abra PRs para `develop`. A publicação no GitHub Pages é uma operação separada.

O mesmo comando executa `tests/integridade.js` após a reabertura offline. Ele verifica vínculos, exclusão seletiva de compras, limpeza da lista e da base e abortos após o sucesso de requisições individuais. As operações destrutivas usam apenas o perfil descartável.

## Migração experimental

O [ensaio da v2](docs/MODELO_V2.md#tarefa-006--ensaio-isolado) está separado do aplicativo. Execute `node --test tests/migracao.test.js` para a conversão em memória e `python tests/restauracao.py` para os testes de banco e regressão no Chromium. O aplicativo continua usando e exportando a versão 1.

## Demonstração navegável das tarefas 008 e 009

Acesse [prototipo/index.html](prototipo/index.html) pelo servidor local em `/prototipo/`. A demonstração é uma página separada com ilustração SVG, CSS, JavaScript e dados fictícios. Verde escuro destaca o resumo e as ações principais. A barra inferior dá acesso ao início, à lista, às compras e aos preços.

Experimente **Colar cupom → Usar exemplo → Revisar itens**. Desmarque uma linha, toque no preço da outra e finalize. Confira o resumo de junho de 2026. Abra a lista, marque um item e toque no nome para consultar o histórico. Para testar o cadastro, abra **Nova compra → Produto → Cadastrar produto**.

A página utiliza o banco IndexedDB isolado `ensaio-v2-interface`. As alterações persistem entre recargas na mesma origem. Use dados fictícios nos testes. O menu de configurações exporta e restaura backups do banco aberto e analisa backups v1 ou v2 sem gravá-los. A página não registra Service Worker nem migra o banco do aplicativo.

O catálogo permite cadastrar ou reutilizar uma base, categoria, subcategoria e variação no formulário de produto. Para registrar outro tamanho, copie o produto como nova embalagem. A lista aceita uma base ampla, uma variação ou um produto específico. A edição mantém os nomes registrados nas compras anteriores. Os nomes antigos continuam inteiros até a revisão manual.

A leitura de texto aceita um subconjunto dos itens da NFC-e. Para vincular uma descrição, toque na linha importada, pesquise por nome, marca ou EAN, toque em um resultado de unidade compatível e marque a opção de lembrar na loja. A associação só é salva ao finalizar. O editor mostra o subtotal e, quando disponíveis, os últimos preços na loja escolhida e em outra loja até a data da compra. A busca de vínculo exibe até oito resultados por vez. Digite mais termos para refinar.

Na lista, **Só pendentes** oculta os itens marcados. Toque no nome para conferir a origem da estimativa. **Comparar lojas** usa a última compra compatível em cada estabelecimento para a quantidade planejada. Os totais incluem apenas itens pendentes com referência em ambas as lojas. Confira marca, embalagem e data, especialmente para pedidos genéricos. Os preços refletem compras anteriores e podem ter mudado.

Em **Início → Analisar gastos do mês**, consulte os últimos seis meses e a diferença para o mês anterior. Os valores somam os itens das compras finalizadas. O agrupamento usa a categoria principal atual de cada produto, inclusive após reclassificação. Meses sem registros aparecem como “Sem compras”. A comparação usa os registros disponíveis, mesmo quando o mês ainda está em andamento.

Em **Preços**, selecione um produto para consultar a evolução dos preços e filtrar por loja. A comparação proporcional usa a última compra por produto e loja, com a mesma base, variação e medida compatível. O cálculo considera o conteúdo registrado na compra. Kits e embalagens sem conteúdo informado ficam fora dessa comparação.

Para gerar um HTML autônomo, execute `python prototipo/empacotar.py /tmp/mercado.html`. A abertura local depende do suporte do navegador ao IndexedDB em arquivos locais. Execute `python tests/prototipo.py` para testar a versão empacotada em Chromium offline, sob origem HTTP simulada.

### Revisão local de um backup v1

1. Guarde o original. Em **Configurações → Migração para v2**, escolha o JSON. Confira os totais mensais, divergências e compras sem itens. Estas permanecem em pendências no JSON v2 e ficam fora dos gastos.
2. **Preparar cópia local → Confirmar importação** substitui a cópia anterior em `ensaio-v2-revisao`. Os exemplos e a produção usam outros bancos. Use um perfil de navegador pessoal fora do modo anônimo e mantenha uma exportação antes de substituir a cópia ou limpar o armazenamento.
3. Em **Catálogo → Revisar cadastros antigos**, confira uma base por vez. O reconhecimento de medidas no fim do complemento e de algumas variações é heurístico. Confira especialmente kits e múltiplos. As sugestões começam desmarcadas. Uma confirmação aplica o grupo em uma transação e completa a medida nas apresentações antigas com o mesmo complemento. Preserva o texto histórico, IDs, valores e quantidades. Para desfazer, restaure uma exportação anterior ou reimporte o original, perdendo as edições posteriores.
4. Use **Revisar categorias** para escolher mudanças por tipo de produto. Cada seleção altera a categoria da base inteira, inclusive nos relatórios anteriores. Edite manualmente as exceções pelo catálogo. Exporte o JSON v2 da revisão em **Configurações → Backup e restauração**. Para voltar à cópia na mesma origem, use **Reabrir cópia local**. A cópia fica no navegador sem criptografia adicional. Não compartilhe o JSON nem o envie ao repositório.
