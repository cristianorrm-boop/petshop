// Extrai os dados que interessam pro estoque a partir do XML cru de uma NF-e.
// Não depende de nenhuma lib de parsing XML — o layout de <det>/<prod> é
// fixo (padrão da Receita), então regex simples por tag é suficiente e evita
// mais uma dependência pra instalar/atualizar.

function decodificarEntidades(texto) {
  return texto
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function pegarTag(bloco, tag) {
  const m = bloco.match(new RegExp(`<${tag}>([^<]*)</${tag}>`));
  return m ? decodificarEntidades(m[1].trim()) : null;
}

function extrairItens(xml) {
  const blocos = xml.match(/<det\b[^>]*>[\s\S]*?<\/det>/g) || [];
  return blocos.map((bloco) => ({
    codigo: pegarTag(bloco, "cProd"),
    ean: pegarTag(bloco, "cEAN"),
    descricao: pegarTag(bloco, "xProd"),
    ncm: pegarTag(bloco, "NCM"),
    unidade: pegarTag(bloco, "uCom"),
    quantidade: Number(pegarTag(bloco, "qCom")),
    valorUnitario: Number(pegarTag(bloco, "vUnCom")),
    valorTotal: Number(pegarTag(bloco, "vProd")),
  }));
}

function extrairCabecalho(xml) {
  const emit = (xml.match(/<emit>[\s\S]*?<\/emit>/) || [""])[0];
  const dest = (xml.match(/<dest>[\s\S]*?<\/dest>/) || [""])[0];
  const ide = (xml.match(/<ide>[\s\S]*?<\/ide>/) || [""])[0];

  return {
    emitenteCnpj: pegarTag(emit, "CNPJ"),
    emitenteNome: pegarTag(emit, "xNome"),
    destinatarioCnpj: pegarTag(dest, "CNPJ"),
    destinatarioNome: pegarTag(dest, "xNome"),
    numero: pegarTag(ide, "nNF"),
    serie: pegarTag(ide, "serie"),
    emissao: pegarTag(ide, "dhEmi"),
  };
}

function interpretarXmlNFe(xml) {
  if (typeof xml !== "string" || !xml.includes("<det")) {
    throw new Error("XML não parece conter itens de nota fiscal (<det> não encontrado).");
  }
  return {
    ...extrairCabecalho(xml),
    itens: extrairItens(xml),
  };
}

module.exports = { interpretarXmlNFe, extrairItens, extrairCabecalho };
