// Decisões explícitas na cópia de trabalho. Não interpretar nomes de marcas.
const revisaoV2 = (() => {
  function sugestao(base, p) {
    if (
      p.kit ||
      p.variacaoId ||
      p.conteudo ||
      !p.complemento ||
      /\bkit\b/i.test(base.nome)
    )
      return;
    let texto = p.complemento.trim();
    const medida = texto.match(/(?:^|\s)(\d+(?:[.,]\d{1,3})?)\s*(kg|g|ml|l)$/i);
    let conteudo;
    if (medida && p.venda === "UN") {
      const prefixo = texto.slice(0, medida.index).trim();
      if (/[+×/]|\d\s*(?:x|kg|g|ml|l)\b|\bx$/i.test(prefixo)) return;
      const quantidade = Number(medida[1].replace(",", "."));
      if (!(quantidade > 0 && quantidade <= 100000)) return;
      conteudo = {
        quantidade: String(quantidade),
        unidade: medida[2].toUpperCase(),
      };
      texto = prefixo;
    }
    const variacao =
      /^(iogurte|polpa de fruta|sorvete|salgadinho|queijo|leite|biscoito recheado|requeijão|suco)$/i.test(
        base.nome.trim(),
      ) &&
      /^(integral|desnatado|semidesnatado|light|mussarela|prato|cheddar|coco|salada de frutas|frutas vermelhas|ameixa|morango|pêssego|abacaxi|goiaba|maracujá|caju|uva|graviola|chocolate|baunilha|presunto|queijo|cebola|churrasco|flocos|napolitano)$/i.test(
        texto,
      )
        ? texto
        : "";
    if (!conteudo && !variacao) return;
    return { conteudo, variacao, complemento: variacao ? "" : texto };
  }

  function grupos(d) {
    const bases = new Map(d.produtosBase.map((b) => [b.id, b]));
    const mapa = new Map();
    for (const p of d.produtos) {
      const b = bases.get(p.produtoBaseId),
        proposta = sugestao(b, p);
      if (!proposta) continue;
      if (!mapa.has(b.id)) mapa.set(b.id, { base: b, linhas: [] });
      mapa.get(b.id).linhas.push({ p, proposta });
    }
    return [...mapa.values()].sort(
      (a, b) =>
        b.linhas.length - a.linhas.length ||
        a.base.nome.localeCompare(b.base.nome, "pt-BR"),
    );
  }

  function aplicar(d, base, linhas) {
    const atual = grupos(d).find((g) => g.base.id === base.id);
    for (const linha of linhas) {
      const alvo = atual?.linhas.find((x) => x.p.id === linha.p.id);
      if (
        !alvo ||
        atual.base.nome !== base.nome ||
        JSON.stringify(alvo) !== JSON.stringify(linha)
      )
        throw Error("Cadastro alterado. Recarregue para revisar.");
      const {
        p,
        proposta: { conteudo, variacao, complemento },
      } = alvo;
      p.complemento = complemento;
      if (variacao) {
        let v = d.variacoes.find(
          (x) =>
            x.produtoBaseId === base.id &&
            x.nome.trim().toLowerCase() === variacao.toLowerCase(),
        );
        if (!v) {
          v = {
            id: d.variacoes.reduce((n, x) => Math.max(n, x.id), 0) + 1,
            produtoBaseId: base.id,
            nome: variacao,
          };
          d.variacoes.push(v);
        }
        p.variacaoId = v.id;
      }
      if (conteudo) {
        p.conteudo = conteudo;
        for (const x of d.itensCompra) {
          const a = x.apresentacao;
          if (
            x.produtoId === p.id &&
            a.origem === "legado" &&
            !a.conteudo &&
            a.venda === "UN" &&
            a.complemento === linha.p.complemento
          )
            a.conteudo = { ...conteudo };
        }
      }
    }
  }

  const destinos = [
    [
      "Mercearia",
      /^(molho de tomate|vinagre|óleo|azeite|sal|açúcar|farinha de trigo|arroz|feijão|macarrão)$/i,
    ],
    [
      "Laticínios",
      /^(queijo|queijo ralado|leite|requeijão|manteiga|iogurte)$/i,
    ],
    [
      "Frios e embutidos",
      /^(presunto|mortadela|salame|salsicha|linguiça|bacon)$/i,
    ],
    [
      "Utilidades domésticas",
      /^(filtro de papel|papel alumínio|papel toalha|guardanapo|filme plástico|prato descartável|saco de lixo|fósforo|sacola retornável|bobina picotada)$/i,
    ],
    ["Padaria", /^(pão de alho|pão de forma|pão francês|pão de hambúrguer)$/i],
  ];
  function categorias(d) {
    return d.produtosBase.flatMap((b) => {
      const origem = d.categorias.find((c) => c.id === b.categoriaId);
      const destino = destinos.find(([, regex]) =>
        regex.test(b.nome.trim()),
      )?.[0];
      if (
        !destino ||
        origem?.paiId ||
        origem?.nome.trim().toLowerCase() === destino.toLowerCase()
      )
        return [];
      return [
        {
          id: b.id,
          nome: b.nome,
          origem: origem?.nome || "Sem classificação",
          destino,
        },
      ];
    });
  }
  function aplicarCategorias(d, escolhidas) {
    const atuais = categorias(d);
    for (const sugestao of escolhidas) {
      if (!atuais.some((x) => JSON.stringify(x) === JSON.stringify(sugestao)))
        throw Error("A base mudou. Recarregue antes de aplicar.");
      let categoria = d.categorias.find(
        (c) =>
          !c.paiId &&
          c.nome.trim().toLowerCase() === sugestao.destino.toLowerCase(),
      );
      if (!categoria) {
        categoria = {
          id: d.categorias.reduce((n, c) => Math.max(n, c.id), 0) + 1,
          nome: sugestao.destino,
        };
        d.categorias.push(categoria);
      }
      d.produtosBase.find((b) => b.id === sugestao.id).categoriaId =
        categoria.id;
    }
  }
  function revisarCategorias() {
    const propostas = categorias(demo.catalogo);
    modal(
      "Categorias por tipo de produto",
      "<p>A mudança vale para toda a base e reorganiza os gastos anteriores. Confira os destinos antes de salvar.</p>" +
        propostas
          .map(
            (x) =>
              '<label class="row"><input type="checkbox" name="b' +
              x.id +
              '"><span class="grow">' +
              esc(x.nome) +
              "<small>" +
              esc(x.origem) +
              " → " +
              esc(x.destino) +
              "</small></span></label>",
          )
          .join("") +
        submit("Aplicar categorias") +
        btn("review", "Voltar", "link"),
      async (f) => {
        const selecionadas = propostas.filter((x) => f["b" + x.id]);
        if (!selecionadas.length) throw Error("Marque pelo menos uma base.");
        await demo.revisarCategorias(selecionadas);
        render();
        abrir();
      },
    );
  }
  function abrir(id) {
    const qtdCategorias = categorias(demo.catalogo).length;
    const lista = grupos(demo.catalogo);
    const grupo = lista.find((g) => g.base.id === id);
    const totalSugestoes = lista.reduce((n, g) => n + g.linhas.length, 0);
    if (!grupo)
      return modal(
        "Revisar cadastros",
        (qtdCategorias
          ? btn(
              "reviewCategories",
              "Revisar categorias (" + qtdCategorias + ")",
              "soft",
            )
          : "") +
          "<p>" +
          (totalSugestoes === 1
            ? "1 sugestão"
            : totalSugestoes + " sugestões") +
          ". Revise uma base por vez. Para os demais produtos, use a edição do catálogo.</p>" +
          panel(
            lista
              .map((g) =>
                row(
                  "review:" + g.base.id,
                  g.base.nome,
                  g.linhas.length + " para conferir",
                  icon("right"),
                ),
              )
              .join("") || '<p class="pad">Sem sugestões pendentes.</p>',
          ),
      );
    const { base, linhas } = grupo;
    modal(
      base.nome,
      "<p>Marque só as mudanças corretas. O conteúdo também será usado nos preços antigos com o mesmo complemento. Os valores pagos serão mantidos.</p>" +
        btn("selectReview", "Marcar ou desmarcar todos desta base", "soft") +
        linhas
          .map(
            ({ p, proposta: s }) =>
              '<label class="row"><input type="checkbox" name="p' +
              p.id +
              '"><span class="grow">' +
              esc([p.marca, p.complemento].filter(Boolean).join(" · ")) +
              "<small>" +
              esc(
                [
                  s.variacao && "Variação " + s.variacao,
                  s.conteudo &&
                    "Conteúdo " +
                      fmt(Number(s.conteudo.quantidade)) +
                      " " +
                      s.conteudo.unidade.toLowerCase(),
                  s.complemento && "Manter " + s.complemento,
                ]
                  .filter(Boolean)
                  .join(" · "),
              ) +
              "</small></span></label>",
          )
          .join("") +
        submit("Aplicar na cópia") +
        btn("review", "Voltar", "link"),
      async (f) => {
        const escolhidas = linhas.filter((x) => f["p" + x.p.id]);
        if (!escolhidas.length) throw Error("Marque ao menos uma sugestão.");
        await demo.revisar(base, escolhidas);
        render();
        abrir();
      },
    );
  }
  return {
    abrir,
    aplicar,
    grupos,
    categorias,
    aplicarCategorias,
    revisarCategorias,
  };
})();
