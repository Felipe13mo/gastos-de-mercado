# Orientações para este repositório

- Leia [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) integralmente e confira o código atual antes de editar. Atualize o contexto quando os contratos mudarem.
- Parta de develop e direcione os PRs a develop. Preserve main e a produção. Não publique no Pages durante o desenvolvimento.
- Mantenha JavaScript clássico, ordem dos scripts, IDs únicos, atributos data-*, caminhos relativos e a seção oculta de preços. Reutilize js/shared/utils.js. Frameworks e dependências de produção exigem justificativa e aprovação.
- Siga o fluxo módulo → repositório → database.js → IndexedDB. Valide vínculos na transação que realiza a escrita. Agrupe operações indivisíveis e atualize estado e tela após a conclusão da transação. Preserve IDs, compras e preços históricos.
- Revise os cadastros com base no uso real antes de propor outro modelo. Mudanças no banco e no JSON admitem versões independentes. Documente compatibilidade, migração, abortamento e testes conforme o [roadmap](docs/ROADMAP.md).
- Use apenas dados fictícios nos testes. Mantenha exportações reais, credenciais, logs pessoais e capturas privadas fora do checkout. Revise os arquivos preparados com `git diff --cached`. O .gitignore não protege arquivos já rastreados ou cópias com nomes arbitrários.
- Antes do PR, rode `git diff --check`, confira os arquivos alterados e informe verificações e limitações. Para recursos estáticos, confira lista e versão do cache, atualização e reabertura offline em subpasta. Para persistência, confira também a leitura após recarregar e a restauração em perfil isolado.
