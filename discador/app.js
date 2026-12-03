/* Discador Ápice — app estático, sem servidor.
 * Os dados dos clientes ficam só nos aparelhos (localStorage) e no próprio link (#hash),
 * que o navegador não envia ao servidor. Nada de cliente entra no repositório.
 */
'use strict';

// ---------- utilidades ----------
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const now = () => Date.now();
const DAY = 86400000;
const pad = n => String(n).padStart(2, '0');
const fmt = t => { const d = new Date(t); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const uid = (n = 6) => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { toast('Não foi possível salvar neste aparelho'); return false; } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignora */ } }
};

let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('Copiado'); return; } catch (e) { /* fallback abaixo */ }
  const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); toast('Copiado'); } catch (e) { toast('Não deu para copiar'); }
  ta.remove();
}

// ---------- compactação de link ----------
// '2' = LZ-string (funciona em qualquer navegador, inclusive iPhone antigo e navegador do WhatsApp).
// '1' (deflate nativo) e '0' (sem compressão) continuam sendo lidos para links antigos.
const b64u = bytes => { let s = ''; for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = str => { const s = atob(str.replace(/-/g, '+').replace(/_/g, '/')); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
async function pack(obj) {
  const json = JSON.stringify(obj);
  if (window.LZString) return '2' + b64u(LZString.compressToUint8Array(json));
  return '0' + b64u(new TextEncoder().encode(json));
}
async function unpack(code) {
  code = String(code).trim().replace(/[^A-Za-z0-9_-]/g, '');
  const kind = code[0]; const bytes = unb64u(code.slice(1));
  let text;
  if (kind === '2') text = LZString.decompressFromUint8Array(bytes);
  else if (kind === '1') {
    if (!('DecompressionStream' in window)) throw new Error('Este navegador não abre links antigos. Peça um link novo ao gestor.');
    const buf = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
    text = new TextDecoder().decode(buf);
  } else text = new TextDecoder().decode(bytes);
  if (!text) throw new Error('link incompleto');
  return JSON.parse(text);
}
const baseUrl = () => location.origin + location.pathname;

// ---------- regras de telefone ----------
// DDDs válidos no Brasil
const DDDS = new Set('11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 51 53 54 55 61 62 63 64 65 66 67 68 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 91 92 93 94 95 96 97 98 99'.split(' '));

function normPhone(raw, area) {
  let d = String(raw ?? '').replace(/\D/g, '');
  const flags = [];
  if (!d) return { ok: false, motivo: 'sem número' };
  d = d.replace(/^0+/, '');
  if (d.startsWith('55') && (d.length === 12 || d.length === 13)) d = d.slice(2);
  else if ((d.length === 12 || d.length === 13) && DDDS.has(d.slice(2, 4))) d = d.slice(2); // código de operadora (0xx)
  if (d.length === 8 || d.length === 9) { d = area[0] + d; flags.push(`Sem DDD na planilha: assumido ${area[0]}.`); }
  if (d.length === 10) {
    if ('6789'.includes(d[2])) { d = d.slice(0, 2) + '9' + d.slice(2); flags.push('9º dígito adicionado.'); }
    else {
      const ddd = d.slice(0, 2);
      if (!DDDS.has(ddd)) return { ok: false, motivo: `DDD ${ddd} não existe` };
      if (!area.includes(ddd)) flags.push(`DDD ${ddd}, fora da região. Confira.`);
      flags.push('Telefone fixo: só ligação, WhatsApp e SMS não funcionam.');
      return { ok: true, num: '55' + d, disp: `(${ddd}) ${d.slice(2, 6)}-${d.slice(6)}`, movel: false, flags };
    }
  }
  if (d.length !== 11) return { ok: false, motivo: `${d.length} dígitos` };
  const ddd = d.slice(0, 2);
  if (!DDDS.has(ddd)) return { ok: false, motivo: `DDD ${ddd} não existe` };
  if (d[2] !== '9') return { ok: false, motivo: 'celular sem 9 na frente' };
  if (/^(\d)\1+$/.test(d.slice(3))) return { ok: false, motivo: 'número repetido' };
  if (!area.includes(ddd)) flags.push(`DDD ${ddd}, fora da região. Confira.`);
  return { ok: true, num: '55' + d, disp: `(${ddd}) ${d.slice(2, 7)}-${d.slice(7)}`, movel: true, flags };
}

// ---------- regras de nome ----------
const NAO_NOME = /\b(sem nome|nao informado|não informado|teste|cliente|lead|ltda|eireli|mei|veiculos|veículos|metal[uú]rgica|sapataria|eletro\w*|autocar|loja|com[eé]rcio|cabel[ei]+reira|sal[aã]o|pai|m[aã]e|brasil|admin|admax|empresa|imobili[aá]ria|construtora|vendas|null|undefined|desconhecido)\b/i;
function nameInfo(raw) {
  const s = String(raw ?? '').trim().replace(/\s+/g, ' ');
  const bad = why => ({ nome: s || '(sem nome)', primeiro: '', flag: `Nome no CV não parece nome de pessoa (“${s || 'vazio'}”). Use a abertura sem nome.`, why });
  if (!s) return { nome: '(sem nome)', primeiro: '', flag: 'Sem nome. Use a abertura sem nome.' };
  if (/[\d@_]/.test(s)) return bad('dígito');
  if (NAO_NOME.test(s.normalize('NFD').replace(/[̀-ͯ]/g, '')) || NAO_NOME.test(s)) return bad('palavra');
  const tokens = s.split(' ');
  let first = tokens[0].replace(/[^\p{L}'-]/gu, '');
  if (first.length < 2 && tokens[1]) first = tokens[1].replace(/[^\p{L}'-]/gu, ''); // "A Anelise" → Anelise
  if (first.length < 2) return bad('curto');
  if (tokens.length === 1 && s === s.toLowerCase() && s.length >= 11) return bad('apelido');
  if (/(\p{L})\1\1/iu.test(s)) return bad('repetido');
  if (!/[aeiouáéíóúâêôãõày]/i.test(first)) return bad('sem vogal');
  const primeiro = first.charAt(0).toLocaleUpperCase('pt-BR') + first.slice(1).toLocaleLowerCase('pt-BR');
  return { nome: s, primeiro, flag: '' };
}

// ---------- roteiros ----------
const DEFAULT_T = {
  A: {
    l: 'Vou ser direto e rápido: você desistiu de sair do aluguel?',
    m: 'Você procurou a gente sobre casa própria. Ainda faz sentido pra você? Posso te ligar hoje às 18h ou amanhã às 10h?'
  },
  B: {
    l: 'Você chegou a procurar a gente sobre casa. Ainda faz sentido pra você?',
    m: 'Você procurou a gente sobre casa. Hoje você paga aluguel? Se me disser quanto, eu te mostro se a parcela fica perto.'
  }
};
function scripts(L, lead) {
  const [, , pri, , , emp, v] = lead;
  const T = (L.t && L.t[v]) || L.t.A;
  const fill = s => String(s || '').replaceAll('{nome}', pri || '').replaceAll('{corretor}', L.c).replaceAll('{empresa}', L.e).replaceAll('{empreendimento}', emp || 'o imóvel');
  const abre = `Aqui é ${L.c} da ${L.e}.`;
  return {
    lig: pri ? `Oi, ${pri}? ${abre} ${fill(T.l)}` : `Oi, tudo bem? ${abre} Com quem eu falo? … ${fill(T.l)}`,
    msg: pri ? `Oi, ${pri}! ${abre} ${fill(T.m)}` : `Oi, tudo bem? ${abre} Com quem eu falo? ${fill(T.m)}`
  };
}

// ---------- resultados ----------
const RES = {
  na: 'Não atendeu', env: 'Mensagem enviada', av: 'Avançou', rm: 'Retorno marcado',
  nq: 'Sem interesse', ne: 'Número errado', pp: 'Pediu para parar'
};
const FINAL = new Set(['av', 'nq', 'ne', 'pp']);
const CONTATO = new Set(['av', 'rm', 'nq', 'pp']);
const MOT = {
  nq: { jc: 'Já comprou/alugou', sr: 'Sem renda/crédito', nm: 'Não é o momento', pc: 'Preço/condição', lo: 'Localização', nl: 'Não lembra de ter pedido', ou: 'Outro' },
  av: { vi: 'Visita agendada', cr: 'Análise de crédito', si: 'Simulação/material', ou: 'Outro' }
};
const CANAL = { L: 'Ligação', W: 'WhatsApp', S: 'SMS' };

function leadState(L, arr) {
  arr = arr || [];
  const calls = arr.filter(a => a[1] === 'L').length;
  const fin = arr.find(a => FINAL.has(a[2]));
  const hasRm = arr.some(a => a[2] === 'rm');
  const contato = arr.some(a => CONTATO.has(a[2]));
  const first = arr.length ? arr[0][0] : null;
  const deadline = first ? first + L.dias * DAY : null;
  if (fin) return { closed: true, calls, contato, label: RES[fin[2]] + (fin[3] && MOT[fin[2]] ? ` · ${MOT[fin[2]][fin[3]]}` : ''), cls: fin[2] === 'av' ? 'ok' : 'bad', res: fin[2] };
  if (!contato && (calls >= L.max || (deadline && now() > deadline)))
    return { closed: true, calls, contato, esgotado: true, label: `Encerrado sem contato (${calls} ${calls === 1 ? 'ligação' : 'ligações'}${deadline && now() > deadline ? ', prazo de ' + L.dias + ' dias' : ''})`, cls: 'bad', res: 'esg' };
  const canCall = calls < L.max || hasRm;
  let label = arr.length ? `${calls} de ${L.max} ligações` : 'Nenhuma tentativa ainda';
  if (deadline && !contato) label += ` · prazo até ${fmt(deadline)}`;
  if (hasRm) label = 'Retorno marcado · ' + label;
  return { closed: false, calls, contato, canCall, label, cls: hasRm ? 'warn' : '' };
}

// =====================================================================
// CORRETOR
// =====================================================================
const listKey = id => 'dc:list:' + id;
function listIndex() { return store.get('dc:lists', []); }
function saveList(S) {
  store.set(listKey(S.L.id), S);
  const idx = listIndex(); if (!idx.includes(S.L.id)) { idx.unshift(S.L.id); store.set('dc:lists', idx); }
}
let ui = { filtro: 'pend', canal: {}, motivo: null };

function viewHome() {
  setNav('');
  const ids = listIndex();
  const lists = ids.map(id => store.get(listKey(id))).filter(Boolean);
  $('#app').innerHTML = `
    <h1>Listas de ligação</h1>
    <p class="muted">Corretor: abra o link que o gestor mandou no WhatsApp. A lista fica salva neste celular.</p>
    ${lists.length ? `<ul class="cards">${lists.map(S => {
      const st = S.L.leads.map((l, i) => leadState(S.L, S.att[i]));
      const pend = st.filter(s => !s.closed).length;
      return `<li class="card"><div class="ctop"><span class="name">${esc(S.L.ln)}</span><span class="idx">${fmt(S.L.cr)}</span></div>
        <div class="status">${esc(S.L.c)} · ${S.L.leads.length} leads · ${pend} pendentes</div>
        <div class="row"><a class="btn primary" href="#c/${esc(S.L.id)}">Abrir</a></div></li>`;
    }).join('')}</ul>` : '<div class="panel muted">Nenhuma lista neste aparelho ainda.</div>'}
    <h2>Gestor</h2>
    <div class="row"><a class="btn" href="#g/nova">Criar listas da equipe</a><a class="btn" href="#g/res">Ver resultados</a></div>`;
}

function viewBroker(id) {
  const S = store.get(listKey(id));
  if (!S) { location.hash = ''; return; }
  setNav('');
  const L = S.L;
  const h = new Date().getHours();
  const fora = h >= 20 || h < 8;
  $('#app').innerHTML = `
    <h1>${esc(L.ln)}</h1>
    <p class="muted small">${esc(L.c)} · ${L.leads.length} leads · criada ${fmt(L.cr)} por ${esc(L.g || 'gestor')} · até ${L.max} ligações em ${L.dias} dias por lead</p>
    ${fora ? `<div class="banner">Agora são ${pad(new Date().getHours())}:${pad(new Date().getMinutes())}. Regra do método: nada de ligação nem mensagem depois das 20h.</div>` : ''}
    <div class="stats" id="bstats"></div>
    <div class="row" style="margin-top:10px">
      <span class="seg" role="group" aria-label="Filtro">
        <button data-f="pend">Pendentes</button><button data-f="all">Todos</button><button data-f="closed">Encerrados</button>
      </span>
    </div>
    <ul class="cards" id="cards"></ul>
    <div class="panel">
      <b>Mandar resultados ao gestor</b>
      <p class="small muted">Faça isso no fim de cada período. O gestor abre o link e os números entram no painel dele.</p>
      <div class="row"><button class="btn wa" id="sendRes">Enviar pelo WhatsApp</button><button class="btn" id="copyRes">Copiar resultados</button></div>
    </div>
    <p class="small muted">Ligar usa a linha do seu celular. WhatsApp e SMS já abrem com a mensagem escrita: revise e envie. Depois de cada tentativa, toque no resultado. Confira o nome no CV antes de ligar.</p>
    <p class="small"><button class="btn link" id="delList">Remover esta lista do aparelho</button></p>`;
  document.querySelectorAll('[data-f]').forEach(b => b.setAttribute('aria-pressed', b.dataset.f === ui.filtro));
  renderBroker(S);

  $('#app').onclick = async e => {
    const el = e.target.closest('[data-act],[data-f]'); if (!el) return;
    if (el.dataset.f) { ui.filtro = el.dataset.f; document.querySelectorAll('[data-f]').forEach(b => b.setAttribute('aria-pressed', b.dataset.f === ui.filtro)); renderBroker(S); return; }
    const i = +el.dataset.i; const act = el.dataset.act;
    if (act === 'go') { // ligar / whatsapp / sms: marca tentativa pendente e deixa o link abrir
      S.pend[i] = { c: el.dataset.c, t: now() }; ui.canal[i] = el.dataset.c; saveList(S);
      setTimeout(() => renderCard(S, i), 50); return;
    }
    if (act === 'canal') { ui.canal[i] = el.dataset.c; renderCard(S, i); return; }
    if (act === 'res') {
      const c = ui.canal[i] || (S.pend[i] && S.pend[i].c) || 'L';
      const t = (S.pend[i] && S.pend[i].c === c && now() - S.pend[i].t < 6 * 3600000) ? S.pend[i].t : now();
      (S.att[i] = S.att[i] || []).push([t, c, el.dataset.r, '']);
      delete S.pend[i]; delete ui.canal[i];
      ui.motivo = MOT[el.dataset.r] ? i : null;
      saveList(S); renderCard(S, i); renderStats(S);
      toast(`${RES[el.dataset.r]} registrado`); return;
    }
    if (act === 'mot') {
      const arr = S.att[i]; arr[arr.length - 1][3] = el.dataset.m; ui.motivo = null; saveList(S); renderCard(S, i); return;
    }
    if (act === 'undo') {
      if (S.att[i] && S.att[i].length) { S.att[i].pop(); if (!S.att[i].length) delete S.att[i]; }
      delete S.pend[i]; ui.motivo = null; saveList(S); renderCard(S, i); renderStats(S); toast('Última tentativa desfeita'); return;
    }
    if (act === 'copynum') { copy('+' + S.L.leads[i][3]); return; }
  };
  $('#sendRes').onclick = async () => {
    const link = await resultLink(S);
    const txt = `Resultados ${L.ln} · ${L.c}\n${resumoTexto(S)}\n${link}`;
    const to = (L.gw || '').replace(/\D/g, '');
    window.open(`https://wa.me/${to}?text=${encodeURIComponent(txt)}`, '_blank', 'noopener');
  };
  $('#copyRes').onclick = async () => copy(`Resultados ${L.ln} · ${L.c}\n${resumoTexto(S)}\n${await resultLink(S)}`);
  $('#delList').onclick = () => { // sem diálogo bloqueante: pede dois toques
    const b = $('#delList');
    if (b.dataset.armed) { store.del(listKey(id)); store.set('dc:lists', listIndex().filter(x => x !== id)); location.hash = ''; }
    else { b.dataset.armed = '1'; b.textContent = 'Toque de novo para remover (os resultados não enviados se perdem)'; }
  };
}

function resumoTexto(S) {
  const st = S.L.leads.map((l, i) => leadState(S.L, S.att[i]));
  const n = f => st.filter(f).length;
  return `${S.L.leads.length} leads · ${n(s => s.calls > 0 || s.res)} trabalhados · ${n(s => s.contato)} contatos · ${n(s => s.res === 'av')} avançaram`;
}
async function resultLink(S) {
  const R = { v: 1, id: S.L.id, lote: S.L.lote, ln: S.L.ln, c: S.L.c, at: now(), a: S.att };
  return baseUrl() + '#r=' + await pack(R);
}

function renderStats(S) {
  const st = S.L.leads.map((l, i) => leadState(S.L, S.att[i]));
  const n = f => st.filter(f).length;
  const calls = st.reduce((a, s) => a + s.calls, 0);
  $('#bstats').innerHTML = [
    [n(s => !s.closed), 'pendentes'], [calls, 'ligações'], [n(s => s.contato), 'contatos'],
    [n(s => s.res === 'av'), 'avançaram'], [n(s => s.closed), 'encerrados']
  ].map(([v, t]) => `<div class="stat"><b>${v}</b><span>${t}</span></div>`).join('');
}

function renderBroker(S) {
  renderStats(S);
  const ul = $('#cards'); ul.innerHTML = '';
  const order = S.L.leads.map((l, i) => ({ i, s: leadState(S.L, S.att[i]) }))
    .filter(o => ui.filtro === 'all' || (ui.filtro === 'pend' ? !o.s.closed : o.s.closed))
    .sort((a, b) => (a.s.closed - b.s.closed) || (a.s.calls - b.s.calls) || (a.i - b.i));
  if (!order.length) ul.innerHTML = `<li class="panel muted">${ui.filtro === 'pend' ? 'Nenhum lead pendente. Envie os resultados ao gestor.' : 'Nada aqui.'}</li>`;
  order.forEach(o => { const li = document.createElement('li'); li.id = 'lead-' + o.i; ul.appendChild(li); renderCard(S, o.i); });
}

function renderCard(S, i) {
  const li = document.getElementById('lead-' + i); if (!li) return;
  const L = S.L; const lead = L.leads[i];
  const [cvId, nome, , num, flag, emp, v, movel] = lead;
  const s = leadState(L, S.att[i]);
  const sc = scripts(L, lead);
  const pend = S.pend[i];
  const canal = ui.canal[i] || (pend && pend.c) || 'L';
  const disp = num.length === 13 ? `(${num.slice(2, 4)}) ${num.slice(4, 9)}-${num.slice(9)}` : `(${num.slice(2, 4)}) ${num.slice(4, 8)}-${num.slice(8)}`;
  const smsSep = isIOS ? '&' : '?';
  const off = !s.canCall || s.closed;
  const cv = L.cv && cvId ? `<a class="btn sm" href="${esc(L.cv.replace('{id}', encodeURIComponent(cvId)))}" target="_blank" rel="noopener">Ver no CV</a>` : '';
  const outs = canal === 'L' ? ['na', 'av', 'rm', 'nq', 'ne', 'pp'] : ['env', 'av', 'rm', 'nq', 'ne', 'pp'];
  li.className = 'card' + (s.closed ? ' closed' : '') + (pend && !s.closed ? ' pending' : '');
  li.innerHTML = `
    <div class="ctop"><span class="name">${esc(nome)}</span><span class="idx">${cvId ? 'CV ' + esc(cvId) + ' · ' : ''}${i + 1}/${L.leads.length}${L.ab ? ' · ' + esc(v) : ''}</span></div>
    <div class="row"><span class="num">${disp}</span>${emp ? `<span class="status">· ${esc(emp)}</span>` : ''}</div>
    ${flag ? `<div class="flag">${esc(flag)}</div>` : ''}
    <div class="script"><b>Abertura na ligação</b>${esc(sc.lig)}</div>
    <div class="acts">
      <a class="btn call" data-act="go" data-c="L" data-i="${i}" href="tel:+${num}" aria-disabled="${off}">Ligar</a>
      <a class="btn wa" data-act="go" data-c="W" data-i="${i}" href="https://wa.me/${num}?text=${encodeURIComponent(sc.msg)}" target="_blank" rel="noopener" aria-disabled="${s.closed || !movel}">WhatsApp</a>
      <a class="btn" data-act="go" data-c="S" data-i="${i}" href="sms:+${num}${smsSep}body=${encodeURIComponent(sc.msg)}" aria-disabled="${s.closed || !movel}">SMS</a>
    </div>
    <div class="status ${s.cls}">${esc(s.label)}</div>
    ${s.closed ? '' : `
    <div class="row small"><span class="muted">Registrar:</span>
      <span class="seg" role="group" aria-label="Canal">${Object.entries(CANAL).map(([k, t]) => `<button data-act="canal" data-i="${i}" data-c="${k}" aria-pressed="${canal === k}">${t}</button>`).join('')}</span>
    </div>
    <div class="chips">${outs.map(r => `<button data-act="res" data-i="${i}" data-r="${r}">${RES[r]}</button>`).join('')}</div>`}
    ${ui.motivo === i && S.att[i] && MOT[S.att[i][S.att[i].length - 1][2]] ? `<div class="small muted">${S.att[i][S.att[i].length - 1][2] === 'av' ? 'Próximo passo' : 'Motivo'} (ajuda a medir):</div>
      <div class="chips">${Object.entries(MOT[S.att[i][S.att[i].length - 1][2]]).map(([k, t]) => `<button data-act="mot" data-i="${i}" data-m="${k}">${t}</button>`).join('')}</div>` : ''}
    ${S.att[i] && S.att[i].length ? `<ol class="hist">${S.att[i].map(a => `<li>${fmt(a[0])} · ${CANAL[a[1]]} · ${RES[a[2]]}${a[3] && MOT[a[2]] ? ' · ' + MOT[a[2]][a[3]] : ''}</li>`).join('')}</ol>` : ''}
    <div class="row">${cv}<button class="btn sm" data-act="copynum" data-i="${i}">Copiar número</button>${S.att[i] && S.att[i].length ? `<button class="btn sm" data-act="undo" data-i="${i}">Desfazer última</button>` : ''}</div>`;
}

// =====================================================================
// GESTOR
// =====================================================================
const DEF_CFG = { gestor: '', gw: '', empresa: 'Ápice', area: '51', cv: 'https://apice.cvcrm.com.br/gestor/comercial/leads/{id}/administrar', corretores: [], t: DEFAULT_T, max: 3, dias: 2 };
const cfg = () => Object.assign({}, DEF_CFG, store.get('dc:cfg', {}));
const saveCfg = c => store.set('dc:cfg', c);

function setNav(active) {
  const items = [['g', 'Equipe'], ['g/nova', 'Nova lista'], ['g/res', 'Resultados']];
  $('#nav').innerHTML = active ? `<span class="seg">${items.map(([h, t]) => `<button onclick="location.hash='${h}'" aria-pressed="${active === h}">${t}</button>`).join('')}</span>` : '';
}

function viewTeam() {
  setNav('g');
  const c = cfg();
  $('#app').innerHTML = `
    <h1>Equipe e padrões</h1>
    <p class="muted small">Fica salvo só neste aparelho (o do gestor).</p>
    <div class="panel grid2">
      <div><label for="gestor">Seu nome (gestor)</label><input id="gestor" value="${esc(c.gestor)}"></div>
      <div><label for="gw">Seu WhatsApp (recebe os resultados)</label><input id="gw" inputmode="tel" placeholder="51 99999-9999" value="${esc(c.gw)}"></div>
      <div><label for="empresa">Empresa na abertura</label><input id="empresa" value="${esc(c.empresa)}"></div>
      <div><label for="area">DDDs da região (separados por vírgula)</label><input id="area" value="${esc(c.area)}"></div>
      <div style="grid-column:1/-1"><label for="cv">Link do lead no CV ({id} vira o código)</label><input id="cv" value="${esc(c.cv)}"></div>
    </div>
    <h2>Corretores</h2>
    <div id="team"></div>
    <div class="row" style="margin-top:8px"><button class="btn" id="add">Adicionar corretor</button><a class="btn primary" href="#g/nova">Ir para nova lista</a></div>`;
  const drawTeam = () => {
    const cc = cfg();
    $('#team').innerHTML = cc.corretores.length ? cc.corretores.map((r, k) => `
      <div class="panel grid2">
        <div><label>Nome (como fala na abertura)</label><input data-k="${k}" data-f="nome" value="${esc(r.nome)}" placeholder="Julio"></div>
        <div><label>WhatsApp do corretor</label><input data-k="${k}" data-f="w" inputmode="tel" value="${esc(r.w)}" placeholder="51 99999-9999"></div>
        <div><button class="btn sm" data-rm="${k}">Remover</button></div>
      </div>`).join('') : '<div class="panel muted">Nenhum corretor. Adicione a equipe para distribuir.</div>';
  };
  drawTeam();
  $('#app').oninput = e => {
    const c2 = cfg(); const el = e.target;
    if (el.dataset.k != null) c2.corretores[+el.dataset.k][el.dataset.f] = el.value;
    else if (['gestor', 'gw', 'empresa', 'area', 'cv'].includes(el.id)) c2[el.id] = el.value;
    saveCfg(c2);
  };
  $('#app').onclick = e => {
    if (e.target.id === 'add') { const c2 = cfg(); c2.corretores.push({ nome: '', w: '' }); saveCfg(c2); drawTeam(); }
    if (e.target.dataset.rm != null) { const c2 = cfg(); c2.corretores.splice(+e.target.dataset.rm, 1); saveCfg(c2); drawTeam(); }
  };
}

// ---- leitura de planilha ----
let sheetJsLoading;
function loadSheetJs() {
  if (window.XLSX) return Promise.resolve();
  return sheetJsLoading || (sheetJsLoading = new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = 'vendor/xlsx.full.min.js'; // SheetJS 0.18.5 (Apache-2.0)
    s.onload = ok; s.onerror = () => { sheetJsLoading = null; fail(new Error('Não carregou o leitor de Excel. Cole os dados copiados da planilha.')); };
    document.head.appendChild(s);
  }));
}
async function readFile(file) {
  const buf = new Uint8Array(await file.arrayBuffer());
  // Planilha de verdade (xlsx = zip "PK", xls = OLE "D0 CF"); o resto é texto (CSV/TSV), mesmo sem extensão.
  const isZip = buf[0] === 0x50 && buf[1] === 0x4B;
  const isOle = buf[0] === 0xD0 && buf[1] === 0xCF;
  if (!isZip && !isOle) {
    let txt = new TextDecoder('utf-8').decode(buf);
    if (txt.includes('\uFFFD')) txt = new TextDecoder('windows-1252').decode(buf); // CSV salvo pelo Excel em ANSI
    return parseText(txt);
  }
  await loadSheetJs();
  const wb = XLSX.read(buf, { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  return XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' })
    .map(r => r.map(v => typeof v === 'number' ? String(v) : String(v ?? '').trim()));
}
function parseText(txt) {
  const lines = String(txt).replace(/^\uFEFF/, '').replace(/\r/g, '').split('\n').filter(l => l.trim());
  if (!lines.length) return [];
  const h = lines[0].replace(/"[^"]*"/g, '');
  const cnt = ch => h.split(ch).length - 1;
  const sep = [['\t', cnt('\t')], [';', cnt(';')], [',', cnt(',')]].sort((a, b) => b[1] - a[1])[0][0];
  return lines.map(l => {
    const out = []; let cur = '', q = false;
    for (let k = 0; k < l.length; k++) {
      const ch = l[k];
      if (ch === '"') { if (q && l[k + 1] === '"') { cur += '"'; k++; } else q = !q; }
      else if (ch === sep && !q) { out.push(cur.replace(/\s+/g, ' ').trim()); cur = ''; } else cur += ch;
    }
    out.push(cur.replace(/\s+/g, ' ').trim()); return out;
  });
}
function detect(rows) {
  rows = rows.filter(r => r.some(c => String(c).trim()));
  const first = rows[0] || [];
  const headerLike = first.some(c => /[a-zà-ú]{3,}/i.test(c) && !/\d{6,}/.test(c)) && first.some(c => /(nome|tel|fone|cel|whats|cliente|lead|phone|contato|id)/i.test(c));
  const head = headerLike ? first.map((c, k) => String(c).replace(/^\uFEFF/, '').trim() || `Coluna ${k + 1}`) : first.map((c, k) => `Coluna ${k + 1}`);
  const body = headerLike ? rows.slice(1) : rows;
  const width = Math.max(head.length, ...body.map(r => r.length));
  while (head.length < width) head.push(`Coluna ${head.length + 1}`);
  const find = re => head.findIndex(h => re.test(h));
  let tel = find(/(celular|whats|telefone|fone|phone|tel\b|n[uú]mero)/i);
  let nome = find(/^(nome|cliente|name|lead$|contato$)|nome/i);
  const id = find(/^(id|c[oó]d|cv\b|id.?lead|lead.?id|c[oó]digo)/i);
  const emp = find(/(empreend|produto|im[oó]vel|projeto)/i);
  if (tel < 0) { // coluna com mais valores que parecem telefone
    let best = -1, sc = 0;
    for (let k = 0; k < width; k++) { const n = body.filter(r => String(r[k] || '').replace(/\D/g, '').length >= 8).length; if (n > sc) { sc = n; best = k; } }
    tel = best;
  }
  if (nome < 0) {
    let best = -1, sc = 0;
    for (let k = 0; k < width; k++) { if (k === tel) continue; const n = body.filter(r => /^[\p{L} .'-]{2,}$/u.test(String(r[k] || ''))).length; if (n > sc) { sc = n; best = k; } }
    nome = best;
  }
  return { head, body, map: { nome, tel, id, emp } };
}

let draft = null; // planilha em preparação
function viewNew() {
  setNav('g/nova');
  const c = cfg();
  const hoje = new Date();
  $('#app').innerHTML = `
    <h1>Nova lista</h1>
    <p class="muted small">Use para base antiga e reativação. Lead novo continua com o Avante.</p>
    <div class="panel">
      <label for="ln">Nome do lote</label><input id="ln" value="Lista ${pad(hoje.getDate())}/${pad(hoje.getMonth() + 1)}">
      <div style="margin-top:10px"><label for="file">Planilha (.xlsx, .xls ou .csv)</label><input id="file" type="file" accept=".xlsx,.xls,.csv,.txt,.tsv,text/csv,text/plain,text/comma-separated-values,application/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"><div id="fileInfo" class="small muted" style="margin-top:4px"></div></div>
      <div style="margin-top:10px"><label for="paste">ou cole aqui (copiado do Excel/Sheets, com cabeçalho)</label><textarea id="paste" placeholder="Nome&#9;Telefone&#9;ID"></textarea></div>
      <div class="row" style="margin-top:8px"><button class="btn" id="readPaste">Ler colado</button></div>
    </div>
    <div id="mapping"></div>`;
  $('#file').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    $('#fileInfo').textContent = 'Lendo ' + f.name + '…';
    try {
      draft = detect(await readFile(f));
      $('#fileInfo').textContent = `${f.name}: ${draft.body.length} linhas, colunas ${draft.head.join(', ')}`;
      drawMapping();
      $('#mapping').scrollIntoView({ behavior: 'smooth' });
    } catch (err) { $('#fileInfo').innerHTML = `<span class="status bad">Não consegui ler ${esc(f.name)}: ${esc(err.message || err)}. Tente colar as colunas no campo abaixo.</span>`; }
  };
  $('#readPaste').onclick = () => { draft = detect(parseText($('#paste').value)); drawMapping(); $('#mapping').scrollIntoView({ behavior: 'smooth' }); };
  if (draft) drawMapping();
}

function buildLeads(c, excl) {
  const area = c.area.split(/[,; ]+/).map(s => s.trim()).filter(Boolean);
  if (!area.length) area.push('51');
  const m = draft.map; const seen = new Set();
  const ok = [], bad = [], dup = [], exc = [];
  draft.body.forEach((r, k) => {
    const rawNome = m.nome >= 0 ? r[m.nome] : ''; const rawTel = m.tel >= 0 ? r[m.tel] : '';
    if (!String(rawNome).trim() && !String(rawTel).trim()) return;
    const p = normPhone(rawTel, area);
    const n = nameInfo(rawNome);
    const id = m.id >= 0 ? String(r[m.id] || '').trim() : '';
    const emp = m.emp >= 0 ? String(r[m.emp] || '').trim() : '';
    if (!p.ok) { bad.push({ linha: k + 1, nome: rawNome, tel: rawTel, motivo: p.motivo }); return; }
    if (excl.has(p.num)) { exc.push(p.num); return; }
    if (seen.has(p.num)) { dup.push({ linha: k + 1, nome: rawNome, tel: rawTel }); return; }
    seen.add(p.num);
    const flags = [n.flag, ...p.flags].filter(Boolean).join(' ');
    ok.push({ id, nome: n.nome, primeiro: n.primeiro, num: p.num, flag: flags, emp, movel: p.movel, foraArea: p.flags.some(f => f.includes('fora da região')), semNome: !n.primeiro });
  });
  return { ok, bad, dup, exc };
}

function drawMapping() {
  const c = cfg();
  const opts = sel => `<option value="-1">(nenhuma)</option>` + draft.head.map((h, k) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(h)}</option>`).join('');
  const team = c.corretores.filter(r => r.nome.trim());
  const t = c.t || DEFAULT_T;
  $('#mapping').innerHTML = `
    <h2>Colunas</h2>
    <div class="panel grid2">
      <div><label for="mNome">Nome</label><select id="mNome">${opts(draft.map.nome)}</select></div>
      <div><label for="mTel">Telefone</label><select id="mTel">${opts(draft.map.tel)}</select></div>
      <div><label for="mId">Código do lead no CV (opcional)</label><select id="mId">${opts(draft.map.id)}</select></div>
      <div><label for="mEmp">Empreendimento (opcional)</label><select id="mEmp">${opts(draft.map.emp)}</select></div>
      <div style="grid-column:1/-1"><label for="excl">Não ligar para estes números (opcional: leads em atendimento no Avante, pedidos de parar)</label><textarea id="excl" placeholder="Um por linha"></textarea></div>
    </div>
    <div id="preview"></div>
    <h2>Distribuição</h2>
    <div class="panel">
      ${team.length ? team.map((r, k) => `<label class="check"><input type="checkbox" data-b="${k}" checked> ${esc(r.nome)}${r.w ? '' : ' <span class="muted small">(sem WhatsApp cadastrado)</span>'}</label>`).join('') : `<div class="banner" style="margin-top:0">Nenhum corretor cadastrado em <a href="#g">Equipe</a>. Vou gerar uma lista só para você. Para dividir com a equipe, cadastre os corretores e volte aqui.</div>
      <label for="solo" style="margin-top:10px">Seu nome na abertura (“Aqui é ___ da ${esc(c.empresa)}”)</label><input id="solo" value="${esc(c.gestor || 'Julio')}">`}
      <div class="grid2" style="margin-top:10px">
        <div><label for="max">Máx. de ligações por lead</label><input id="max" type="number" min="1" max="7" value="${c.max}"></div>
        <div><label for="dias">Em quantos dias</label><input id="dias" type="number" min="1" max="14" value="${c.dias}"></div>
      </div>
      <label class="check" style="margin-top:10px"><input type="checkbox" id="shuffle" checked> Embaralhar antes de distribuir (evita um corretor pegar só os mais antigos)</label>
      <label class="check"><input type="checkbox" id="ab"> Teste A/B de abertura (metade dos leads de cada corretor com a abertura B)</label>
    </div>
    <h2>Abertura</h2>
    <div class="panel">
      <p class="small muted">O começo é fixo: “Oi, [nome]? Aqui é [corretor] da ${esc(c.empresa)}.” Sem nome real vira “Oi, tudo bem? Aqui é [corretor] da ${esc(c.empresa)}. Com quem eu falo?”. Você edita o que vem depois. Pode usar {empreendimento}.</p>
      <label for="tAl">A · ligação</label><textarea id="tAl">${esc(t.A.l)}</textarea>
      <label for="tAm" style="margin-top:8px">A · WhatsApp/SMS</label><textarea id="tAm">${esc(t.A.m)}</textarea>
      <div id="bBox" hidden>
        <label for="tBl" style="margin-top:8px">B · ligação</label><textarea id="tBl">${esc(t.B.l)}</textarea>
        <label for="tBm" style="margin-top:8px">B · WhatsApp/SMS</label><textarea id="tBm">${esc(t.B.m)}</textarea>
      </div>
    </div>
    <div class="row" style="margin-top:14px"><button class="btn primary" id="gen">Gerar listas</button></div>
    <div id="out"></div>`;
  const excl = () => new Set($('#excl').value.split(/\n+/).map(x => normPhone(x, (cfg().area || '51').split(/[,; ]+/))).filter(p => p.ok).map(p => p.num));
  const preview = () => {
    draft.map = { nome: +$('#mNome').value, tel: +$('#mTel').value, id: +$('#mId').value, emp: +$('#mEmp').value };
    const r = buildLeads(cfg(), excl());
    $('#preview').innerHTML = `<div class="stats">
      ${[[draft.body.length, 'linhas'], [r.ok.length, 'válidos'], [r.bad.length, 'inválidos'], [r.dup.length, 'duplicados'], [r.exc.length, 'excluídos'], [r.ok.filter(x => x.foraArea).length, 'fora da região'], [r.ok.filter(x => x.semNome).length, 'sem nome real'], [r.ok.filter(x => !x.movel).length, 'fixos']]
        .map(([v, t2]) => `<div class="stat"><b>${v}</b><span>${t2}</span></div>`).join('')}</div>
      ${r.ok.length ? `<div class="tablewrap"><table><tr><th>Nome</th><th>Abre com</th><th>Número</th><th>Alerta</th></tr>${r.ok.slice(0, 5).map(x => `<tr><td>${esc(x.nome)}</td><td>${esc(x.primeiro || 'sem nome')}</td><td>+${x.num}</td><td>${esc(x.flag).slice(0, 60)}</td></tr>`).join('')}</table></div><p class="small muted">Prévia dos 5 primeiros.</p>` : ''}
      ${r.bad.length ? `<p class="small"><button class="btn sm" id="dlBad">Baixar inválidos (${r.bad.length})</button></p>` : ''}`;
    const b = $('#dlBad'); if (b) b.onclick = () => downloadCsv('invalidos.csv', [['linha', 'nome', 'telefone', 'motivo'], ...r.bad.map(x => [x.linha, x.nome, x.tel, x.motivo])]);
  };
  ['mNome', 'mTel', 'mId', 'mEmp'].forEach(id => { $('#' + id).onchange = preview; });
  $('#excl').oninput = preview;
  $('#ab').onchange = e => { $('#bBox').hidden = !e.target.checked; };
  preview();
  $('#gen').onclick = async () => {
    const b = $('#gen'); b.disabled = true; b.textContent = 'Gerando…';
    try { await generate(); }
    catch (e) { showErr('Erro ao gerar: ' + (e && e.message || e) + '. Me mande print desta tela.'); }
    finally { b.disabled = false; b.textContent = 'Gerar listas'; }
  };
}

async function generate() {
  const c = cfg();
  c.t = { A: { l: $('#tAl').value.trim(), m: $('#tAm').value.trim() }, B: { l: $('#tBl').value.trim(), m: $('#tBm').value.trim() } };
  c.area = String(c.area || '51'); c.cv = String(c.cv || ''); c.gestor = String(c.gestor || ''); c.empresa = String(c.empresa || 'Ápice');
  c.max = Math.max(1, +$('#max').value || 3); c.dias = Math.max(1, +$('#dias').value || 2);
  saveCfg(c);
  const all = c.corretores.filter(r => (r.nome || '').trim());
  let team = all.filter((r, k) => { const cb = document.querySelector(`[data-b="${k}"]`); return cb && cb.checked; });
  if (!all.length) {
    const solo = ($('#solo') && $('#solo').value.trim()) || '';
    if (!solo) return showErr('Escreva seu nome no campo acima para a abertura.');
    team = [{ nome: solo, w: c.gw }];
  }
  if (!team.length) return showErr('Marque pelo menos um corretor na Distribuição.');
  const exclSet = new Set($('#excl').value.split(/\n+/).map(x => normPhone(x, c.area.split(/[,; ]+/))).filter(p => p.ok).map(p => p.num));
  const { ok } = buildLeads(c, exclSet);
  if (!ok.length) return showErr('Nenhum lead válido. Confira se as colunas Nome e Telefone estão certas lá em cima.');
  const leads = ok.slice();
  if ($('#shuffle').checked) for (let k = leads.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [leads[k], leads[j]] = [leads[j], leads[k]]; }
  const ab = $('#ab').checked;
  const buckets = team.map(() => []);
  leads.forEach((l, k) => buckets[k % team.length].push(l));
  const loteId = uid(5); const ln = $('#ln').value.trim() || 'Lista'; const cr = now();
  const lote = { id: loteId, ln, cr, ab, max: c.max, dias: c.dias, brokers: [] };
  for (let k = 0; k < team.length; k++) {
    const r = team[k];
    const L = {
      v: 1, id: `${loteId}-${k + 1}`, lote: loteId, ln, cr, g: c.gestor.trim(), gw: normPhone(c.gw, ['51']).num || '',
      c: r.nome.trim(), e: c.empresa.trim() || 'Ápice', cv: c.cv.trim(), max: c.max, dias: c.dias, ab,
      t: ab ? c.t : { A: c.t.A },
      leads: buckets[k].map((l, j) => [l.id, l.nome, l.primeiro, l.num, l.flag, l.emp, ab && j % 2 ? 'B' : 'A', l.movel ? 1 : 0])
    };
    const link = baseUrl() + '#l=' + await pack(L);
    lote.brokers.push({ c: L.c, w: r.w, listId: L.id, leads: L.leads, link });
  }
  const lotes = store.get('dc:lotes', {}); lotes[loteId] = lote; store.set('dc:lotes', lotes);
  drawLinks(lote, $('#out'));
  $('#out').scrollIntoView({ behavior: 'smooth' });
}

function showErr(msg) {
  const out = $('#out'); out.innerHTML = `<div class="banner">${esc(msg)}</div>`;
  out.scrollIntoView({ behavior: 'smooth', block: 'center' }); toast(msg);
}

function drawLinks(lote, el) {
  el.innerHTML = `<h2>Links de ${esc(lote.ln)}</h2>
    <p class="small muted">Mande cada link para o corretor. Ele abre no celular e a lista fica salva lá. Se o link não abrir completo no WhatsApp, use “Copiar link” e mande como texto.</p>
    ${lote.brokers.map((b, k) => {
      const w = normPhone(b.w, ['51']);
      const txt = `${b.c}, sua lista de ligação (${lote.ln}, ${b.leads.length} leads). Abra no celular: ${b.link}`;
      return `<div class="panel"><div class="ctop"><span class="name">${esc(b.c)}</span><span class="idx">${b.leads.length} leads</span></div>
        <div class="linkbox">${esc(b.link)}</div>
        <div class="row" style="margin-top:8px">
          <a class="btn wa" href="https://wa.me/${w.ok ? w.num : ''}?text=${encodeURIComponent(txt)}" target="_blank" rel="noopener">Enviar pelo WhatsApp</a>
          <button class="btn" data-copylink="${k}">Copiar link</button>
          <a class="btn" href="${esc(b.link)}">Abrir aqui</a>
        </div></div>`;
    }).join('')}`;
  el.onclick = e => { const k = e.target.dataset.copylink; if (k != null) copy(lote.brokers[+k].link); };
}

// ---- resultados ----
async function importResult(code) {
  const m = String(code).match(/#r=([A-Za-z0-9_-]+)/) || String(code).trim().match(/^([01][A-Za-z0-9_-]{8,})$/);
  if (!m) throw new Error('Não encontrei o código de resultados nesse texto');
  const R = await unpack(m[1]);
  if (!R || !R.id || !R.a) throw new Error('Código inválido');
  const all = store.get('dc:res', {});
  if (all[R.id] && all[R.id].at > R.at) return { R, old: true };
  all[R.id] = R; store.set('dc:res', all);
  return { R, old: false };
}

function collect(loteFilter) {
  const lotes = store.get('dc:lotes', {}); const res = store.get('dc:res', {});
  const rows = []; // uma linha por lead
  Object.values(lotes).forEach(lote => {
    if (loteFilter && lote.id !== loteFilter) return;
    lote.brokers.forEach(b => {
      const R = res[b.listId]; const L = { max: lote.max, dias: lote.dias };
      b.leads.forEach((lead, i) => {
        const att = R && R.a[i] ? R.a[i] : [];
        rows.push({ lote, b, lead, att, st: leadState(L, att), R });
      });
    });
  });
  // resultados de listas que não foram criadas neste aparelho
  const orphan = Object.values(res).filter(R => !lotes[R.lote] && (!loteFilter || R.lote === loteFilter));
  return { rows, orphan, lotes, res };
}
const pct = (a, b) => b ? Math.round(100 * a / b) + '%' : '–';

function viewResults() {
  setNav('g/res');
  const lotes = store.get('dc:lotes', {});
  const ids = Object.keys(lotes).sort((a, b) => lotes[b].cr - lotes[a].cr);
  ui.lote = ui.lote && lotes[ui.lote] ? ui.lote : '';
  $('#app').innerHTML = `
    <h1>Resultados da equipe</h1>
    <div class="panel">
      <label for="imp">Cole o que o corretor mandou (texto com link)</label>
      <textarea id="imp" placeholder="Resultados Lista 03/12 · ..."></textarea>
      <div class="row" style="margin-top:8px"><button class="btn primary" id="doImp">Importar</button>
      <span class="small muted">Ou só abra o link que ele mandou neste aparelho.</span></div>
    </div>
    <div class="row" style="margin-top:12px"><label for="selLote" style="margin:0">Lote</label>
      <select id="selLote" style="width:auto"><option value="">Todos</option>${ids.map(id => `<option value="${id}" ${ui.lote === id ? 'selected' : ''}>${esc(lotes[id].ln)} · ${fmt(lotes[id].cr)}</option>`).join('')}</select>
      <button class="btn sm" id="csv">Exportar CSV</button></div>
    <div id="dash"></div>
    <div id="links"></div>`;
  $('#doImp').onclick = async () => {
    try { const { R, old } = await importResult($('#imp').value); toast(old ? 'Já havia uma versão mais nova' : `Importado: ${R.c}`); $('#imp').value = ''; drawDash(); }
    catch (e) { toast(e.message); }
  };
  $('#selLote').onchange = e => { ui.lote = e.target.value; drawDash(); };
  $('#csv').onclick = () => exportCsv();
  drawDash();
}

function drawDash() {
  const { rows, orphan } = collect(ui.lote);
  const el = $('#dash');
  if (!rows.length) { el.innerHTML = '<div class="panel muted">Nenhuma lista gerada neste aparelho ainda.</div>'; $('#links').innerHTML = ''; return; }
  const agg = rs => {
    const w = rs.filter(r => r.att.length);
    const calls = rs.reduce((a, r) => a + r.att.filter(x => x[1] === 'L').length, 0);
    const firsts = w.map(r => (r.att[0][0] - r.lote.cr) / 3600000);
    return {
      n: rs.length, w: w.length, calls, cont: rs.filter(r => r.st.contato).length,
      av: rs.filter(r => r.st.res === 'av').length, rm: rs.filter(r => r.att.some(x => x[2] === 'rm') && !r.st.closed).length,
      nq: rs.filter(r => r.st.res === 'nq' || r.st.res === 'pp').length, ne: rs.filter(r => r.st.res === 'ne').length,
      esg: rs.filter(r => r.st.esgotado).length,
      h1: firsts.length ? (firsts.reduce((a, b) => a + b, 0) / firsts.length).toFixed(1) : '–'
    };
  };
  const T = agg(rows);
  const byBroker = {}; rows.forEach(r => { const k = r.b.c + '|' + r.b.listId; (byBroker[k] = byBroker[k] || []).push(r); });
  const brokerAgg = {}; Object.values(byBroker).forEach(rs => { const n = rs[0].b.c; (brokerAgg[n] = brokerAgg[n] || []).push(...rs); });
  const lastAt = name => Math.max(0, ...rows.filter(r => r.b.c === name && r.R).map(r => r.R.at));
  const line = (label, a, extra = '') => `<tr><td>${label}</td><td class="n">${a.n}</td><td class="n">${a.w}</td><td class="n">${a.calls}</td><td class="n">${a.cont} · ${pct(a.cont, a.w)}</td><td class="n">${a.av} · ${pct(a.av, a.w)}</td><td class="n">${a.rm}</td><td class="n">${a.nq}</td><td class="n">${a.ne}</td><td class="n">${a.esg}</td><td class="n">${a.h1}</td>${extra}</tr>`;
  const head = `<tr><th></th><th class="n">Leads</th><th class="n">Trabalhados</th><th class="n">Ligações</th><th class="n">Contato</th><th class="n">Avançou</th><th class="n">Retorno</th><th class="n">Não quer</th><th class="n">Nº errado</th><th class="n">Esgotados</th><th class="n">h até 1ª</th>`;
  // motivos
  const motCount = tipo => { const c = {}; rows.forEach(r => r.att.forEach(x => { if (x[2] === tipo) { const k = x[3] && MOT[tipo][x[3]] ? MOT[tipo][x[3]] : 'Não informado'; c[k] = (c[k] || 0) + 1; } })); return Object.entries(c).sort((a, b) => b[1] - a[1]); };
  // faixa horária das ligações
  const faixa = t => { const h = new Date(t).getHours(); return h < 8 ? 'Antes das 8h' : h < 12 ? '8h–12h' : h < 14 ? '12h–14h' : h < 18 ? '14h–18h' : h < 20 ? '18h–20h' : 'Depois das 20h'; };
  const fx = {}; rows.forEach(r => r.att.forEach(x => { if (x[1] !== 'L') return; const k = faixa(x[0]); fx[k] = fx[k] || { n: 0, c: 0 }; fx[k].n++; if (CONTATO.has(x[2])) fx[k].c++; }));
  const fxOrder = ['Antes das 8h', '8h–12h', '12h–14h', '14h–18h', '18h–20h', 'Depois das 20h'].filter(k => fx[k]);
  const hasAB = rows.some(r => r.lote.ab);
  const flagged = rows.filter(r => !r.lead[2]); const named = rows.filter(r => r.lead[2]);
  el.innerHTML = `
    <div class="stats">${[[T.n, 'leads'], [T.w, 'trabalhados'], [T.calls, 'ligações'], [pct(T.cont, T.w), 'contato'], [T.av, 'avançaram'], [pct(T.av, T.w), 'avanço']].map(([v, t]) => `<div class="stat"><b>${v}</b><span>${t}</span></div>`).join('')}</div>
    <h2>Por corretor</h2>
    <div class="tablewrap"><table>${head}<th>Atualizado</th></tr>${Object.entries(brokerAgg).map(([n, rs]) => line(esc(n), agg(rs), `<td>${lastAt(n) ? fmt(lastAt(n)) : 'sem envio'}</td>`)).join('')}${line('<b>Total</b>', T, '<td></td>')}</table></div>
    <p class="small muted">Contato e avanço são sobre leads trabalhados. “h até 1ª” é o tempo médio entre gerar a lista e a primeira tentativa.</p>
    ${hasAB ? `<h2>Abertura A × B</h2><div class="tablewrap"><table>${head}</tr>${['A', 'B'].map(v => line('Abertura ' + v, agg(rows.filter(r => r.lote.ab && r.lead[6] === v)))).join('')}</table></div>
      <p class="small muted">Com menos de 20 leads trabalhados em cada lado, trate como sinal, não como conclusão.</p>` : ''}
    <h2>Com nome × sem nome real</h2>
    <div class="tablewrap"><table>${head}</tr>${line('Com nome', agg(named))}${line('Sem nome', agg(flagged))}</table></div>
    <h2>Ligações por horário</h2>
    ${fxOrder.length ? `<div class="tablewrap"><table><tr><th>Faixa</th><th class="n">Ligações</th><th class="n">Atendidas com conversa</th></tr>${fxOrder.map(k => `<tr><td>${k}</td><td class="n">${fx[k].n}</td><td class="n">${fx[k].c} · ${pct(fx[k].c, fx[k].n)}</td></tr>`).join('')}</table></div>` : '<p class="muted small">Sem ligações registradas.</p>'}
    <div class="grid2">
      <div><h2>Por que não avançou</h2>${motCount('nq').map(([k, v]) => `<div class="row small"><b>${v}</b> ${esc(k)}</div>`).join('') || '<p class="muted small">Nada ainda.</p>'}</div>
      <div><h2>Próximo passo de quem avançou</h2>${motCount('av').map(([k, v]) => `<div class="row small"><b>${v}</b> ${esc(k)}</div>`).join('') || '<p class="muted small">Nada ainda.</p>'}</div>
    </div>
    ${orphan.length ? `<p class="small muted">${orphan.length} envio(s) de listas que não foram criadas neste aparelho (${orphan.map(R => esc(R.c + ' · ' + R.ln)).join(', ')}). Para entrarem no painel, gere as listas e importe os resultados no mesmo aparelho.</p>` : ''}`;
  if (ui.lote) { const lote = store.get('dc:lotes', {})[ui.lote]; drawLinks(lote, $('#links')); } else $('#links').innerHTML = '';
}

function exportCsv() {
  const { rows } = collect(ui.lote);
  const out = [['lote', 'data_lote', 'corretor', 'cv', 'nome', 'telefone', 'abertura', 'sem_nome', 'tentativa', 'data_hora', 'canal', 'resultado', 'motivo', 'situacao_final']];
  rows.forEach(r => {
    const base = [r.lote.ln, fmt(r.lote.cr), r.b.c, r.lead[0], r.lead[1], '+' + r.lead[3], r.lead[6], r.lead[2] ? 'nao' : 'sim'];
    if (!r.att.length) out.push([...base, 0, '', '', '', '', r.st.label]);
    r.att.forEach((x, k) => out.push([...base, k + 1, fmt(x[0]), CANAL[x[1]], RES[x[2]], x[3] && MOT[x[2]] ? MOT[x[2]][x[3]] : '', r.st.label]));
  });
  downloadCsv(`resultados-${ui.lote || 'todos'}.csv`, out);
}
function downloadCsv(name, rows) {
  const csv = '﻿' + rows.map(r => r.map(v => { const s = String(v ?? ''); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(';')).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

// =====================================================================
// rotas
// =====================================================================
async function route() {
  const h = location.hash.slice(1);
  try {
    if (h.startsWith('l=')) {
      const L = await unpack(h.slice(2));
      const prev = store.get(listKey(L.id));
      saveList({ L, att: prev ? prev.att : {}, pend: prev ? prev.pend : {} });
      history.replaceState(null, '', '#c/' + L.id);
      toast(prev ? 'Lista atualizada' : 'Lista salva neste celular');
      return viewBroker(L.id);
    }
    if (h.startsWith('r=')) {
      const { R, old } = await importResult('#' + h);
      history.replaceState(null, '', '#g/res');
      toast(old ? 'Já havia uma versão mais nova' : `Resultados de ${R.c} importados`);
      return viewResults();
    }
  } catch (e) {
    $('#app').innerHTML = `<div class="panel"><b>Não consegui abrir este link.</b><p class="muted">Motivo: ${esc(e && e.message || e)}. Peça para o gestor reenviar usando “Copiar link”: às vezes o WhatsApp corta links longos.</p></div>`;
    return;
  }
  if (h.startsWith('c/')) return viewBroker(h.slice(2));
  if (h === 'g') return viewTeam();
  if (h === 'g/nova') return viewNew();
  if (h === 'g/res') return viewResults();
  return viewHome();
}
window.addEventListener('error', e => toast('Erro: ' + (e.message || 'desconhecido')));
window.addEventListener('unhandledrejection', e => toast('Erro: ' + ((e.reason && e.reason.message) || e.reason)));
window.addEventListener('hashchange', route);
$('#home').addEventListener('click', e => { e.preventDefault(); location.hash = ''; });
route();
