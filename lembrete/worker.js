// 1. Lembrete diário: lê os hábitos no Firebase e avisa no celular o que falta hoje.
//    Roda de hora em hora e só envia quando são HORA horas no fuso do próprio aparelho.
// 2. Porta: com a senha, lê os dados, adiciona, edita e marca. Nunca apaga.
// Segredos (wrangler secret put), que não podem ir para o repositório: CONTA_GOOGLE, a chave
// JSON da conta de serviço; CHAVES_PUSH, { publicKey, privateKey }; SENHA_PORTA.

const txt = new TextEncoder();
const b64 = (x) => btoa(String.fromCharCode(...new Uint8Array(x))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const deB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const juntar = (...partes) => new Uint8Array(partes.flatMap((p) => [...p]));

async function jwt(cabecalho, corpo, chave, algoritmo) {
  const base = [cabecalho, corpo].map((x) => b64(txt.encode(JSON.stringify(x)))).join(".");
  return `${base}.${b64(await crypto.subtle.sign(algoritmo, chave, txt.encode(base)))}`;
}

// ---- Firebase ----
async function abrirBanco(env) {
  const conta = JSON.parse(env.CONTA_GOOGLE);
  const pem = conta.private_key.replace(/-----[^-]+-----|\s/g, "");
  const algoritmo = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
  const chave = await crypto.subtle.importKey("pkcs8", deB64(pem), algoritmo, false, ["sign"]);
  const agora = Math.floor(Date.now() / 1000);
  const assertion = await jwt({ alg: "RS256", typ: "JWT" }, {
    iss: conta.client_email,
    scope: "https://www.googleapis.com/auth/firebase.database https://www.googleapis.com/auth/userinfo.email",
    aud: conta.token_uri, iat: agora, exp: agora + 600,
  }, chave, algoritmo);
  const r = await fetch(conta.token_uri, {
    method: "POST",
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  if (!r.ok) throw new Error(`Google recusou a conta de serviço (${r.status})`);
  const { access_token } = await r.json();
  return async (caminho, mudancas) => {
    const d = await fetch(`${env.BANCO}/${caminho}.json`, {
      method: mudancas ? "PATCH" : "GET",
      headers: { Authorization: `Bearer ${access_token}` },
      body: mudancas && JSON.stringify(mudancas),
    });
    if (!d.ok) throw new Error(`Firebase recusou a ${mudancas ? "gravação" : "leitura"} (${d.status})`);
    return (await d.json()) || {};
  };
}

// ---- O que falta ----
export function agoraEm(fuso, data = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: fuso, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit",
  }).formatToParts(data).map((x) => [x.type, x.value]));
  return { dia: `${p.year}-${p.month}-${p.day}`, hora: Number(p.hour) };
}

// Hábito com a meta da semana já batida não cobra de novo. Tarefas contam só as de hoje.
export function oQueFalta(d, dia) {
  const meioDia = new Date(dia + "T12:00:00Z");
  const semana = Array.from({ length: 7 }, (_, i) =>
    new Date(+meioDia + (i - (meioDia.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10));
  const feito = (id, x) => !!d.feitos?.[`${id}|${x}`];
  const emOrdem = (mapa) => Object.entries(mapa || {}).sort(([, a], [, b]) => (a.ordem || 0) - (b.ordem || 0));
  const habitos = emOrdem(d.habitos)
    .filter(([id, h]) => h.nome && h.meta && !feito(id, dia) && semana.filter((x) => feito(id, x)).length < h.meta);
  const tarefas = emOrdem(d.tarefas?.[dia]).filter(([, t]) => t.texto && !t.feita);
  return [...habitos.map(([, h]) => h.nome), ...tarefas.map(([, t]) => t.texto)];
}

export function montarAviso(falta, dia) {
  const visiveis = falta.slice(0, 5);
  const resto = falta.length - visiveis.length;
  return {
    titulo: falta.length === 1 ? "Falta 1 hoje" : `Faltam ${falta.length} hoje`,
    texto: visiveis.join(" · ") + (resto ? ` · e mais ${resto}` : ""),
    dia,
  };
}

// ---- Web Push: RFC 8291 (conteúdo cifrado) e RFC 8292 (VAPID) ----
async function hkdf(sal, segredo, info, bytes) {
  const k = await crypto.subtle.importKey("raw", segredo, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: sal, info }, k, bytes * 8));
}

async function cifrar(texto, { p256dh, auth }) {
  const ecdh = { name: "ECDH", namedCurve: "P-256" };
  const publicaDele = deB64(p256dh);
  const meu = await crypto.subtle.generateKey(ecdh, true, ["deriveBits"]);
  const minhaPublica = new Uint8Array(await crypto.subtle.exportKey("raw", meu.publicKey));
  const dele = await crypto.subtle.importKey("raw", publicaDele, ecdh, false, []);
  const comum = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: dele }, meu.privateKey, 256));
  const ikm = await hkdf(deB64(auth), comum, juntar(txt.encode("WebPush: info\0"), publicaDele, minhaPublica), 32);
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const chave = await crypto.subtle.importKey("raw", await hkdf(sal, ikm, txt.encode("Content-Encoding: aes128gcm\0"), 16), "AES-GCM", false, ["encrypt"]);
  const iv = await hkdf(sal, ikm, txt.encode("Content-Encoding: nonce\0"), 12);
  const cifrado = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, chave, juntar(txt.encode(texto), [2]));
  return juntar(sal, [0, 0, 16, 0], [minhaPublica.length], minhaPublica, new Uint8Array(cifrado));
}

async function enviar(aparelho, aviso, env) {
  const { publicKey, privateKey } = JSON.parse(env.CHAVES_PUSH);
  const p = deB64(publicKey);
  const chave = await crypto.subtle.importKey("jwk",
    { kty: "EC", crv: "P-256", x: b64(p.slice(1, 33)), y: b64(p.slice(33)), d: privateKey },
    { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const token = await jwt({ typ: "JWT", alg: "ES256" },
    { aud: new URL(aparelho.endpoint).origin, exp: Math.floor(Date.now() / 1000) + 3600, sub: env.SITE },
    chave, { name: "ECDSA", hash: "SHA-256" });
  return fetch(aparelho.endpoint, {
    method: "POST",
    headers: {
      Authorization: `vapid t=${token}, k=${publicKey}`,
      "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream",
      TTL: "14400", Urgency: "high", // depois de 4 horas sem sinal, não vale mais avisar
    },
    body: await cifrar(JSON.stringify(aviso), aparelho),
  });
}

async function lembrar(env) {
  let aparelhos = 0, enviados = 0, falhas = 0;
  for (const d of Object.values(await (await abrirBanco(env))("usuarios"))) {
    for (const a of Object.values(d.avisos || {})) {
      aparelhos++;
      try {
        const { dia, hora } = agoraEm(a.fuso);
        if (hora !== Number(env.HORA)) continue;
        const falta = oQueFalta(d, dia);
        if (!falta.length) continue;
        const r = await enviar(a, montarAviso(falta, dia), env);
        if (r.ok) enviados++;
        else { falhas++; console.error(`O serviço de push respondeu ${r.status}`); }
      } catch (e) {
        falhas++; // um aparelho com problema não impede os outros
        console.error(`Não consegui avisar um aparelho: ${e.message}`);
      }
    }
  }
  // Sem nomes nem hábitos no registro.
  console.log(`aparelhos: ${aparelhos}, enviados: ${enviados}, falhas: ${falhas}`);
}

// ---- Porta ----
class Recusa extends Error {
  constructor(status, texto) { super(texto); this.status = status; }
}
const exigir = (ok, texto, status = 400) => { if (!ok) throw new Recusa(status, texto); };

const texto = (max) => (v) => typeof v === "string" && v.trim() === v && v.length > 0 && v.length <= max;
const diaValido = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);
function urlValida(v) {
  try {
    return typeof v === "string" && v.length <= 500 && new URL(v).protocol === "https:";
  } catch (e) {
    return false;
  }
}
// Os mesmos campos e limites dos formulários do app. "padrao" completa um item novo.
const TIPOS = {
  habitos: { campos: { nome: texto(60), meta: (v) => Number.isInteger(v) && v >= 1 && v <= 7 }, padrao: {} },
  tarefas: { campos: { texto: texto(120), feita: (v) => typeof v === "boolean" }, padrao: { feita: false } },
  leituras: {
    campos: {
      mes: (v) => /^2027-(0[1-9]|1[0-2])$/.test(v), titulo: texto(120),
      autor: (v) => v === "" || texto(80)(v), pontos: (v) => v === 1 || v === 2, lido: (v) => typeof v === "boolean",
    },
    padrao: { autor: "", pontos: 1, lido: false },
  },
  links: { campos: { nome: texto(40), url: urlValida }, padrao: {} },
};
const tem = (mapa, k) => typeof k === "string" && Object.hasOwn(mapa || {}, k);

// Transforma os pedidos em caminhos pequenos, como o app faz: "links/k1/url".
// Nunca produz null, que no Firebase é apagar.
export function planejar(d, mudancas, hoje) {
  exigir(Array.isArray(mudancas) && mudancas.length > 0 && mudancas.length <= 50, "mudancas: lista de 1 a 50");
  const caminhos = {}, ids = [];
  let ordem = Date.now();
  for (const m of mudancas) {
    if (m?.tipo === "feitos") {
      exigir(tem(d.habitos, m.habito), "esse hábito não existe", 404);
      exigir(diaValido(m.dia) && m.dia <= hoje, "dia: AAAA-MM-DD, até hoje");
      caminhos[`feitos/${m.habito}|${m.dia}`] = true;
      ids.push(m.habito);
      continue;
    }
    exigir(tem(TIPOS, m?.tipo), "tipo: habitos, tarefas, leituras, links ou feitos");
    const tipo = TIPOS[m.tipo];
    exigir(m.tipo !== "tarefas" || diaValido(m.dia), "dia: AAAA-MM-DD");
    const pasta = m.tipo === "tarefas" ? `tarefas/${m.dia}` : m.tipo;
    const novo = m.id === undefined;
    exigir(novo || tem(m.tipo === "tarefas" ? d.tarefas?.[m.dia] : d[m.tipo], m.id), "esse item não existe", 404);
    const campos = { ...(novo ? tipo.padrao : {}), ...m.campos };
    exigir(Object.keys(campos).length > 0, "campos: vazio");
    for (const k of Object.keys(campos)) exigir(tem(tipo.campos, k) && tipo.campos[k](campos[k]), `campo inválido: ${k}`);
    if (novo) for (const k of Object.keys(tipo.campos)) exigir(k in campos, `falta o campo: ${k}`);
    const id = novo ? "p" + crypto.randomUUID().replace(/-/g, "").slice(0, 16) : m.id;
    for (const [k, v] of Object.entries(campos)) caminhos[`${pasta}/${id}/${k}`] = v;
    if (novo) caminhos[`${pasta}/${id}/ordem`] = ordem++;
    ids.push(id);
  }
  return { caminhos, ids };
}

async function senhaCerta(pedido, env) {
  const senha = (env.SENHA_PORTA || "").trim();
  if (senha.length < 32) return false; // sem senha configurada, a porta fica fechada
  const resumo = (s) => crypto.subtle.digest("SHA-256", txt.encode(s)).then((x) => new Uint8Array(x));
  const [a, b] = await Promise.all([resumo(pedido.headers.get("Authorization") || ""), resumo(`Bearer ${senha}`)]);
  return a.reduce((dif, x, i) => dif | (x ^ b[i]), 0) === 0; // tempo igual, acertando ou não
}

const responder = (corpo, status = 200) => Response.json(corpo, { status, headers: { "Cache-Control": "no-store" } });

async function atender(pedido, env) {
  if (!await senhaCerta(pedido, env)) return responder({ erro: "senha" }, 401);
  try {
    exigir(["GET", "POST"].includes(pedido.method), "só GET e POST", 405);
    let mudancas;
    if (pedido.method === "POST") {
      const corpo = await pedido.text();
      exigir(corpo.length <= 50000, "pedido grande demais", 413);
      try { mudancas = JSON.parse(corpo)?.mudancas; } catch (e) { throw new Recusa(400, "JSON inválido"); }
    }
    const banco = await abrirBanco(env);
    const contas = Object.entries(await banco("usuarios"));
    exigir(contas.length === 1, `esperava uma conta no banco, achei ${contas.length}`, 409);
    const [uid, { avisos, ...dados }] = contas[0]; // as inscrições dos celulares não saem daqui
    const fuso = Object.values(avisos || {})[0]?.fuso || "America/Sao_Paulo";
    const hoje = agoraEm(fuso).dia;
    if (pedido.method === "GET") return responder({ hoje, ...dados });
    const { caminhos, ids } = planejar(dados, mudancas, hoje);
    await banco(`usuarios/${uid}`, caminhos);
    return responder({ ok: true, ids });
  } catch (e) {
    if (e instanceof Recusa) return responder({ erro: e.message }, e.status);
    console.error(`A porta falhou: ${e.message}`);
    return responder({ erro: "falha no servidor" }, 502);
  }
}

export default { scheduled: (evento, env) => lembrar(env), fetch: atender };
