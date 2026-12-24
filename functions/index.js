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

async function buscarNotaNoProvedor(chaveAcesso, apiKey) {
  const resposta = await fetch("https://api.fiscalapi.com.br/api/consultar-nfe-xml-sem-certificado", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-Key": apiKey,
    },
    body: JSON.stringify({ chave: chaveAcesso }),
  });

  if (!resposta.ok) {
    throw new HttpsError("unavailable", `Provedor recusou a consulta (HTTP ${resposta.status}).`);
  }

  const corpo = await resposta.json();
  const resultado = corpo.resultados && corpo.resultados[0];

  if (!resultado || resultado.status !== "ok" || typeof resultado.xml !== "string") {
    throw new HttpsError(
      "not-found",
      (resultado && resultado.mensagem) || "Nota não encontrada para essa chave de acesso."
    );
  }

  return { chaveAcesso, ...interpretarXmlNFe(resultado.xml) };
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
