const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const { interpretarXmlNFe } = require("./xmlNfe");

const MEUDANFE_BASE = "https://api.meudanfe.com.br/v2";
const MAX_TENTATIVAS_STATUS = 6;

// Chave da conta no provedor (Meu Danfe, produção). Trocar de provedor de novo
// é mexer só nesta função.
//   firebase functions:secrets:set NFE_API_KEY
const NFE_API_KEY = defineSecret("NFE_API_KEY");

function validarChaveAcesso(chave) {
  return typeof chave === "string" && /^\d{44}$/.test(chave);
}

async function consultarStatus(chaveAcesso, apiKey) {
  const resposta = await fetch(`${MEUDANFE_BASE}/fd/add/${chaveAcesso}`, {
    method: "PUT",
    headers: { "Api-Key": apiKey },
    body: "",
  });

  if (resposta.status === 402) {
    throw new HttpsError("resource-exhausted", "Sem créditos na conta do provedor (Meu Danfe). Compre créditos e tente de novo.");
  }
  if (!resposta.ok) {
    throw new HttpsError("unavailable", `Provedor recusou a consulta (HTTP ${resposta.status}).`);
  }

  return resposta.json();
}

async function buscarNotaNoProvedor(chaveAcesso, apiKey) {
  let estado = await consultarStatus(chaveAcesso, apiKey);

  for (let tentativa = 0; tentativa < MAX_TENTATIVAS_STATUS && (estado.status === "WAITING" || estado.status === "SEARCHING"); tentativa++) {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    estado = await consultarStatus(chaveAcesso, apiKey);
  }

  if (estado.status === "NOT_FOUND") {
    throw new HttpsError("not-found", "Nota não encontrada para essa chave de acesso.");
  }
  if (estado.status !== "OK") {
    throw new HttpsError("unavailable", estado.statusMessage || `Provedor não conseguiu processar a nota (status ${estado.status}).`);
  }

  const xmlResposta = await fetch(`${MEUDANFE_BASE}/fd/get/xml/${chaveAcesso}`, {
    headers: { "Api-Key": apiKey },
  });
  if (!xmlResposta.ok) {
    throw new HttpsError("unavailable", `Provedor recusou o download do XML (HTTP ${xmlResposta.status}).`);
  }

  const corpo = await xmlResposta.json();
  if (typeof corpo.data !== "string") {
    throw new HttpsError("not-found", "Provedor não retornou o XML da nota.");
  }

  return { chaveAcesso, ...interpretarXmlNFe(corpo.data) };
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
