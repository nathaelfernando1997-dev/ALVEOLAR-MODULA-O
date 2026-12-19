// Modulação das lajes alveolares sobre cada pavimento.
// Os ambientes saem da malha formada pelos eixos das paredes; cada ambiente
// retangular recebe painéis que vencem o menor vão apoiados nas paredes.
import type { Regras, Trecho, Pavimento, Ajustes, Box, LinhaProjeto } from './model.ts';

export interface Ambiente { id: string; pav: string; x0: number; x1: number; y0: number; y1: number; // eixos
  apoio: { o: boolean; l: boolean; s: boolean; n: boolean };  // oeste, leste, sul, norte têm parede
  esp: { o: number; l: number; s: number; n: number };
  externo?: { o: boolean; l: boolean; s: boolean; n: boolean } }  // lado que dá para fora (sem laje do outro lado)
export interface PainelLaje { num: number; amb: string; pav: string; x0: number; y0: number; x1: number; y1: number; comp: number; larg: number; sentido: 'H' | 'V';
  dente?: { x0: number; y0: number; x1: number; y1: number };   // recorte num canto (painel em L para encaixar)
  furos?: { x0: number; y0: number; x1: number; y1: number; nome?: string }[] }   // furos que atravessam o painel (coordenadas da planta)
export const areaFuros = (p: { furos?: { x0: number; y0: number; x1: number; y1: number }[] }) => (p.furos ?? []).reduce((s, f) => s + (f.x1 - f.x0) * (f.y1 - f.y0), 0);
export const areaLaje = (p: PainelLaje) => p.comp * p.larg - (p.dente ? (p.dente.x1 - p.dente.x0) * (p.dente.y1 - p.dente.y0) : 0) - areaFuros(p);
// furo no sistema local do painel: u = comprimento (sentido do vão), v = largura
export const furosLocal = (p: PainelLaje) => (p.furos ?? []).map(f => p.sentido === 'H'
  ? { u0: f.x0 - p.x0, u1: f.x1 - p.x0, v0: f.y0 - p.y0, v1: f.y1 - p.y0, nome: f.nome }
  : { u0: f.y0 - p.y0, u1: f.y1 - p.y0, v0: f.x0 - p.x0, v1: f.x1 - p.x0, nome: f.nome });
export interface LajeAmb extends Ambiente { apoioLado?: Record<'o' | 'l' | 's' | 'n', number>; incluida: boolean; sentido: 'H' | 'V' | null; vao: number; aviso?: string; info?: string; vigas: number[]; apoiosParede: number[] }

const agrupa = (vs: number[], tol = 0.06) => {
  const s = [...vs].sort((a, b) => a - b); const out: number[] = [];
  for (const v of s) if (!out.length || v - out[out.length - 1] > tol) out.push(v); else out[out.length - 1] = (out[out.length - 1] + v) / 2;
  return out;
};

// extras = apoios que não são parede (viga na linha de piso); vazios = áreas sem laje (VAZIO do pavimento de cima)
// op.fechar = cálculo novo (motor 2): fecha quinas abertas e tira sobras minúsculas
// op.cobertas = ambientes do pavimento de cima (nesta planta): área sem paredes embaixo deles (garagem, varanda) leva laje,
// apoiada em vigas na borda, que voltam em `op.vigasBorda`
export function ambientes(pav: Pavimento, ts: Trecho[], extras: Trecho[] = [], vazios: Box[] = [], op: { fechar?: boolean; cobertas?: Box[]; vigasBorda?: Trecho[]; juntar?: { o: 'H' | 'V'; c: number; a: number; b: number }[]; separar?: { o: 'H' | 'V'; c: number; a: number; b: number }[] } = {}): Ambiente[] {
  let cobertas = op.cobertas ?? [];
  const vigasBorda = op.vigasBorda;
  if (cobertas.length) {
    // só as áreas de cima que ficam (quase todas) fora dos ambientes daqui
    const base = ambientes(pav, ts, extras, vazios, { fechar: op.fechar, juntar: op.juntar, separar: op.separar });
    const sob = (b: Box) => base.reduce((s, a) => s + Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)), 0);
    cobertas = cobertas.filter(b => { const A = (b.x1 - b.x0) * (b.y1 - b.y0); return A > 1 && A - sob(b) > 0.3 * A; });
    if (!cobertas.length) return base;
  }
  const T0 = [...ts.filter(t => t.pav === pav.id), ...extras];
  // ponta que para antes do eixo da parede perpendicular (quina com pilar/shaft, parede torta) vai até ele
  const chega = (q: Trecho, c: number) => q.s - 0.12 <= c && c <= q.e + 0.12;
  const ate = (t: Trecho, lim: number, dir: 1 | -1) => T0.filter(q => q.o !== t.o && chega(q, t.c) && dir * (q.c - lim) > 0 && dir * (q.c - lim) <= 0.4)
    .reduce((m, q) => dir * (q.c - m) > 0 ? q.c : m, lim);
  const T = op.fechar ? T0.map(t => ({ ...t, s: ate(t, t.s, -1), e: ate(t, t.e, 1) })) : T0;
  const separar = op.separar ?? [];   // linhas que só separam ambientes (não são apoio nem viga)
  const xs = agrupa([...T.filter(t => t.o === 'V').map(t => t.c), ...[...vazios, ...cobertas].flatMap(v => [v.x0, v.x1]), ...separar.filter(l => l.o === 'V').map(l => l.c)]);
  const ys = agrupa([...T.filter(t => t.o === 'H').map(t => t.c), ...[...vazios, ...cobertas].flatMap(v => [v.y0, v.y1]), ...separar.filter(l => l.o === 'H').map(l => l.c)]);
  if (xs.length < 2 || ys.length < 2) return [];
  // parede cobrindo uma aresta da malha (folga para colunas nos encontros)
  // a aresta pode estar coberta por mais de um trecho (parede dividida nos encontros em T)
  const juntar = op.juntar ?? [];
  const parede = (o: 'H' | 'V', c: number, a: number, b: number) => {
    // trecho marcado para juntar os ambientes: a laje passa por cima da parede
    if (juntar.some(j => j.o === o && Math.abs(j.c - c) < 0.08 && j.a <= (a + b) / 2 && (a + b) / 2 <= j.b)) return undefined;
    const ps = T.filter(t => t.o === o && Math.abs(t.c - c) < 0.08 && t.s < b && t.e > a).sort((p, q) => p.s - q.s);
    if (!ps.length) return undefined;
    let pos = a;
    for (const t of ps) { if (t.s - pos > 0.25) return undefined; pos = Math.max(pos, t.e); }
    return b - pos > 0.25 ? undefined : ps[0];
  };
  const nx = xs.length - 1, ny = ys.length - 1;
  const id = (i: number, j: number) => j * nx + i;
  const fora = new Array(nx * ny).fill(false);
  // células ligadas à borda sem atravessar parede = área externa
  const fila: [number, number][] = [];
  for (let i = 0; i < nx; i++) { fila.push([i, 0], [i, ny - 1]); }
  for (let j = 0; j < ny; j++) { fila.push([0, j], [nx - 1, j]); }
  const abertoBorda = (i: number, j: number) =>
    (i === 0 && !parede('V', xs[0], ys[j], ys[j + 1])) || (i === nx - 1 && !parede('V', xs[nx], ys[j], ys[j + 1])) ||
    (j === 0 && !parede('H', ys[0], xs[i], xs[i + 1])) || (j === ny - 1 && !parede('H', ys[ny], xs[i], xs[i + 1]));
  const seed = fila.filter(([i, j]) => abertoBorda(i, j));
  for (const [i, j] of seed) fora[id(i, j)] = true;
  const viz = (i: number, j: number): [number, number, boolean][] => [
    [i - 1, j, !!(i > 0 && !parede('V', xs[i], ys[j], ys[j + 1]))], [i + 1, j, !!(i < nx - 1 && !parede('V', xs[i + 1], ys[j], ys[j + 1]))],
    [i, j - 1, !!(j > 0 && !parede('H', ys[j], xs[i], xs[i + 1]))], [i, j + 1, !!(j < ny - 1 && !parede('H', ys[j + 1], xs[i], xs[i + 1]))],
  ];
  const pilha = [...seed];
  while (pilha.length) { const [i, j] = pilha.pop()!; for (const [a, b, ok] of viz(i, j)) if (ok && !fora[id(a, b)]) { fora[id(a, b)] = true; pilha.push([a, b]); } }
  // células dentro de um vazio não levam laje
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const cx = (xs[i] + xs[i + 1]) / 2, cy = (ys[j] + ys[j + 1]) / 2;
    if (vazios.some(v => cx > v.x0 && cx < v.x1 && cy > v.y0 && cy < v.y1)) fora[id(i, j)] = true;
  }
  // embaixo do pavimento de cima sem paredes: leva laje; onde a borda não tem parede, viga
  if (cobertas.length) {
    const novo = new Array(nx * ny).fill(false);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const cx = (xs[i] + xs[i + 1]) / 2, cy = (ys[j] + ys[j + 1]) / 2;
      if (fora[id(i, j)] && !vazios.some(v => cx > v.x0 && cx < v.x1 && cy > v.y0 && cy < v.y1) &&
        cobertas.some(v => cx > v.x0 && cx < v.x1 && cy > v.y0 && cy < v.y1)) { fora[id(i, j)] = false; novo[id(i, j)] = true; }
    }
    const fo = (i: number, j: number) => i < 0 || j < 0 || i >= nx || j >= ny || fora[id(i, j)];
    const arestas: { o: 'H' | 'V'; c: number; a: number; b: number }[] = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      if (!novo[id(i, j)]) continue;
      if (fo(i - 1, j) && !parede('V', xs[i], ys[j], ys[j + 1])) arestas.push({ o: 'V', c: xs[i], a: ys[j], b: ys[j + 1] });
      if (fo(i + 1, j) && !parede('V', xs[i + 1], ys[j], ys[j + 1])) arestas.push({ o: 'V', c: xs[i + 1], a: ys[j], b: ys[j + 1] });
      if (fo(i, j - 1) && !parede('H', ys[j], xs[i], xs[i + 1])) arestas.push({ o: 'H', c: ys[j], a: xs[i], b: xs[i + 1] });
      if (fo(i, j + 1) && !parede('H', ys[j + 1], xs[i], xs[i + 1])) arestas.push({ o: 'H', c: ys[j + 1], a: xs[i], b: xs[i + 1] });
    }
    arestas.sort((p, q) => p.o.localeCompare(q.o) || p.c - q.c || p.a - q.a);
    const vs: typeof arestas = [];
    for (const e of arestas) { const u = vs[vs.length - 1]; if (u && u.o === e.o && u.c === e.c && Math.abs(u.b - e.a) < 1e-6) u.b = e.b; else vs.push({ ...e }); }
    for (const v of vs) {
      const t: Trecho = { id: `${pav.id}|borda|${v.o}|${v.c.toFixed(2)}|${v.a.toFixed(2)}`, pav: pav.id, o: v.o, c: v.c, s: v.a, e: v.b, vaos: [], H: pav.altura, esp: 0.15 };
      T.push(t); vigasBorda?.push(t);
    }
  }
  // linha de separação marcada entre duas células vizinhas
  const separa = (i: number, j: number, i2: number, j2: number) => {
    if (!separar.length) return false;
    if (i2 !== i) { const c = xs[Math.max(i, i2)], m = (ys[j] + ys[j + 1]) / 2; return separar.some(l => l.o === 'V' && Math.abs(l.c - c) < 0.08 && l.a <= m && m <= l.b); }
    const c = ys[Math.max(j, j2)], m = (xs[i] + xs[i + 1]) / 2; return separar.some(l => l.o === 'H' && Math.abs(l.c - c) < 0.08 && l.a <= m && m <= l.b);
  };
  // ambientes = componentes internas
  const comp = new Array(nx * ny).fill(-1); let nc = 0;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (fora[id(i, j)] || comp[id(i, j)] >= 0) continue;
    const st = [[i, j]]; comp[id(i, j)] = nc;
    while (st.length) { const [a, b] = st.pop()!; for (const [c2, d2, ok] of viz(a, b)) if (ok && !separa(a, b, c2, d2) && comp[id(c2, d2)] < 0 && !fora[id(c2, d2)]) { comp[id(c2, d2)] = nc; st.push([c2, d2]); } }
    nc++;
  }
  // vizinhas de um lado do retângulo: alguma fora (ou além da malha) = lado externo
  const fr = (fixo: number, k0: number, k1: number, var_: 'i' | 'j') => {
    for (let k = k0; k <= k1; k++) {
      const [i, j] = var_ === 'j' ? [fixo, k] : [k, fixo];
      if (i < 0 || j < 0 || i >= nx || j >= ny || fora[id(i, j)]) return true;
    }
    return false;
  };
  // cada componente vira retângulos: por linhas (mesmo vão em x) ou por colunas (mesmo vão em y);
  // fica a divisão que deixa a laje apoiada nas paredes com menos vigas
  type Ret = { i0: number; i1: number; j0: number; j1: number };
  const ret = (k: number, porLinha: boolean): Ret[] => {
    const rs: Ret[] = [];
    const [na, nb] = porLinha ? [ny, nx] : [nx, ny];
    const cel = (a: number, b: number) => porLinha ? comp[id(b, a)] : comp[id(a, b)];
    for (let a = 0; a < na; a++) {
      let b = 0;
      while (b < nb) {
        if (cel(a, b) !== k) { b++; continue; }
        let b1 = b; while (b1 + 1 < nb && cel(a, b1 + 1) === k) b1++;
        if (porLinha) { const prev = rs.find(r => r.j1 === a - 1 && r.i0 === b && r.i1 === b1); if (prev) prev.j1 = a; else rs.push({ i0: b, i1: b1, j0: a, j1: a }); }
        else { const prev = rs.find(r => r.i1 === a - 1 && r.j0 === b && r.j1 === b1); if (prev) prev.i1 = a; else rs.push({ i0: a, i1: a, j0: b, j1: b1 }); }
        b = b1 + 1;
      }
    }
    return rs;
  };
  const amb = (r: Ret): Ambiente => {
    const x0 = xs[r.i0], x1 = xs[r.i1 + 1], y0 = ys[r.j0], y1 = ys[r.j1 + 1];
    const po = parede('V', x0, y0, y1), pl = parede('V', x1, y0, y1), ps = parede('H', y0, x0, x1), pn = parede('H', y1, x0, x1);
    return { id: `${pav.id}|L${x0.toFixed(2)}|${y0.toFixed(2)}`, pav: pav.id, x0, x1, y0, y1,
      apoio: { o: !!po, l: !!pl, s: !!ps, n: !!pn },
      externo: { o: fr(r.i0 - 1, r.j0, r.j1, 'j'), l: fr(r.i1 + 1, r.j0, r.j1, 'j'), s: fr(r.j0 - 1, r.i0, r.i1, 'i'), n: fr(r.j1 + 1, r.i0, r.i1, 'i') },
      esp: { o: po?.esp ?? 0, l: pl?.esp ?? 0, s: ps?.esp ?? 0, n: pn?.esp ?? 0 } };
  };
  // custo: vigas que cada retângulo pediria no melhor sentido; sem apoio nos dois lados pesa mais
  // (as paredes internas paralelas também apoiam a laje)
  const vigasNo = (o: 'H' | 'V', i0: number, i1: number, l0: number, l1: number) => {
    const cs = [i0, ...T.filter(t => t.o === o && t.c > i0 + 0.3 && t.c < i1 - 0.3 && Math.min(t.e, l1) - Math.max(t.s, l0) > 0.6 * (l1 - l0)).map(t => t.c).sort((p, q) => p - q), i1];
    let n = 0; for (let k = 0; k < cs.length - 1; k++) n += Math.max(0, Math.ceil((cs[k + 1] - cs[k]) / 5 - 1e-9) - 1);
    return n;
  };
  const custo = (A: Ambiente[]) => A.reduce((s, a) => {
    const op: number[] = [];
    if (a.apoio.o && a.apoio.l) op.push(vigasNo('V', a.x0, a.x1, a.y0, a.y1));
    if (a.apoio.s && a.apoio.n) op.push(vigasNo('H', a.y0, a.y1, a.x0, a.x1));
    return s + (op.length ? Math.min(...op) : 10);
  }, 0);
  const out: Ambiente[] = [];
  for (let k = 0; k < nc; k++) {
    const L = ret(k, true).map(amb), C = ret(k, false).map(amb);
    out.push(...(custo(C) < custo(L) ? C : L));
  }
  // sobra entre eixos muito próximos (encontro de paredes) não é ambiente
  return op.fechar ? out.filter(a => a.x1 - a.x0 >= 0.3 || a.y1 - a.y0 >= 0.3) : out;
}

// cargas = paredes do pavimento de cima sem parede embaixo (coordenadas desta planta)
export function modularLajes(ambs: Ambiente[], r: Regras, aj: Ajustes, ts: Trecho[] = [], cargas: { o: 'H' | 'V'; c: number; a: number; b: number }[] = [], bordas: LinhaProjeto[] = []): { ambs: LajeAmb[]; paineis: PainelLaje[] } {
  const res: LajeAmb[] = []; const P: PainelLaje[] = [];
  const dentes: { p: PainelLaje; ponta: 0 | 1; c: number }[] = [];
  const fora = aj.lajeFora || [], giro = aj.lajeGiro || [];
  const esV = r.vigaLargura || 0.15;
  const novo = (r.motor ?? 1) >= 2;
  for (const a of ambs) {
    // vão livre entre faces das paredes
    // face pela própria parede do lado (o contorno do ambiente pode ficar na média com uma linha de piso ou viga perto)
    const faceDe = (lado: 'o' | 'l' | 's' | 'n') => {
      const o: 'H' | 'V' = lado === 'o' || lado === 'l' ? 'V' : 'H', ed = { o: a.x0, l: a.x1, s: a.y0, n: a.y1 }[lado], dir = lado === 'o' || lado === 's' ? 1 : -1;
      const [l0, l1] = o === 'V' ? [a.y0, a.y1] : [a.x0, a.x1];
      const ov = (t: Trecho) => Math.min(t.e, l1) - Math.max(t.s, l0);
      // a parede do lado pode estar em vários pedaços (portas): somados, cobrem boa parte do lado
      const cs = novo && a.esp[lado] > 0 ? ts.filter(t => t.pav === a.pav && t.o === o && Math.abs(t.c - ed) < 0.05 && ov(t) > 0.05) : [];
      const w = cs.reduce((s, t) => s + ov(t), 0) > 0.5 * (l1 - l0) ? cs.sort((p, q) => ov(q) - ov(p))[0] : undefined;
      // parede com linha de detalhe junto: a laje usa a face certa, mesmo se a parede ficou com a leitura antiga
      return w ? (w.real?.c ?? w.c) + dir * (w.real?.esp ?? w.esp) / 2 : ed + dir * a.esp[lado] / 2;
    };
    const cx0 = faceDe('o'), cx1 = faceDe('l'), cy0 = faceDe('s'), cy1 = faceDe('n');
    const lx = cx1 - cx0, ly = cy1 - cy0;
    const incluida = !fora.includes(a.id);
    // projeção da laje (beiral) do lado de fora: até onde a laje vai além da parede
    // o beiral não pode entrar em outro ambiente com laje
    // laje mais alta (ambiente com pé-direito próprio) pode avançar por cima da laje mais baixa do lado
    const altA = aj.peAmb?.[a.id] ?? 0, maisBaixo = (b: Ambiente) => (aj.peAmb?.[b.id] ?? 0) < altA - 0.3;
    // pé-direito alto encostado numa laje mais baixa sem parede na divisa: a tira em cima da laje de baixo apoia a laje alta
    const tiraNo = (l: 'o' | 'l' | 's' | 'n') => altA > 0 && ambs.some(b => b !== a && b.pav === a.pav && !fora.includes(b.id) && maisBaixo(b) && (
      l === 'o' ? Math.abs(b.x1 - a.x0) < 0.05 && Math.min(b.y1, a.y1) - Math.max(b.y0, a.y0) > 0.5 * (a.y1 - a.y0)
      : l === 'l' ? Math.abs(b.x0 - a.x1) < 0.05 && Math.min(b.y1, a.y1) - Math.max(b.y0, a.y0) > 0.5 * (a.y1 - a.y0)
      : l === 's' ? Math.abs(b.y1 - a.y0) < 0.05 && Math.min(b.x1, a.x1) - Math.max(b.x0, a.x0) > 0.5 * (a.x1 - a.x0)
      : Math.abs(b.y0 - a.y1) < 0.05 && Math.min(b.x1, a.x1) - Math.max(b.x0, a.x0) > 0.5 * (a.x1 - a.x0)));
    const podeH = (a.apoio.o || tiraNo('o')) && (a.apoio.l || tiraNo('l')), podeV = (a.apoio.s || tiraNo('s')) && (a.apoio.n || tiraNo('n'));
    const invade = (x0: number, x1: number, y0: number, y1: number) => ambs.some(b => b !== a && b.pav === a.pav && !fora.includes(b.id) && !maisBaixo(b) &&
      Math.min(b.x1, x1) - Math.max(b.x0, x0) > 0.05 && Math.min(b.y1, y1) - Math.max(b.y0, y0) > 0.05);
    const latOk = <B extends { c: number }>(l: 'o' | 'l' | 's' | 'n', b: B | null): B | null => {
      if (!b) return null;
      const ed = { o: a.x0, l: a.x1, s: a.y0, n: a.y1 }[l];
      return (l === 'o' || l === 'l' ? invade(Math.min(b.c, ed), Math.max(b.c, ed), a.y0, a.y1) : invade(a.x0, a.x1, Math.min(b.c, ed), Math.max(b.c, ed))) ? null : b;
    };
    const cands = (lado: 'o' | 'l' | 's' | 'n') => {
      const o: 'H' | 'V' = lado === 'o' || lado === 'l' ? 'V' : 'H', ed = { o: a.x0, l: a.x1, s: a.y0, n: a.y1 }[lado], dir = lado === 'o' || lado === 's' ? -1 : 1;
      const [r0, r1] = o === 'V' ? [a.y0, a.y1] : [a.x0, a.x1];
      // lado de fora: fora da planta ou encostado num ambiente sem laje (corredor, área externa marcada sem laje)
      const semLajeAoLado = ambs.some(b => b !== a && b.pav === a.pav && (fora.includes(b.id) || maisBaixo(b)) && (
        lado === 'o' ? Math.abs(b.x1 - a.x0) < 0.05 && Math.min(b.y1, a.y1) - Math.max(b.y0, a.y0) > 0.5 * (a.y1 - a.y0)
        : lado === 'l' ? Math.abs(b.x0 - a.x1) < 0.05 && Math.min(b.y1, a.y1) - Math.max(b.y0, a.y0) > 0.5 * (a.y1 - a.y0)
        : lado === 's' ? Math.abs(b.y1 - a.y0) < 0.05 && Math.min(b.x1, a.x1) - Math.max(b.x0, a.x0) > 0.5 * (a.x1 - a.x0)
        : Math.abs(b.y0 - a.y1) < 0.05 && Math.min(b.x1, a.x1) - Math.max(b.x0, a.x0) > 0.5 * (a.x1 - a.x0)));
      if (a.externo && !a.externo[lado] && !semLajeAoLado) return [];
      // cálculo novo: a linha tem que acompanhar boa parte do lado da laje (beiral de verdade);
      // pedaço solto de outro desenho (contorno do poço, jardim) não vira beiral
      // contorno com quina: a perna que sai da ponta diz para que lado o contorno abre (a linha vale só para a laje desse lado)
      const permitido = (b: LinhaProjeto) => {
        const pernas = bordas.filter(h => h.o !== b.o && (Math.abs(h.c - b.a) < 0.05 || Math.abs(h.c - b.b) < 0.05) && (Math.abs(h.a - b.c) < 0.05 || Math.abs(h.b - b.c) < 0.05));
        if (!pernas.length) return true;
        const paraMais = pernas.some(h => Math.abs(h.a - b.c) < 0.05), paraMenos = pernas.some(h => Math.abs(h.b - b.c) < 0.05);
        return dir < 0 ? paraMais || !paraMenos : paraMenos || !paraMais;   // lado o/s: o contorno tem que abrir para + ; lado l/n: para −
      };
      return bordas.filter(b => b.o === o && dir * (b.c - ed) > 0.1 && dir * (b.c - ed) <= 2.5 && Math.min(b.b, r1) - Math.max(b.a, r0) > (novo ? Math.max(0.3, 0.6 * (r1 - r0)) : 0.3) && permitido(b))
        .sort((p, q) => Math.abs(p.c - ed) - Math.abs(q.c - ed));
    };
    // com várias linhas de projeção, fica a que fecha o contorno com a do lado vizinho (quina); senão a mais perto
    const todos = { o: cands('o'), l: cands('l'), s: cands('s'), n: cands('n') };
    const quina = (b: LinhaProjeto, c: LinhaProjeto) => [b.a, b.b].some(t => Math.abs(t - c.c) < 0.05) && [c.a, c.b].some(t => Math.abs(t - b.c) < 0.05);
    const beiral = (lado: 'o' | 'l' | 's' | 'n') => {
      const cs = todos[lado]; if (!cs.length) return null;
      const viz = (lado === 'o' || lado === 'l' ? [...todos.s, ...todos.n] : [...todos.o, ...todos.l]);
      const c = cs.find(b => viz.some(v => quina(b, v))) ?? cs[0];
      const ed = { o: a.x0, l: a.x1, s: a.y0, n: a.y1 }[lado];
      return { c: c.c, d: Math.abs(c.c - ed) };
    };
    const lados = (sn: 'H' | 'V') => sn === 'H' ? { pontas: ['o', 'l'] as const, laterais: ['s', 'n'] as const } : { pontas: ['s', 'n'] as const, laterais: ['o', 'l'] as const };
    // apoio em cima da parede: 6 cm onde a parede recebe laje dos dois lados; 10 cm onde só esta laje apoia
    const vizinho = (lado: 'o' | 'l' | 's' | 'n') => ambs.some(b => b !== a && b.pav === a.pav && !fora.includes(b.id) && (
      lado === 'o' ? Math.abs(b.x1 - a.x0) < 0.05 && Math.min(b.y1, a.y1) - Math.max(b.y0, a.y0) > 0.3
      : lado === 'l' ? Math.abs(b.x0 - a.x1) < 0.05 && Math.min(b.y1, a.y1) - Math.max(b.y0, a.y0) > 0.3
      : lado === 's' ? Math.abs(b.y1 - a.y0) < 0.05 && Math.min(b.x1, a.x1) - Math.max(b.x0, a.x0) > 0.3
      : Math.abs(b.y0 - a.y1) < 0.05 && Math.min(b.x1, a.x1) - Math.max(b.x0, a.x0) > 0.3));
    // valor digitado no sistema (aba Lajes) vale mais que a regra
    const apOver = aj.lajeApoioLado?.[a.id];
    const apo = (lado: 'o' | 'l' | 's' | 'n') => apOver?.[lado] != null ? apOver[lado]! : !a.apoio[lado] ? 0 : vizinho(lado) ? r.lajeApoio : (r.lajeApoioBorda ?? 0.10);
    // planeja os apoios num sentido: bordas + paredes internas (a laje apoia nelas) + vigas só onde faltar
    const LC = aj.lajeCompAmb?.[a.id] ?? r.lajeComp;   // comprimento máximo (ajuste por ambiente)
    const plano = (sent: 'H' | 'V') => {
      const [ini, fim] = sent === 'H' ? [cx0, cx1] : [cy0, cy1];
      const [l0, l1] = sent === 'H' ? [cy0, cy1] : [cx0, cx1];
      const oParede: 'H' | 'V' = sent === 'H' ? 'V' : 'H';
      // parede interna paralela às bordas de apoio, cobrindo boa parte do outro lado
      // parede marcada para juntar os ambientes: a laje passa por cima, não apoia nela
      const juntada = (t: Trecho) => (aj.lajeJuntar || []).some(j => j.pav === a.pav && j.o === t.o && Math.abs(j.c - t.c) < 0.08 && Math.min(j.b, l1) - Math.max(j.a, l0) > 0.3);
      const internas = ts.filter(t => t.pav === a.pav && t.o === oParede && t.c > ini + 0.3 && t.c < fim - 0.3 &&
        Math.min(t.e, l1) - Math.max(t.s, l0) > 0.6 * (l1 - l0) && !juntada(t)).map(t => ({ c: t.c, esp: t.esp })).sort((p, q) => p.c - q.c);
      const apoios: { a: number; b: number }[] = [{ a: ini - 1, b: ini }];
      for (const w of internas) apoios.push({ a: w.c - w.esp / 2, b: w.c + w.esp / 2 });
      apoios.push({ a: fim, b: fim + 1 });
      const vaos: [number, number][] = []; const vigas: number[] = [];
      // o beiral entra no comprimento do painel da ponta
      const [bA, bB] = lados(sent).pontas.map(l => beiral(l));
      const ap = r.lajeApoio, g = esV - 2 * ap;   // g = folga entre as pontas dos painéis em cima da viga
      // paredes de cima que cruzam o vão: melhor lugar para a viga (já carrega a parede)
      const noL = ts.filter(t => t.pav === a.pav && t.o === oParede && (Math.abs(t.e - l0) < 0.25 || Math.abs(t.s - l1) < 0.25)).map(t => t.c);
      const sobCarga = cargas.filter(w => w.o === oParede && Math.min(w.b, l1) - Math.max(w.a, l0) > 0.6 * (l1 - l0)).map(w => w.c);
      for (let k = 0; k < apoios.length - 1; k++) {
        const s0 = apoios[k].b, s1 = apoios[k + 1].a, vao = s1 - s0;
        if (vao <= 0.05) continue;
        const [pA, pB] = lados(sent).pontas;
        const A = k === 0 ? (bA ? bA.c : s0 - apo(pA)) : s0 - ap, B = k === apoios.length - 2 ? (bB ? bB.c : s1 + apo(pB)) : s1 + ap;
        const nV = Math.ceil((B - A) / LC - 1e-9);
        if (nV <= 1) { vaos.push([s0, s1]); continue; }
        // uma viga só: tenta embaixo de uma parede de cima, se os dois painéis couberem
        const cabe = (c: number) => (c - esV / 2 + ap) - A <= LC + 1e-6 && B - (c + esV / 2 - ap) <= LC + 1e-6;
        const meio = (p: number, q: number) => Math.abs(p - (A + B) / 2) - Math.abs(q - (A + B) / 2);
        const ok = (c: number) => c > s0 + 0.5 && c < s1 - 0.5 && cabe(c);
        // 1º no alinhamento de uma parede que chega na lateral do ambiente (no L/T das paredes); 2º embaixo de parede de cima
        const sc = nV === 2 ? (noL.filter(ok).sort(meio)[0] ?? sobCarga.filter(ok).sort(meio)[0]) : undefined;
        const cs: number[] = [];
        if (sc !== undefined) cs.push(sc);
        else { const Pm = (B - A - (nV - 1) * g) / nV; for (let m = 1; m < nV; m++) cs.push(A + m * Pm + (m - 1) * g + esV / 2 - ap); }
        let q0 = s0;
        for (const c of cs) { vaos.push([q0, c - esV / 2]); vigas.push(c); q0 = c + esV / 2; }
        vaos.push([q0, s1]);
      }
      return { vaos, vigas, internas: internas.map(w => w.c), maior: Math.max(...vaos.map(([p, q]) => q - p)), l0, l1 };
    };
    // parede de cima dentro do ambiente correndo no mesmo sentido dos painéis pede treliça na junta; atravessando, distribui melhor
    const aoLongo = (sn: 'H' | 'V') => cargas.filter(w => w.o === sn && (sn === 'H' ? w.c > a.y0 + 0.1 && w.c < a.y1 - 0.1 && Math.min(w.b, a.x1) - Math.max(w.a, a.x0) > 0.3
      : w.c > a.x0 + 0.1 && w.c < a.x1 - 0.1 && Math.min(w.b, a.y1) - Math.max(w.a, a.y0) > 0.3)).length;
    // beiral na lateral dos painéis não dá (painel só balança na ponta): conta contra o sentido
    const opcoes = ([podeH ? 'H' : null, podeV ? 'V' : null].filter(Boolean) as ('H' | 'V')[]).map(sn => ({ sn, p: plano(sn), n: aoLongo(sn) + lados(sn).laterais.filter(l => beiral(l)).length * 2 }));
    // escolhe o sentido com menos vigas; empate: menos paredes de cima ao longo dos painéis (treliça), depois o menor vão
    opcoes.sort((x, y) => x.p.vigas.length - y.p.vigas.length || x.n - y.n || x.p.maior - y.p.maior);
    let esc = opcoes[0];
    if (esc && giro.includes(a.id) && opcoes[1]) esc = opcoes[1];
    const sentido = esc ? esc.sn : null;
    const L: LajeAmb = { ...a, apoioLado: { o: apo('o'), l: apo('l'), s: apo('s'), n: apo('n') }, incluida, sentido, vao: esc ? esc.p.maior : 0, vigas: esc ? esc.p.vigas : [], apoiosParede: esc ? esc.p.internas : [] };
    const br2 = (v: number) => v.toFixed(2).replace('.', ',');
    // aviso = precisa de atenção; info = só para saber (viga já sugerida, beiral dentro do permitido)
    const avisos: string[] = [], infos: string[] = [];
    if (!sentido) avisos.push('sem parede de apoio nos dois lados');
    else if (L.vigas.length) infos.push(`vão de ${br2(sentido === 'H' ? lx : ly)} m: ${L.vigas.length} viga(s) no meio (aba Vigas)`);
    const bP = sentido ? lados(sentido).pontas.map(l => beiral(l)) : [null, null];
    if (sentido) {
      for (const b of bP) if (b) (b.d > r.beiral + 0.01 ? avisos : infos).push(`beiral de ${br2(b.d)} m pela projeção do projeto${b.d > r.beiral + 0.01 ? ` (maior que ${br2(r.beiral)} m — conferir)` : ''}`);
      for (const l of lados(sentido).laterais) { const b = latOk(l, beiral(l)); if (b) (b.d > r.beiral + 0.01 ? avisos : infos).push(`beiral de ${br2(b.d)} m na lateral pela projeção do projeto (incluído nos painéis)${b.d > r.beiral + 0.01 ? ` — maior que ${br2(r.beiral)} m, conferir` : ''}`); }
    }
    if (avisos.length) L.aviso = avisos.join(' · ');
    if (infos.length) L.info = infos.join(' · ');
    res.push(L);
    if (!incluida || !esc) continue;
    // largura: divide o outro lado em partes iguais até a largura máxima
    // nas laterais o painel também entra em cima da parede
    const [la0, la1] = lados(esc.sn).laterais;
    // beiral na lateral: a laje vai até a linha da projeção (divide em mais painéis se passar da largura máxima)
    const bl0 = latOk(la0, beiral(la0)), bl1 = latOk(la1, beiral(la1));
    const l0 = bl0 ? bl0.c : esc.p.l0 - apo(la0), l1 = bl1 ? bl1.c : esc.p.l1 + apo(la1), ladoL = l1 - l0;
    const [pa0, pa1] = lados(esc.sn).pontas;
    // folga entre painéis vizinhos para o encaixe
    const f = r.lajeFolga ?? 0.02;
    const inteira = (aj.lajeInteira || []).includes(a.id);
    const n = inteira ? 1 : Math.max(1, Math.ceil((ladoL + f) / (r.lajeLarg + f) - 1e-9)), w = (ladoL - (n - 1) * f) / n;
    if (inteira && w > r.lajeLarg + 1e-6) { const t = `painel inteiro de ${br2(w)} m de largura, acima do máximo de ${br2(r.lajeLarg)} m — fabricar por exceção`; L.aviso = L.aviso ? `${L.aviso} · ${t}` : t; }
    // faixas da largura: partes iguais, ou cortadas nas emendas escolhidas (alinhar com a fileira vizinha)
    const cortes = (aj.lajeEmendas?.[a.id] || []).filter(c => c > l0 + 0.25 && c < l1 - 0.25).sort((p, q) => p - q);
    const faixas: [number, number][] = [];
    if (cortes.length) { let ini = l0; for (const c of cortes) { faixas.push([ini, c - f / 2]); ini = c + f / 2; } faixas.push([ini, l1]); }
    else for (let k = 0; k < n; k++) faixas.push([l0 + k * (w + f), l0 + k * (w + f) + w]);
    if (cortes.length && faixas.some(([p, q]) => q - p > r.lajeLarg + 1e-6)) { const t = `emendas alinhadas: painel de ${br2(Math.max(...faixas.map(([p, q]) => q - p)))} m de largura, acima do máximo de ${br2(r.lajeLarg)} m`; L.aviso = L.aviso ? `${L.aviso} · ${t}` : t; }
    esc.p.vaos.forEach(([s0, s1], iv) => { for (const [b0, b1] of faixas) {
      // nas pontas com beiral o painel vai até a linha da projeção
      const ult = iv === esc.p.vaos.length - 1;
      const w = b1 - b0;
      // beiral na ponta: só nas fileiras que não entram em outro ambiente
      const livre = (p: number, q: number) => !(sentido === 'H' ? invade(Math.min(p, q), Math.max(p, q), b0, b1) : invade(b0, b1, Math.min(p, q), Math.max(p, q)));
      const e0 = iv === 0 && bP[0] && livre(bP[0].c, s0) ? bP[0].c : null, e1 = ult && bP[1] && livre(s1, bP[1].c) ? bP[1].c : null;
      const pend0 = iv === 0 && bP[0] && e0 === null ? bP[0].c : null, pend1 = ult && bP[1] && e1 === null ? bP[1].c : null;
      const a0 = iv === 0 ? (e0 ?? s0 - apo(pa0)) : s0 - r.lajeApoio, a1 = ult ? (e1 ?? s1 + apo(pa1)) : s1 + r.lajeApoio;
      const [x0, x1, y0, y1] = sentido === 'H' ? [a0, a1, b0, b1] : [b0, b1, a0, a1];
      const pn: PainelLaje = { num: 0, amb: a.id, pav: a.pav, x0, x1, y0, y1, comp: a1 - a0, larg: w, sentido: sentido! };
      P.push(pn);
      if (pend0 !== null) dentes.push({ p: pn, ponta: 0, c: pend0 });
      if (pend1 !== null) dentes.push({ p: pn, ponta: 1, c: pend1 });
    } });
    const maior = Math.max(...P.filter(p => p.amb === a.id).map(p => p.comp), 0);
    if (maior > LC + 0.005) L.aviso = (L.aviso ? L.aviso + ' · ' : '') + `painel de ${br2(maior)} m (com o beiral) passa do máximo de ${br2(LC)} m — viga intermediária ou beiral menor`;
  }
  // beiral que bate em outra laje numa parte da fileira: o painel avança só na parte livre (dente)
  const f = r.lajeFolga ?? 0.02;
  for (const { p, ponta, c } of dentes) {
    const H = p.sentido === 'H';
    const [w0, w1] = H ? [p.y0, p.y1] : [p.x0, p.x1];            // largura do painel
    const ed = ponta === 0 ? (H ? p.x0 : p.y0) : (H ? p.x1 : p.y1);
    const [e0, e1] = [Math.min(c, ed), Math.max(c, ed)];          // faixa do beiral no sentido do vão
    // partes da largura ocupadas por outros painéis dentro da faixa do beiral
    const ocup = P.filter(q => q !== p && q.pav === p.pav && Math.min(H ? q.x1 : q.y1, e1) - Math.max(H ? q.x0 : q.y0, e0) > 0.02)
      .map(q => H ? [q.y0 - f, q.y1 + f] : [q.x0 - f, q.x1 + f]).filter(([u, v]) => v > w0 && u < w1);
    if (!ocup.length) continue;
    const lo = Math.min(...ocup.map(o => o[0])), hi = Math.max(...ocup.map(o => o[1]));
    // a parte livre tem que ficar num lado só da largura (dente num canto)
    let livre: [number, number] | null = null, corte: [number, number] | null = null;
    if (lo > w0 + 0.3 && hi >= w1 - 0.01) { livre = [w0, lo]; corte = [lo, w1]; }
    else if (hi < w1 - 0.3 && lo <= w0 + 0.01) { livre = [hi, w1]; corte = [w0, hi]; }
    if (!livre || !corte) continue;
    const semDente = corte[1] - corte[0] < 0.05;   // a outra laje só encosta: avança inteiro
    if (Math.abs(c - (ponta === 0 ? (H ? p.x1 : p.y1) : (H ? p.x0 : p.y0))) > r.lajeComp + 0.005) continue;   // passaria do comprimento máximo
    const novo = c;
    if (H) {
      if (semDente) { if (ponta === 0) p.x0 = novo; else p.x1 = novo; }
      else if (ponta === 0) { p.dente = { x0: novo, x1: p.x0, y0: corte[0], y1: corte[1] }; p.x0 = novo; } else { p.dente = { x0: p.x1, x1: novo, y0: corte[0], y1: corte[1] }; p.x1 = novo; }
      p.comp = p.x1 - p.x0;
    } else {
      if (semDente) { if (ponta === 0) p.y0 = novo; else p.y1 = novo; }
      else if (ponta === 0) { p.dente = { x0: corte[0], x1: corte[1], y0: novo, y1: p.y0 }; p.y0 = novo; } else { p.dente = { x0: corte[0], x1: corte[1], y0: p.y1, y1: novo }; p.y1 = novo; }
      p.comp = p.y1 - p.y0;
    }
  }
  // cálculo novo: painel estreito (faixa entre duas paredes, < 0,60 m) ao lado de outro do mesmo vão:
  // junta os dois e divide a largura meio a meio
  if (novo) {
    const minL = 0.6, f = r.lajeFolga ?? 0.02;
    const larg = (q: PainelLaje) => q.sentido === 'H' ? [q.y0, q.y1] : [q.x0, q.x1];
    const vao = (q: PainelLaje) => q.sentido === 'H' ? [q.x0, q.x1] : [q.y0, q.y1];
    for (const p of [...P].sort((x, y) => x.larg - y.larg)) {
      if (p.larg >= minL || p.dente) continue;
      const [pb0, pb1] = larg(p), [pa0, pa1] = vao(p);
      const viz = P.filter(q => q !== p && q.pav === p.pav && q.sentido === p.sentido && !q.dente && q.larg >= minL &&
        Math.abs(vao(q)[0] - pa0) <= 0.1 && Math.abs(vao(q)[1] - pa1) <= 0.1 &&
        Math.min(Math.abs(larg(q)[0] - pb1), Math.abs(pb0 - larg(q)[1])) <= 0.05)
        .sort((x, y) => (Math.abs(vao(x)[0] - pa0) + Math.abs(vao(x)[1] - pa1)) - (Math.abs(vao(y)[0] - pa0) + Math.abs(vao(y)[1] - pa1)))[0];
      if (!viz) continue;
      const b0 = Math.min(pb0, larg(viz)[0]), b1 = Math.max(pb1, larg(viz)[1]), w = (b1 - b0 - f) / 2;
      if (w > (r.lajeLarg ?? 3) + 1e-6) continue;
      const a0 = Math.min(pa0, vao(viz)[0]), a1 = Math.max(pa1, vao(viz)[1]);
      // o de baixo/esquerda fica com a primeira metade
      const [q0, q1] = pb0 < larg(viz)[0] ? [p, viz] : [viz, p];
      for (const [q, c0] of [[q0, b0], [q1, b0 + w + f]] as [PainelLaje, number][]) {
        if (q.sentido === 'H') { q.x0 = a0; q.x1 = a1; q.y0 = c0; q.y1 = c0 + w; } else { q.y0 = a0; q.y1 = a1; q.x0 = c0; q.x1 = c0 + w; }
        q.comp = a1 - a0; q.larg = w;
      }
    }
  }
  // furos pedidos (shaft, prumada): ficam no painel que os contém (a parte que cai dentro de cada painel)
  for (const f of aj.lajeFuros ?? []) for (const p of P) {
    if (p.pav !== f.pav) continue;
    const x0 = Math.max(f.x0, p.x0), x1 = Math.min(f.x1, p.x1), y0 = Math.max(f.y0, p.y0), y1 = Math.min(f.y1, p.y1);
    if (x1 - x0 < 0.02 || y1 - y0 < 0.02) continue;
    (p.furos ??= []).push({ x0, y0, x1, y1, nome: f.nome });
  }
  return { ambs: res, paineis: P };
}

// chave da peça para a numeração fixa: pavimento + sentido + posição (a mesma peça na mesma posição mantém o número)
export const chaveNumLaje = (p: PainelLaje) => `${p.pav}|${p.sentido}|${p.x0.toFixed(2)}|${p.y0.toFixed(2)}|${p.x1.toFixed(2)}|${p.y1.toFixed(2)}`;

// fixa = numeração congelada (etiquetas já impressas): peça que continua igual mantém o número;
// peça nova ganha número depois do maior já usado (nenhum número antigo é reaproveitado)
export function numerarLajes(P: PainelLaje[], ordem: string[], fixa?: Record<string, number>) {
  let n = 0;
  const seq: PainelLaje[] = [];
  for (const pav of ordem) for (const p of P.filter(q => q.pav === pav).sort((a, b) => Math.round(-(a.y0 + a.y1)) - Math.round(-(b.y0 + b.y1)) || a.x0 - b.x0)) { p.num = ++n; seq.push(p); }
  if (fixa && Object.keys(fixa).length) {
    let prox = Math.max(0, ...Object.values(fixa));
    const usados = new Set<number>();
    for (const p of seq) { const f = fixa[chaveNumLaje(p)]; p.num = f && !usados.has(f) ? f : 0; if (p.num) usados.add(p.num); }
    for (const p of seq) if (!p.num) p.num = ++prox;
  }
  return P.sort((a, b) => a.num - b.num);
}

// áreas marcadas "VAZIO" no pavimento de cima (sem "LAJE" escrito), já nas coordenadas da planta de baixo
// retângulo fechado pelas paredes mais próximas de um ponto (texto dentro da área), nos quatro lados
export function caixaDoPonto(ts: Trecho[], x: number, y: number): Box | null {
  const V = ts.filter(t => t.o === 'V' && t.s - 0.15 <= y && y <= t.e + 0.15), H = ts.filter(t => t.o === 'H' && t.s - 0.15 <= x && x <= t.e + 0.15);
  const x0 = Math.max(...V.filter(t => t.c < x).map(t => t.c)), x1 = Math.min(...V.filter(t => t.c > x).map(t => t.c));
  const y0 = Math.max(...H.filter(t => t.c < y).map(t => t.c)), y1 = Math.min(...H.filter(t => t.c > y).map(t => t.c));
  return [x0, x1, y0, y1].every(isFinite) ? { x0, x1, y0, y1 } : null;
}

export function vaziosDeCima(cima: Pavimento, tc: Trecho[], textos: { text: string; x: number; y: number }[], dx: number, dy: number): Box[] {
  const tx = textos.filter(t => t.x > cima.box.x0 && t.x < cima.box.x1 && t.y > cima.box.y0 && t.y < cima.box.y1);
  const dentro = (a: Ambiente, re: RegExp) => tx.some(t => re.test(t.text.toUpperCase()) && t.x > a.x0 && t.x < a.x1 && t.y > a.y0 && t.y < a.y1);
  return ambientes(cima, tc).filter(a => dentro(a, /\bVAZIO\b/) && !dentro(a, /LAJE/)).map(a => ({ x0: a.x0 + dx, x1: a.x1 + dx, y0: a.y0 + dy, y1: a.y1 + dy }));
}

// guarda-corpo (feito na obra, não é fabricado): parede com o texto GUARDA-CORPO junto dela; e, nos pavimentos
// de cima, os lados de sacada/varanda/terraço que dão para fora (o Revit desenha o guarda-corpo como parede)
// devolve o pedaço de cada parede que é guarda-corpo (a parede lateral da sacada continua parede no resto)
// grades = linhas das camadas de guarda-corpo do desenho (Revit: Balaústres, Corrimão, Guarda-corpo, Railing)
export function guardaCorpos(acima: boolean, ts: Trecho[], ambs: Ambiente[], textos: { text: string; x: number; y: number }[], grades: { o: 'H' | 'V'; c: number; a: number; b: number }[] = []): { t: Trecho; a: number; b: number }[] {
  const out: { t: Trecho; a: number; b: number }[] = [];
  const add = (t: Trecho, a: number, b: number) => { if (!out.some(o => o.t === t && o.a <= a + 0.05 && o.b >= b - 0.05)) out.push({ t, a, b }); };
  const pd = (t: Trecho, x: number, y: number) => Math.abs(t.o === 'H' ? y - t.c : x - t.c);
  const ao = (t: Trecho, x: number, y: number) => { const al = t.o === 'H' ? x : y; return al >= t.s - 0.3 && al <= t.e + 0.3; };
  for (const tx of textos.filter(x => /GUARDA[\s.-]*CORPO/i.test(x.text))) {
    const t = ts.filter(q => ao(q, tx.x, tx.y) && pd(q, tx.x, tx.y) <= 0.6).sort((p, q) => pd(p, tx.x, tx.y) - pd(q, tx.x, tx.y))[0];
    if (t) add(t, t.s, t.e);
  }
  // grade desenhada em cima da parede (na espessura dela): aquele pedaço é guarda-corpo; pedacinhos (corrimão de escada) não contam
  for (const g of grades) {
    if (g.b - g.a < 0.5) continue;
    for (const t of ts) {
      if (t.o !== g.o || Math.abs(g.c - t.c) > t.esp / 2 + 0.15) continue;
      const a = Math.max(t.s, g.a - 0.1), b = Math.min(t.e, g.b + 0.1);
      if (b - a < 0.5 * (g.b - g.a)) continue;
      add(t, a - t.s < 0.3 ? t.s : a, t.e - b < 0.3 ? t.e : b);
    }
  }
  if (acima) {
    const dentro = (a: Ambiente, x: number, y: number) => x > a.x0 && x < a.x1 && y > a.y0 && y < a.y1;
    for (const a of ambs) {
      if (!textos.some(x => /SACADA|VARANDA|TERRA[ÇC]O|BALC[ÃA]O|SOLARIUM|SOLÁRIO|DECK/i.test(x.text) && dentro(a, x.x, x.y))) continue;
      for (const t of ts) {
        const [c0, c1, l0, l1] = t.o === 'H' ? [a.y0, a.y1, a.x0, a.x1] : [a.x0, a.x1, a.y0, a.y1];
        const lado = Math.abs(t.c - c0) < 0.1 ? -1 : Math.abs(t.c - c1) < 0.1 ? 1 : 0;
        const m0 = Math.max(t.s, l0), m1 = Math.min(t.e, l1);
        if (!lado || m1 - m0 < 0.3) continue;
        // do outro lado da parede não tem ambiente: dá para fora
        const m = (m0 + m1) / 2, c = t.c + lado * 0.3, [x, y] = t.o === 'H' ? [m, c] : [c, m];
        if (!ambs.some(b => dentro(b, x, y))) add(t, m0 - t.s < 0.3 ? t.s : m0, t.e - m1 < 0.3 ? t.e : m1);
      }
    }
  }
  return out;
}

// área construída de um pavimento: ambientes (pelos eixos) + meia parede em todo o contorno externo
// (o projeto mede pela face de fora das paredes); sem os vazios
export function areaConstruida(ambs: { x0: number; x1: number; y0: number; y1: number }[], esp: number): number {
  let area = 0, borda = 0;
  for (const a of ambs) {
    area += (a.x1 - a.x0) * (a.y1 - a.y0);
    // lados que não encostam em outro ambiente
    const lados: ['H' | 'V', number, number, number, number][] = [['H', a.y0, a.x0, a.x1, -1], ['H', a.y1, a.x0, a.x1, 1], ['V', a.x0, a.y0, a.y1, -1], ['V', a.x1, a.y0, a.y1, 1]];
    for (const [o, c, s, e, dir] of lados) {
      let livre = e - s;
      for (const b of ambs) {
        if (b === a) continue;
        const [bc, bs, be] = o === 'H' ? [dir > 0 ? b.y0 : b.y1, b.x0, b.x1] : [dir > 0 ? b.x0 : b.x1, b.y0, b.y1];
        if (Math.abs(bc - c) < 0.05) livre -= Math.max(0, Math.min(e, be) - Math.max(s, bs));
      }
      borda += Math.max(0, livre);
    }
  }
  // meia parede no contorno + os quatro cantos de fora
  return area + borda * esp / 2 + (ambs.length ? 4 * (esp / 2) ** 2 : 0);
}

// ---------------- escada: reconhece os degraus desenhados e abre o vão na laje ----------------
// seg = linha reta do desenho (horizontal ou vertical), já sem a camada das paredes
export type SegEsc = { o: 'H' | 'V'; c: number; a: number; b: number };
export interface Escada extends Box { lances: number; degraus: number; passo: number }
// degraus: linhas paralelas do mesmo tamanho (0,60 a 2,00 m), alinhadas, espaçadas por igual (22 a 36 cm), 5 ou mais em seguida
// (degrau tracejado vem em pedaços: junta os pedaços da mesma linha). Lances lado a lado (escada em U ou L) viram uma escada só;
// na escada em U o patamar vai junto (lado com parede a até 1,5 m); as bordas encostam na parede que estiver a até 35 cm
export function escadas(segs: SegEsc[], ts: Trecho[], apoios: Trecho[] = []): Escada[] {   // apoios: linha de piso/viga (só para encostar a borda)
  const inteiras: SegEsc[] = [];
  for (const o of ['H', 'V'] as const) {
    const lin = new Map<number, SegEsc[]>();
    for (const s of segs) if (s.o === o) { const k = Math.round(s.c * 200); (lin.get(k) ?? lin.set(k, []).get(k)!).push(s); }
    for (const ss of lin.values()) {
      ss.sort((p, q) => p.a - q.a); let cur = { ...ss[0] };
      for (const s of ss.slice(1)) { if (s.a - cur.b < 0.12) cur.b = Math.max(cur.b, s.b); else { inteiras.push(cur); cur = { ...s }; } }
      inteiras.push(cur);
    }
  }
  const cand = inteiras.filter(s => s.b - s.a >= 0.5 && s.b - s.a <= 2.0).sort((p, q) => p.c - q.c);
  // lances: linhas que se sobrepõem (60% do menor) e com tamanho parecido; passo constante (aceita 1 degrau faltando,
  // cortado pela linha do caminho da escada)
  type Lance = { o: 'H' | 'V'; a: number; b: number; c0: number; c1: number; n: number; passo: number };
  const lances: Lance[] = [], usado = new Set<SegEsc>();
  const junto = (p: SegEsc, q: SegEsc) => { const L = Math.min(p.b - p.a, q.b - q.a); return Math.min(p.b, q.b) - Math.max(p.a, q.a) >= 0.6 * L && L >= 0.6 * Math.max(p.b - p.a, q.b - q.a); };
  for (const s of cand) {
    if (usado.has(s)) continue;
    const grupo = cand.filter(q => q.o === s.o && !usado.has(q) && Math.abs(q.c - s.c) < 6 && junto(q, s));
    const cs: SegEsc[] = []; for (const q of grupo) if (!cs.length || q.c - cs[cs.length - 1].c > 0.04) cs.push(q);   // linha dupla do degrau (bocel) conta uma vez
    let run = [cs[0]];
    const fecha = () => {
      if (run.length < 5) return;
      const passo = Math.min(...run.slice(1).map((q, k) => q.c - run[k].c)), as = run.map(q => q.a).sort((x, y) => x - y), bs = run.map(q => q.b).sort((x, y) => x - y);
      lances.push({ o: s.o, a: as[Math.floor(as.length / 2)], b: bs[Math.floor(bs.length / 2)], c0: run[0].c, c1: run[run.length - 1].c, n: Math.round((run[run.length - 1].c - run[0].c) / passo) + 1, passo });
      run.forEach(q => usado.add(q));
    };
    for (const q of cs.slice(1)) {
      const d = q.c - run[run.length - 1].c, p0 = run.length >= 2 ? Math.min(...run.slice(1).map((x, k) => x.c - run[k].c)) : 0;
      const ok = d >= 0.22 && d <= 0.36 && (!p0 || Math.abs(d - p0) < 0.025) || (p0 && Math.abs(d - 2 * p0) < 0.035);
      if (ok) run.push(q); else { fecha(); run = [q]; }
    }
    fecha(); usado.add(s);
  }
  // lances lado a lado (mesma direção, até 60 cm um do outro) = uma escada
  const caixa = (l: Lance): Box => l.o === 'V' ? { x0: l.c0, x1: l.c1, y0: l.a, y1: l.b } : { x0: l.a, x1: l.b, y0: l.c0, y1: l.c1 };
  const grupos: { o: 'H' | 'V'; ls: Lance[]; bx: Box }[] = [];
  for (const l of lances) {
    const b = caixa(l), g = grupos.find(g => g.o === l.o && b.x0 < g.bx.x1 + 0.6 && g.bx.x0 < b.x1 + 0.6 && b.y0 < g.bx.y1 + 0.6 && g.bx.y0 < b.y1 + 0.6);
    if (g) { g.ls.push(l); g.bx = { x0: Math.min(g.bx.x0, b.x0), x1: Math.max(g.bx.x1, b.x1), y0: Math.min(g.bx.y0, b.y0), y1: Math.max(g.bx.y1, b.y1) }; }
    else grupos.push({ o: l.o, ls: [l], bx: b });
  }
  const out: Escada[] = [];
  for (const g of grupos) {
    const b = { ...g.bx }, passo = g.ls.reduce((s, l) => s + l.passo, 0) / g.ls.length;
    // degrau vertical (o = 'V'): a escada anda em x; paredes que fecham o caminho são as verticais
    const anda: 'x' | 'y' = g.o === 'V' ? 'x' : 'y';
    const cobre = (t: Trecho) => anda === 'x' ? Math.min(t.e, b.y1) - Math.max(t.s, b.y0) > 0.5 * (b.y1 - b.y0) : Math.min(t.e, b.x1) - Math.max(t.s, b.x0) > 0.5 * (b.x1 - b.x0);
    const [lo, hi] = anda === 'x' ? [b.x0, b.x1] : [b.y0, b.y1];
    // escada em U: o patamar fica do lado fechado por parede (o outro lado é a chegada no piso)
    if (g.ls.length >= 2) {
      const paredes = ts.filter(t => t.o === g.o && cobre(t));
      const dAntes = Math.min(...paredes.filter(t => t.c < lo).map(t => lo - t.c)), dDepois = Math.min(...paredes.filter(t => t.c > hi).map(t => t.c - hi));
      const larg = Math.max(...g.ls.map(l => l.b - l.a));
      if (dAntes <= 1.5 && dAntes <= dDepois) { if (anda === 'x') b.x0 = lo - dAntes; else b.y0 = lo - dAntes; }
      else if (dDepois <= 1.5) { if (anda === 'x') b.x1 = hi + dDepois; else b.y1 = hi + dDepois; }
      else { if (anda === 'x') b.x0 = lo - larg; else b.y0 = lo - larg; }   // sem parede: patamar do tamanho da largura do lance
    }
    // bordas encostam na parede que estiver a até 35 cm (não sobra tira de laje entre a parede e o vão)
    const enc = (v: number, o: 'H' | 'V', a0: number, a1: number) => { const t = [...ts, ...apoios].filter(t => t.o === o && Math.abs(t.c - v) <= 0.35 && Math.min(t.e, a1) - Math.max(t.s, a0) > 0.3).sort((p, q) => Math.abs(p.c - v) - Math.abs(q.c - v))[0]; return t ? t.c : v; };
    const r = { x0: enc(b.x0, 'V', b.y0, b.y1), x1: enc(b.x1, 'V', b.y0, b.y1), y0: enc(b.y0, 'H', b.x0, b.x1), y1: enc(b.y1, 'H', b.x0, b.x1) };
    out.push({ ...r, lances: g.ls.length, degraus: g.ls.reduce((s, l) => s + l.n, 0), passo });
  }
  return out;
}
// linhas retas (horizontais/verticais) do desenho dentro da caixa, fora da camada das paredes
export function segsEscada(prims: { kind: string; pts: [number, number][]; layer: string }[], box: Box, camadaParede: string, comParede = false): SegEsc[] {
  const out: SegEsc[] = [];
  for (const q of prims) {
    if (q.kind !== 'line' || (!comParede && q.layer === camadaParede)) continue;
    for (let k = 0; k < q.pts.length - 1; k++) {
      const [x1, y1] = q.pts[k], [x2, y2] = q.pts[k + 1];
      if (Math.min(x1, x2) < box.x0 - 0.2 || Math.max(x1, x2) > box.x1 + 0.2 || Math.min(y1, y2) < box.y0 - 0.2 || Math.max(y1, y2) > box.y1 + 0.2) continue;
      if (Math.abs(y1 - y2) < 0.01 && Math.abs(x1 - x2) > 0.02) out.push({ o: 'H', c: (y1 + y2) / 2, a: Math.min(x1, x2), b: Math.max(x1, x2) });
      else if (Math.abs(x1 - x2) < 0.01 && Math.abs(y1 - y2) > 0.02) out.push({ o: 'V', c: (x1 + x2) / 2, a: Math.min(y1, y2), b: Math.max(y1, y2) });
    }
  }
  return out;
}

// escada helicoidal / caracol / marinheiro: não tem degraus desenhados, só o contorno (quadrado, retângulo ou círculo de 1,00 a 2,60 m,
// muitas vezes tracejado) com o texto ESCADA a até 4 m. Devolve a caixa do contorno (a conferência no pavimento de cima é feita fora)
export function escadasContorno(segs: SegEsc[], circs: { x: number; y: number; r: number }[], textos: { text: string; x: number; y: number }[], ts: Trecho[], apoios: Trecho[] = []): Escada[] {
  const tx = textos.filter(t => /ESCADA|CARACOL|HELICOIDAL/i.test(t.text));
  if (!tx.length) return [];
  const perto = (b: Box) => tx.some(t => Math.hypot(t.x - (b.x0 + b.x1) / 2, t.y - (b.y0 + b.y1) / 2) <= 4);
  // junta os pedaços tracejados de cada linha
  const L: SegEsc[] = [];
  for (const o of ['H', 'V'] as const) {
    const lin = new Map<number, SegEsc[]>();
    for (const s of segs) if (s.o === o) { const k = Math.round(s.c * 100); (lin.get(k) ?? lin.set(k, []).get(k)!).push(s); }
    for (const ss of lin.values()) { ss.sort((p, q) => p.a - q.a); let cur = { ...ss[0] };
      for (const s of ss.slice(1)) { if (s.a - cur.b < 0.16) cur.b = Math.max(cur.b, s.b); else { L.push(cur); cur = { ...s }; } } L.push(cur); }
  }
  const ok = (v: number) => v >= 1.0 && v <= 2.6, tol = 0.1;
  const caixas: Box[] = [];
  // canto: linha horizontal e vertical que se encontram na ponta; precisa de um terceiro lado
  for (const h of L.filter(s => s.o === 'H' && ok(s.b - s.a))) for (const v of L.filter(s => s.o === 'V' && ok(s.b - s.a))) {
    const xh = Math.abs(v.c - h.a) < tol ? h.a : Math.abs(v.c - h.b) < tol ? h.b : NaN, yv = Math.abs(h.c - v.a) < tol ? v.a : Math.abs(h.c - v.b) < tol ? v.b : NaN;
    if (!isFinite(xh) || !isFinite(yv)) continue;
    const b: Box = { x0: h.a, x1: h.b, y0: v.a, y1: v.b };
    const outroX = xh === h.a ? h.b : h.a, outroY = yv === v.a ? v.b : v.a;
    const ladoV = [...L, ...ts.map(t => ({ o: t.o, c: t.c, a: t.s, b: t.e }))].some(s => s.o === 'V' && Math.abs(s.c - outroX) < 0.15 && Math.min(s.b, b.y1) - Math.max(s.a, b.y0) > 0.7 * (b.y1 - b.y0));
    const ladoH = [...L, ...ts.map(t => ({ o: t.o, c: t.c, a: t.s, b: t.e }))].some(s => s.o === 'H' && Math.abs(s.c - outroY) < 0.15 && Math.min(s.b, b.x1) - Math.max(s.a, b.x0) > 0.7 * (b.x1 - b.x0));
    if ((ladoV || ladoH) && perto(b) && !caixas.some(c => Math.abs(c.x0 - b.x0) < 0.1 && Math.abs(c.x1 - b.x1) < 0.1 && Math.abs(c.y0 - b.y0) < 0.1 && Math.abs(c.y1 - b.y1) < 0.1)) caixas.push(b);
  }
  for (const c of circs) if (ok(2 * c.r)) { const b = { x0: c.x - c.r, x1: c.x + c.r, y0: c.y - c.r, y1: c.y + c.r }; if (perto(b)) caixas.push(b); }
  // fica só com a menor caixa de cada lugar (o contorno da escada, não o ambiente em volta)
  const fora = caixas.filter(b => !caixas.some(c => c !== b && c.x0 >= b.x0 - 0.05 && c.x1 <= b.x1 + 0.05 && c.y0 >= b.y0 - 0.05 && c.y1 <= b.y1 + 0.05 && (c.x1 - c.x0) * (c.y1 - c.y0) < (b.x1 - b.x0) * (b.y1 - b.y0) - 0.01));
  const enc = (v: number, o: 'H' | 'V', a0: number, a1: number) => { const t = [...ts, ...apoios].filter(t => t.o === o && Math.abs(t.c - v) <= 0.35 && Math.min(t.e, a1) - Math.max(t.s, a0) > 0.3).sort((p, q) => Math.abs(p.c - v) - Math.abs(q.c - v))[0]; return t ? t.c : v; };
  return fora.map(b => ({ x0: enc(b.x0, 'V', b.y0, b.y1), x1: enc(b.x1, 'V', b.y0, b.y1), y0: enc(b.y0, 'H', b.x0, b.x1), y1: enc(b.y1, 'H', b.x0, b.x1), lances: 0, degraus: 0, passo: 0 }));
}
// círculos fechados do desenho dentro da caixa (escada caracol)
export function circsEscada(prims: { kind: string; pts: [number, number][]; layer: string; c?: [number, number]; r?: number }[], box: Box): { x: number; y: number; r: number }[] {
  return prims.filter(q => q.kind === 'arc' && q.c && q.r && q.pts.length > 2 && Math.hypot(q.pts[0][0] - q.pts[q.pts.length - 1][0], q.pts[0][1] - q.pts[q.pts.length - 1][1]) < 0.02
    && q.c[0] > box.x0 && q.c[0] < box.x1 && q.c[1] > box.y0 && q.c[1] < box.y1).map(q => ({ x: q.c![0], y: q.c![1], r: q.r! }));
}
