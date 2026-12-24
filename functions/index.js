const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const { interpretarXmlNFe } = require("./xmlNfe");

// Chave de teste (homologação) da FiscalAPI — dados fictícios, não gasta crédito.
const CHAVE_HOMOLOGACAO = "35261199999999000191550010000000011000000014";

// Chave da conta na FiscalAPI (fase de teste). Trocar de provedor depois
// (ex: Meu Danfe em produção) é mexer só nesta função.
//   firebase functions:secrets:set NFE_API_KEY
const NFE_API_KEY = defineSecret("NFE_API_KEY");

function validarChaveAcesso(chave) {
  return typeof chave === "string" && /^\d{44}$/.test(chave);
}

function extrairXmlDaResposta(corpo) {
  if (typeof corpo === "string") return corpo;
  if (corpo && typeof corpo === "object") {
    const candidato = corpo.xml || corpo.dados || corpo.data || corpo.conteudo || corpo.resultado;
    if (typeof candidato === "string") return candidato;
  }
  throw new HttpsError("internal", "Não encontrei o XML na resposta do provedor.");
}

async function buscarNotaNoProvedor(chaveAcesso, apiKey) {
  const resposta = await fetch("https://fiscalapi.com.br/api/consultar-nfe-xml-sem-certificado", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-Key": apiKey,
    },
    body: JSON.stringify({ chave: chaveAcesso }),
  });

  if (!resposta.ok) {
    throw new HttpsError(
      "unavailable",
      `Provedor recusou a consulta (HTTP ${resposta.status}). Chave pode não ter sido encontrada.`
    );
  }

  const contentType = resposta.headers.get("content-type") || "";
  const corpo = contentType.includes("application/json") ? await resposta.json() : await resposta.text();
  const xml = extrairXmlDaResposta(corpo);

  return { chaveAcesso, ...interpretarXmlNFe(xml) };
}

exports.consultarNotaFiscal = onCall(
  { secrets: [NFE_API_KEY], region: "southamerica-east1" },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Faça login no admin para consultar notas.");
    }

    const chaveAcesso = request.data && request.data.chaveAcesso;
    if (!validarChaveAcesso(chaveAcesso)) {
      throw new HttpsError("invalid-argument", "Chave de acesso inválida (precisa ter 44 números).");
    }

    return buscarNotaNoProvedor(chaveAcesso, NFE_API_KEY.value());
  }
);
