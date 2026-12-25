// Leitor de Nota Fiscal (teste): reaproveita o leitor de câmera que já existe
// (admin-camera.js, usado no PDV) pra ler o QR Code da nota, manda a chave de
// acesso pra Cloud Function consultarNotaFiscal (functions/index.js) e mostra
// os produtos encontrados no modal padrão. Ainda NÃO dá entrada no estoque
// sozinho — é só pra validar a leitura de ponta a ponta antes de ligar nisso.
window.Admin.modulos.push((A) => {
  const { abrirModal } = A;
  const { esc, moeda } = DB;
  const REGIAO = "southamerica-east1";

  const mostrarResultado = (d) => {
    const itens = d.itens || [];
    const corpo = `
      <div class="detalhe">
        <p><b>${esc(d.emitenteNome || "—")}</b> <small class="dica">CNPJ ${esc(d.emitenteCnpj || "—")}</small></p>
        <p class="dica">NF ${esc(d.numero || "—")} · série ${esc(d.serie || "—")} · ${esc(d.emissao || "")}</p>
      </div>
      ${itens.length ? `<table class="tabela-cartoes"><thead><tr><th>Produto</th><th>Qtd</th><th>Valor unit.</th><th>Total</th></tr></thead><tbody>
        ${itens.map((i) => `<tr><td>${esc(i.descricao || "")}</td><td>${i.quantidade ?? ""}</td><td>${moeda(i.valorUnitario || 0)}</td><td>${moeda(i.valorTotal || 0)}</td></tr>`).join("")}
      </tbody></table>` : `<p class="vazio">Nenhum item encontrado nessa nota.</p>`}
      <p class="dica">Teste: os produtos acima ainda não entram no estoque automaticamente.</p>`;
    abrirModal("Nota fiscal lida", corpo, () => {}, { salvar: "Fechar", semCancelar: true, largo: true });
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
    A.scanner.abrir({ titulo: "Ler Nota Fiscal (teste)", aoLer });
  });
});
