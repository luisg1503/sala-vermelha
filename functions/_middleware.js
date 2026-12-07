// Protege TODO o site com usuário e senha (HTTP Basic Auth).
// A senha não fica no código: guardamos apenas o hash SHA-256 de "usuario:senha".

const EXPECTED_SHA256 = "233d874db77108db7c84098f4424d8ecf53669c3fe7d92f02e86f7ef2c4415cc";

function toHex(buf) {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return toHex(buf);
}

export async function onRequest(context) {
  const { request, next, env } = context;
  const header = request.headers.get("Authorization") || "";

  if (header.startsWith("Basic ")) {
    let decoded = "";
    try {
      decoded = atob(header.slice(6));
    } catch {
      decoded = "";
    }

    // 1) Se as variáveis SITE_USER / SITE_PASS existirem, elas mandam.
    if (env.SITE_USER && env.SITE_PASS) {
      if (decoded === `${env.SITE_USER}:${env.SITE_PASS}`) return next();
    }

    // 2) Senão, compara com o hash fixo.
    if (decoded && (await sha256(decoded)) === EXPECTED_SHA256) return next();
  }

  return new Response("Acesso restrito.", {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Basic realm="Sala Vermelha", charset="UTF-8"',
      "Cache-Control": "no-store",
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}
