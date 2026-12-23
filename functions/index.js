const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");

// Chave da API do provedor de consulta de NF-e (PlugNotas, Focus NFe, etc.).
// Só é definida de verdade quando rodarmos:
//   firebase functions:secrets:set NFE_API_KEY
// Até lá, a função abaixo responde com um erro claro em vez de travar.
const NFE_API_KEY = defineSecret("NFE_API_KEY");

function validarChaveAcesso(chave) {
  return typeof chave === "string" && /^\d{44}$/.test(chave);
}

// Isola a chamada ao provedor: trocar de API no futuro é mexer só aqui dentro.
async function buscarNotaNoProvedor(chaveAcesso, apiKey) {
  throw new HttpsError(
    "failed-precondition",
    "Provedor de consulta de NF-e ainda não configurado. Escolha a API (PlugNotas/Focus NFe/etc.) e configure o NFE_API_KEY."
  );

  // Exemplo de como deve ficar quando tivermos o provedor escolhido:
  // const resposta = await fetch("https://api-do-provedor/nfe/" + chaveAcesso, {
  //   headers: { Authorization: "Bearer " + apiKey },
  // });
  // if (!resposta.ok) {
  //   throw new HttpsError("unavailable", "Provedor recusou a consulta.");
  // }
  // const dados = await resposta.json();
  // return {
  //   chaveAcesso,
  //   emitente: dados.emitente,
  //   itens: dados.itens, // [{ descricao, quantidade, valorUnitario, codigoBarras }]
  // };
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
