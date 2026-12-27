// Leitor de Nota Fiscal: reaproveita o leitor de câmera que já existe
// (admin-camera.js, usado no PDV) pra ler o QR Code da nota, manda a chave de
// acesso pra Cloud Function consultarNotaFiscal (functions/index.js), mostra
// os produtos encontrados e deixa escolher — produto a produto — se lança
// entrada no estoque (reaproveitando DB.produtos.ajustarEstoque, a mesma
// função usada na "Entrada de mercadoria" manual da aba Estoque).
window.Admin.modulos.push((A) => {
  const { abrirModal, toast, tentar } = A;
  const { esc, moeda } = DB;
  const REGIAO = "southamerica-east1";

  // opções do <select> de cada item: uma por produto simples, ou por variação.
  // Ordenadas em ordem alfabética pra achar mais rápido numa lista grande.
  const opcoesProduto = (produtos) => produtos.flatMap((p) => {
    if (Array.isArray(p.variantes) && p.variantes.length) {
      return p.variantes.map((v) => ({ id: p.id, vid: v.id, label: `${p.nome} — ${v.nome}`, ean: v.codigo || "" }));
    }
    return [{ id: p.id, vid: "", label: p.nome, ean: p.codigo || "" }];
  }).sort((a, b) => a.label.localeCompare(b.label, "pt-BR", { sensitivity: "base" }));

  const acharCorrespondente = (opcoes, item) => {
    const ean = String(item.ean || "").trim();
    if (!ean || /^sem gtin$/i.test(ean)) return null;
    return opcoes.find((o) => o.ean && o.ean.trim() === ean) || null;
  };

  const mostrarResultado = async (d) => {
    const itens = d.itens || [];
    let opcoes = [];
    try { opcoes = opcoesProduto(await DB.produtos.listar()); } catch { /* segue sem sugestão automática */ }

    const selectProduto = (i, item) => {
      const match = acharCorrespondente(opcoes, item);
      return `<select name="produto_${i}">
        <option value="">— não lançar no estoque —</option>
        ${opcoes.map((o) => `<option value="${esc(o.id)}|${esc(o.vid)}" ${match && match.id === o.id && match.vid === o.vid ? "selected" : ""}>${esc(o.label)}</option>`).join("")}
      </select>`;
    };

    const corpo = `
      <div class="detalhe">
        <p><b>${esc(d.emitenteNome || "—")}</b> <small class="dica">CNPJ ${esc(d.emitenteCnpj || "—")}</small></p>
        <p class="dica">NF ${esc(d.numero || "—")} · série ${esc(d.serie || "—")} · ${esc(d.emissao || "")}</p>
      </div>
      ${itens.length ? `<table class="tabela-cartoes"><thead><tr><th>Produto na nota</th><th>Qtd</th><th>Valor unit.</th><th>Lançar como</th></tr></thead><tbody>
        ${itens.map((item, i) => `<tr>
          <td data-label="Produto na nota">${esc(item.descricao || "")}${item.ean && !/^sem gtin$/i.test(item.ean) ? `<br><small class="dica">EAN ${esc(item.ean)}</small>` : ""}</td>
          <td data-label="Qtd"><input type="number" name="qtd_${i}" value="${item.quantidade || 1}" min="0" step="0.01" style="width:70px" /></td>
          <td data-label="Valor unit.">${moeda(item.valorUnitario || 0)}</td>
          <td data-label="Lançar como">${selectProduto(i, item)}</td>
        </tr>`).join("")}
      </tbody></table>
      <label class="check" style="margin-top:10px"><input type="checkbox" name="atualizarCusto" checked /> Atualizar o custo dos produtos com o valor desta nota</label>`
        : `<p class="vazio">Nenhum item encontrado nessa nota.</p>`}`;

    abrirModal("Nota fiscal lida", corpo, async (dados) => {
      let lancados = 0, falhas = 0;
      for (let i = 0; i < itens.length; i++) {
        const valor = dados["produto_" + i];
        if (!valor) continue; // "não lançar no estoque"
        const [id, vid] = valor.split("|");
        const qtd = parseFloat(dados["qtd_" + i]);
        if (!(qtd > 0)) continue;
        const item = itens[i];
        const ok = await tentar(() => DB.produtos.ajustarEstoque(id, qtd, vid, {
          motivo: "Compra / reposição", obs: `NF ${d.numero || "?"} — ${d.emitenteNome || "nota fiscal"}`,
          tipo: "entrada", custoUnit: item.valorUnitario || null, atualizarCusto: dados.atualizarCusto === "on",
        }));
        if (ok) lancados++; else falhas++;
      }
      if (lancados) { toast(`${lancados} produto(s) lançado(s) no estoque${falhas ? `, ${falhas} falharam` : ""}`); A.telas.estoque && A.telas.estoque(); }
      else if (!falhas) toast("Nenhum produto selecionado para lançar");
    }, { salvar: itens.length ? "Lançar no estoque" : "Fechar", semCancelar: !itens.length, largo: true });
  };

  const aoLer = async (codigo) => {
    const m = String(codigo).match(/\d{44}/);
    if (!m) return { erro: "Isso não parece o QR Code de uma nota fiscal.", manter: true };
    try {
      const consultar = firebase.app().functions(REGIAO).httpsCallable("consultarNotaFiscal");
      const resp = await consultar({ chaveAcesso: m[0] });
      setTimeout(() => mostrarResultado(resp.data), 450); // dá tempo do leitor fechar antes de abrir o resultado
      return { ok: "Nota encontrada!", manter: false };
    } catch (e) {
      return { erro: e.message || "Não foi possível consultar essa nota.", manter: true };
    }
  };

  document.addEventListener("click", (e) => {
    if (!e.target.closest("#btn-ler-nfe")) return;
    A.scanner.abrir({ titulo: "Ler Nota Fiscal", aoLer });
  });
});
