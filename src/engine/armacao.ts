// Armação das paredes e lajes alveolares: ferros de cada peça, alças, relação do aço e verificações.
// Padrão Alveolar:
// Posições pela camada (I = inferior, S = superior) e pela direção (V = vertical, no comprimento da peça; H = horizontal, atravessado):
//  paredes (moldadas deitadas; inferior = face de baixo, na mesa) — VI/VS ø4,2 em pé em cada nervura · HI/HS ø4,2 deitado c/25
//            · PL pilar 4 ø6,3 nas pontas e dos lados das portas · ES estribo ø4,2 c/20 · VG verga e CV contraverga 4 ø6,3, transpasse L/5
//  lajes   — VI positivo nas nervuras e nas bordas (gancho 90° nas pontas; bitola pela verificação) · HI ø5,0 c/20 (distribuição ≥ 0,9 cm²/m, NBR 6118) · HS ø4,2 c/30
//            · VS1 ø8,0 em cima nas pontas (L/4) ou corrido sob parede de cima · VS2 borda 2 ø8,0 em cima · VS3 ø5,0 corrido em cima
//            · RI1/RI2 reforço embaixo de parede de cima · treliças
// Verificações resumidas (NBR 6118 / 9062): sobrecarga 1,5 kN/m², revestimento 1,0 kN/m², fck 30 MPa, CA-50/60, γc 1,4, γs 1,15, γf 1,4.
import type { Painel, Regras } from './model.ts';
import type { PainelLaje } from './lajes.ts';

export interface Barra { f: string; x0: number; y0: number; x1: number; y1: number; c?: number; borda?: boolean }   // borda: ferro da lateral (não é nervura)
export interface Vao { x0: number; x1: number; y0: number; y1: number; porta: boolean; tag: string }
export interface Trel { n: number; vert: boolean; pos: number; i0: number; i1: number; tipo: string; borda?: boolean }
// reforço da laje embaixo de parede do pavimento de cima (sem parede embaixo): faixa maciça (sem isopor) + ferro extra embaixo
export interface Reforco { modo: 'longo' | 'atravessa'; pos: number; i0: number; i1: number; faixa: number; n: number; bit: number; porNerv: boolean; q: number; Md: number; Vd: number; ok: boolean; macico: boolean; txt: string; Mneg?: number; Rap?: number;
  est?: { Pk: [number, number][]; gF: number; qF: number; As: number; AsT: number; Asn: number; AsnT: number; VRd: number; fl: number; flim: number; Mlim: number } }   // detalhes da faixa (estudo das peças)
export interface PecaArm { L: number; Hx: (x: number) => number; ab: Vao[]; slots: [number, number][]; zon: [number, number][]; bars: Barra[]; sobParede: number[]; T: Trel[]; esp: number; ref?: Reforco[]; bitPos?: number; bal?: [number, number]; apoiosInt?: number[]; AsTrelSup?: number; AsTrelInf?: number }   // bitPos: positivo (L1 e L4) escolhido pela verificação
export interface VigaTrel { id: string; pav: string; o: 'H' | 'V'; c: number; a: number; b: number; n?: number }

export const COB = 0.025, PASSO_H = 0.25, PASSO_T = 0.30, PASSO_HI = 0.20, ESTR = 0.20, PIL = 0.12, NEG_FRAC = 0.25, FAIXA_PAREDE = 0.20;
export const KG: Record<string, number> = { '4.2': 0.109, '5': 0.154, '6.3': 0.245, '8': 0.395, '10': 0.617, '12.5': 0.963 };
export const TG_KG: Record<string, number> = { TG8: 0.735, TG12: 0.886, TG16: 1.016, TG20: 1.163 };
export const tgDaEsp = (e: number) => e >= 0.25 - 1e-6 ? 'TG20' : e >= 0.20 - 1e-6 ? 'TG16' : e >= 0.16 - 1e-6 ? 'TG12' : 'TG8';
// posições: bitola (mm) e descrição
export const POS: Record<string, [number, string]> = {
  VI: [4.2, 'Vertical inferior: em pé nas nervuras, face de baixo (na mesa)'], HI: [4.2, 'Horizontal inferior: deitado c/25, face de baixo'],
  VS: [4.2, 'Vertical superior: em pé nas nervuras, face de cima'], HS: [4.2, 'Horizontal superior: deitado c/25, face de cima'],
  PL: [6.3, 'Pilar 4 ø6,3'], ES: [4.2, 'Estribo do pilar c/20'], VG: [6.3, 'Verga 4 ø6,3 (transpasse L/5)'], CV: [6.3, 'Contraverga 4 ø6,3 (transpasse L/5)'],
};
export const POSL: Record<string, [number, string]> = {
  VI: [6.3, 'Vertical inferior: positivo nas nervuras e nas 2 bordas, gancho 90° nas pontas'], RI1: [10, 'Reforço inferior ø10 sob parede de cima, gancho 90° nas pontas'],
  RI2: [12.5, 'Reforço inferior ø12,5 sob parede de cima, gancho 90° nas pontas'], HI: [5.0, 'Horizontal inferior: distribuição ø5,0 atravessado c/20, embaixo (NBR 6118: ≥ 0,9 cm²/m)'],
  VS1: [8.0, 'Vertical superior: negativo ø8,0 nas pontas (L/4) ou corrido sob parede de cima'], VS2: [8.0, 'Vertical superior: borda, 2 ø8,0 em cada lateral'],
  VS3: [5.0, 'Vertical superior: construtivo ø5,0 corrido'], HS: [4.2, 'Horizontal superior: atravessado c/30, em cima'],
  RF1: [8.0, 'Reforço do furo: 2 ø8,0 embaixo de cada lado do furo, no sentido do vão, passando 40 cm além do furo'],
  RF2: [8.0, 'Reforço do furo: 2 ø8,0 embaixo atravessados em cada borda do furo, passando 40 cm além do furo'],
};
// furo na laje (NBR 6118, 13.2.5 e 20.3): o ferro cortado pelo furo é reposto dos lados (RF1), a borda do furo leva barra atravessada (RF2)
// e em volta do furo fica 10 cm maciço (sem isopor). Furo maior que 1/10 do vão: verificação do responsável técnico.
export const FURO_MAC = 0.10, FURO_LB = 0.40;
export const comp = (b: Barra) => b.c ?? Math.hypot(b.x1 - b.x0, b.y1 - b.y0);

function armar(L: number, Hx: (x: number) => number, ab: Vao[], P: (string | null)[], r: Regras, portasPilar = true, passoH = PASSO_H, passoInf?: number) {   // P[2]/P[8]: horizontal de baixo/de cima
  const IL = r.isoporLarg ?? 0.12, IE = r.isoporEspaco ?? 0.03;
  const n = Math.max(0, Math.floor(L / (IL + IE) + 1e-6)), m = (L - n * (IL + IE) + IE) / 2;
  const slots: [number, number][] = []; for (let i = 0; i < n; i++) slots.push([m + i * (IL + IE), m + i * (IL + IE) + IL]);
  const e0 = slots.length ? slots[0][1] : Math.min(PIL, L / 2), e1 = slots.length ? slots[slots.length - 1][0] : L - Math.min(PIL, L / 2);
  const zon: [number, number][] = [[0, e0], [e1, L]];
  for (const a of ab) {
    if (!(a.porta && portasPilar)) continue;
    for (const z of [[a.x0 - PIL, a.x0], [a.x1, a.x1 + PIL]] as [number, number][]) { if (z[0] < e0 + 0.02 || z[1] > e1 - 0.02) continue; zon.push(z); }
  }
  const bars: Barra[] = [];
  const corta = (fixo: number, a0: number, a1: number, vert: boolean): [number, number][] => {
    let segs: [number, number][] = [[a0, a1]];
    for (const a of ab) {
      const [lo, hi] = vert ? [a.x0, a.x1] : [a.y0, a.y1], [sl, sh] = vert ? [a.y0, a.y1] : [a.x0, a.x1];
      if (lo - 1e-6 < fixo && fixo < hi + 1e-6) {
        const ns: [number, number][] = [];
        for (const [s0, s1] of segs) {
          if (sh <= s0 || sl >= s1) { ns.push([s0, s1]); continue; }
          if (sl - COB - s0 > 0.10) ns.push([s0, sl - COB]);
          if (s1 - (sh + COB) > 0.10) ns.push([sh + COB, s1]);
        }
        segs = ns;
      }
    }
    return segs.filter(s => s[1] - s[0] >= 0.15);
  };
  for (let i = 0; i < slots.length - 1; i++) {
    const x = slots[i][1] + IE / 2;
    if (zon.some(([z0, z1]) => z0 - 0.005 < x && x < z1 + 0.005)) continue;
    for (const [s0, s1] of corta(x, COB, Hx(x) - COB, true)) bars.push({ f: P[0]!, x0: x, y0: s0, x1: x, y1: s1 }, { f: P[1]!, x0: x, y0: s0, x1: x, y1: s1 });
  }
  let y = 0.20; const Hmin = Math.min(Hx(0), Hx(L));
  while (passoInf == null && y < Hmin - 0.10) {
    for (const [s0, s1] of corta(y, COB, L - COB, false)) { const b = { f: P[2]!, x0: s0, y0: y, x1: s1, y1: y }; bars.push(b, { ...b, f: P[8] ?? P[2]! }); }
    y += passoH;
  }
  if (passoInf != null) {   // laje: distribuição de baixo (HI) e de cima (HS) com espaçamentos diferentes
    for (const [f, ps] of [[P[8] ?? P[2]!, passoH], [P[2]!, passoInf]] as [string, number][]) {
      for (let yy = 0.20; yy < Hmin - 0.10; yy += ps) for (const [s0, s1] of corta(yy, COB, L - COB, false)) bars.push({ f, x0: s0, y0: yy, x1: s1, y1: yy });
    }
  }
  for (const [z0, z1] of zon) {
    const xc = (z0 + z1) / 2, Hp = Math.min(Hx(z0), Hx(z1));
    for (const dx of [-0.03, 0.03]) bars.push({ f: P[3]!, x0: xc + dx, y0: COB, x1: xc + dx, y1: Hp - COB, borda: true }, { f: P[4]!, x0: xc + dx, y0: COB, x1: xc + dx, y1: Hp - COB, borda: true });
    const k = Math.floor((Hp - 2 * COB) / ESTR + 1e-6) + 1;
    for (let j = 0; j < k; j++) { const yy = COB + j * (Hp - 2 * COB) / (k > 1 ? k - 1 : 1); bars.push({ f: P[5]!, x0: z0 + 0.025, y0: yy, x1: z1 - 0.025, y1: yy, c: 0.42 }); }
  }
  if (P[6]) {
    for (const a of ab) {
      const tr = (a.x1 - a.x0) / 5, x0 = Math.max(COB, a.x0 - tr), x1 = Math.min(L - COB, a.x1 + tr);
      for (const yv of [a.y1 + 0.04, a.y1 + 0.09])
        if (yv < Math.min(Hx(a.x0), Hx(a.x1)) - COB) for (const [s0, s1] of corta(yv, x0, x1, false)) { const b = { f: P[6]!, x0: s0, y0: yv, x1: s1, y1: yv }; bars.push(b, { ...b }); }
      if (!a.porta && a.y0 > 0.15)
        for (const yc of [a.y0 - 0.04, a.y0 - 0.09]) if (yc > COB) for (const [s0, s1] of corta(yc, x0, x1, false)) { const b = { f: P[7]!, x0: s0, y0: yc, x1: s1, y1: yc }; bars.push(b, { ...b }); }
    }
  }
  return { L, Hx, ab, slots, zon, bars };
}

export function armarParede(p: Painel, r: Regras): PecaArm {
  const L = p.larg, ch = p.chanfro;
  const Hx = ch ? (x: number) => ch.ha + (ch.hb - ch.ha) * x / L : () => p.H;
  const ab: Vao[] = p.recortes.map(q => ({ x0: q.dl, x1: q.dl + q.w, y0: q.base, y1: q.base + q.h, porta: q.tipo.toUpperCase().startsWith('P'), tag: q.tipo }));
  const esp = (r.isoporAlt ?? 0.09) + 2 * (r.capeamento ?? 0.025);
  return { ...armar(L, Hx, ab, ['VI', 'VS', 'HI', 'PL', 'PL', 'ES', 'VG', 'CV', 'HS'], r), sobParede: [], T: [], esp };
}

// treliças de um painel: embaixo das paredes do pavimento de cima e as pedidas no painel (-trp-)
export function trelicasDoPainel(p: PainelLaje, vigas: VigaTrel[], tipo: string): Trel[] {
  const out: Trel[] = [];
  for (const t of vigas) {
    if (t.pav !== p.pav) continue;
    const [cMin, cMax, lMin, lMax] = t.o === 'H' ? [p.y0, p.y1, p.x0, p.x1] : [p.x0, p.x1, p.y0, p.y1];
    if (t.c <= cMin + 0.01 || t.c >= cMax - 0.01) continue;
    const i0 = Math.max(t.a, lMin) - lMin, i1 = Math.min(t.b, lMax) - lMin;
    if (i1 - i0 < 0.1) continue;
    out.push({ n: t.n ?? 0, vert: t.o === p.sentido, pos: t.c - cMin, i0, i1, tipo, borda: String(t.id).includes('-trp-') });
  }
  const coberta = (q: Trel) => out.some(o => o !== q && o.vert === q.vert && Math.abs(o.pos - q.pos) <= 0.06 && o.i0 <= q.i0 + 0.02 && o.i1 >= q.i1 - 0.02
    && ((o.i1 - o.i0) > (q.i1 - q.i0) + 1e-6 || (Math.abs((o.i1 - o.i0) - (q.i1 - q.i0)) <= 1e-6 && o.n < q.n)));
  return out.filter(q => !coberta(q));
}

// treliça: ferro de cima (banzo superior) e os 2 de baixo (banzo inferior), cm² — trabalham como vigota junto com a laje
const TG_SUP: Record<string, number> = { TG8: 0.312, TG12: 0.503, TG16: 0.503, TG20: 0.503 }, TG_INF = 2 * 0.139;
// descrição da treliça para a compra (os mesmos ferros que entram na conta: banzo de cima, 2 de baixo ø4,2, diagonais ø4,2, CA-60)
export const tgDesc = (tg: string) => {
  const f = (a: number) => (Math.round(Math.sqrt(4 * a / Math.PI) * 100) / 10).toFixed(1).replace('.', ','), h = tg.replace(/\D/g, '');
  return `altura ${h} cm · banzo de cima 1 ø${f(TG_SUP[tg] ?? 0.503)} · banzo de baixo 2 ø4,2 · diagonais ø4,2 · CA-60 · ${(TG_KG[tg] ?? 0.886).toFixed(3).replace('.', ',')} kg/m`;
};
// apoiosInt: posições (m, a partir da ponta) dos apoios no meio do painel — laje contínua que passa por cima de viga/parede
export function armarLaje(p: PainelLaje, Tin: Trel[], r: Regras, esp: number, trelBorda: boolean, carga = 0, apoiosInt: number[] = [], pontaOk?: (along: number, pos: number) => boolean, atravOk?: (pos: number, i0: number, i1: number, vert?: boolean) => boolean): PecaArm {
  const W = p.larg, Lc = p.comp, ab: Vao[] = [], d = p.dente;
  if (d) {
    const [u0, u1, v0, v1] = p.sentido === 'H' ? [d.x0 - p.x0, d.x1 - p.x0, d.y0 - p.y0, d.y1 - p.y0] : [d.y0 - p.y0, d.y1 - p.y0, d.x0 - p.x0, d.x1 - p.x0];
    ab.push({ x0: v0, x1: v1, y0: u0, y1: u1, porta: false, tag: 'recorte' });
  }
  const FL = (p.furos ?? []).map(f => p.sentido === 'H' ? [f.x0 - p.x0, f.x1 - p.x0, f.y0 - p.y0, f.y1 - p.y0] : [f.y0 - p.y0, f.y1 - p.y0, f.x0 - p.x0, f.x1 - p.x0]);
  for (const [u0, u1, v0, v1] of FL) ab.push({ x0: v0, x1: v1, y0: u0, y1: u1, porta: false, tag: 'FURO' });
  const a = armar(W, () => Lc, ab, ['VI', 'VS1', 'HI', 'VI', 'VS2', 'L6', null, null, 'HS'], r, false, PASSO_T, PASSO_HI);
  const T = [...Tin];
  if (trelBorda) for (let zi = 0; zi < Math.min(2, a.zon.length); zi++) {   // treliça nas duas laterais do painel
    const xc = (a.zon[zi][0] + a.zon[zi][1]) / 2;
    if (!T.some(t => t.vert && Math.abs(t.pos - xc) < 0.10)) T.push({ n: 900 + zi, vert: true, pos: xc, i0: 0, i1: Lc, tipo: tgDaEsp(esp), borda: true });
  }
  const ai = apoiosInt.filter(x => x > 0.3 && x < Lc - 0.3).sort((x, y) => x - y);
  // parede de cima em cima de um apoio do meio: o peso desce direto no apoio, não carrega a laje
  const Tp = T.filter(t => !t.borda && (t.vert || !ai.some(x => Math.abs(t.pos - x) <= 0.30)));   // treliça de borda não é parede de cima
  // viga-parede: parede de cima que atravessa e passa em cima de parede de baixo perto dali não carrega a laje (vai para a parede de baixo)
  const TpV = r.paredeVigaParede && atravOk ? Tp.filter(t => !atravOk(t.pos, t.i0, t.i1, t.vert)) : Tp;
  const atravessa = Tp.some(t => !t.vert);
  const novo: Barra[] = [], sob: number[] = [];
  for (const b of a.bars) {
    if (b.f !== 'VS1' || b.borda) { novo.push(b); continue; }
    const x = b.x0;
    if (atravessa || Tp.some(t => t.vert && Math.abs(t.pos - x) <= FAIXA_PAREDE)) { novo.push(b); sob.push(x); continue; }
    const c = NEG_FRAC * Lc;
    if (b.y1 - b.y0 <= 2 * c + 0.15) { novo.push(b); continue; }
    novo.push({ f: 'VS1', x0: x, y0: b.y0, x1: x, y1: b.y0 + c }, { f: 'VS1', x0: x, y0: b.y1 - c, x1: x, y1: b.y1 }, { f: 'VS3', x0: x, y0: b.y0, x1: x, y1: b.y1 });
  }
  // negativo em cima de cada apoio do meio: ø8 em cada nervura, 1/4 do maior vão vizinho para cada lado
  if (ai.length) {
    const xs = [...new Set(a.bars.filter(b => (b.f === 'VS1' || b.f === 'VS3') && !b.borda).map(b => Math.round(b.x0 * 1000) / 1000))];
    const pts = [0, ...ai, Lc];
    ai.forEach((y, k) => { const c = NEG_FRAC * Math.max(y - pts[k], pts[k + 2] - y), y0 = Math.max(COB, y - c), y1 = Math.min(Lc - COB, y + c);
      for (const x of xs) novo.push({ f: 'VS1', x0: x, y0, x1: x, y1 }); });
  }
  const nTrel = T.filter(t => t.vert && t.i1 - t.i0 >= 0.8 * Lc).length;
  const g = esp - 0.05;   // perna do gancho do positivo: sobe até a capa de cima
  const nervX = a.bars.filter(b => b.f === 'VI' && !b.borda).map(b => b.x0), AsTS = nTrel * (TG_SUP[tgDaEsp(esp)] ?? 0.503);
  const vp = !!r.paredeVigaParede;
  const atravV = TpV.some(t => !t.vert);
  const ref = carga > 0 ? (ai.length && !atravV ? reforcosLongoCont(TpV, Lc, W, esp, carga, nervX, ai, asSupLaje({ ...a, bars: novo, apoiosInt: ai, AsTrelSup: AsTS } as PecaArm), vp, pontaOk)
    : ai.length && atravV
    ? reforcosCont(TpV, Lc, W, esp, carga, nervX, ai, asSupLaje({ ...a, bars: novo, apoiosInt: ai, AsTrelSup: AsTS } as PecaArm), vp, pontaOk)
    : reforcos(TpV, Lc, W, esp, carga, nervX, vp, pontaOk)) : [];
  for (const rf of ref) {   // ferro de reforço embaixo, de apoio a apoio, com gancho como o positivo
    const f = rf.bit === 10 ? 'RI1' : 'RI2';
    const xs = rf.porNerv ? [...new Set(a.bars.filter(b => b.f === 'VI' && !b.borda).map(b => b.x0))]
      : rf.modo === 'atravessa' ? Array.from({ length: rf.n }, (_, i) => COB + (W - 2 * COB) * (rf.n > 1 ? i / (rf.n - 1) : 0.5))
      : Array.from({ length: rf.n }, (_, i) => rf.pos - rf.faixa / 2 + COB + (rf.faixa - 2 * COB) * (rf.n > 1 ? i / (rf.n - 1) : 0.5));
    for (const x of xs) novo.push({ f, x0: x + 0.012, y0: COB, x1: x + 0.012, y1: Lc - COB });
  }
  // furos: reforço em volta (RF1 no sentido do vão, RF2 atravessado) e faixa maciça de 10 cm
  for (const [u0, u1, v0, v1] of FL) {
    const ya = Math.max(COB, u0 - FURO_LB), yb = Math.min(Lc - COB, u1 + FURO_LB), xa = Math.max(COB, v0 - FURO_LB), xb = Math.min(W - COB, v1 + FURO_LB);
    for (const x of [v0 - 0.04, v0 - 0.08, v1 + 0.04, v1 + 0.08]) if (x > COB - 1e-6 && x < W - COB + 1e-6) novo.push({ f: 'RF1', x0: x, y0: ya, x1: x, y1: yb });
    for (const y of [u0 - 0.04, u0 - 0.08, u1 + 0.04, u1 + 0.08]) if (y > COB + 0.02 && y < Lc - COB - 0.02) novo.push({ f: 'RF2', x0: xa, y0: y, x1: xb, y1: y });
    ref.push({ modo: 'longo', pos: (v0 + v1) / 2, i0: Math.max(0, u0 - FURO_MAC), i1: Math.min(Lc, u1 + FURO_MAC), faixa: Math.min(W, v1 - v0 + 2 * FURO_MAC), n: 0, bit: 8, porNerv: false, q: 0, Md: 0, Vd: 0, ok: true, macico: false,
      txt: `furo ${Math.round((v1 - v0) * 100)} x ${Math.round((u1 - u0) * 100)} cm: maciço de ${FURO_MAC * 100} cm em volta (sem isopor) + reforço RF (2 ø8 em cada lado)` });
  }
  const bars = novo.filter(b => b.f !== 'L6').map(b => ['VI', 'RI1', 'RI2'].includes(b.f) ? { ...b, c: Math.hypot(b.x1 - b.x0, b.y1 - b.y0) + 2 * g } : b);
  return { ...a, bars, sobParede: sob, T, esp, ref, apoiosInt: ai, AsTrelSup: AsTS, AsTrelInf: nTrel * TG_INF };
}

// ---------- reforço embaixo das paredes de cima ----------
// laje biapoiada no comprimento Lc; parede de cima com carga q (kN/m, característica) sem parede embaixo.
// 'longo': parede ao longo do vão (faixa vira viguinha maciça na espessura da laje); 'atravessa': parede atravessando os painéis
// (carga em linha a 'pos' do apoio, distribuída pela largura do painel). A favor da segurança: sem contar a parede de cima trabalhando junto.
const AREA: Record<string, number> = { '10': 0.785, '12.5': 1.227 };
export function reforcos(T: Trel[], Lc: number, W: number, esp: number, q: number, nerv: number[], vp = false, pontaOk?: (along: number, pos: number) => boolean): Reforco[] {
  const out: Reforco[] = [], d = esp * 100 - 3.5, fcdc = FCK / GC / 10;
  const vrd = (bcm: number, As: number) => 0.25 * fctd * Math.abs(1.6 - d / 100) * (1.2 + 40 * Math.min(0.02, As / (bcm * d))) * bcm * d;   // kN (sem estribo)
  for (const t of T) {
    if (t.vert) { out.push(...reforcosLongoCont([t], Lc, W, esp, q, nerv, [], 0, vp, pontaOk)); continue; }
    if (t.vert) {   // (antigo) ao longo do vão: carga q no trecho i0..i1 de um vão biapoiado
      const a0 = Math.max(0, t.i0), a1 = Math.min(Lc, t.i1), N = 200; let RA = 0, W1 = 0, M = 0, Mm = 0;
      for (let k = 0; k < N; k++) { const x = (k + 0.5) * Lc / N; if (x >= a0 && x <= a1) { W1 += q * Lc / N; RA += q * Lc / N * (Lc - x) / Lc; } }
      let V = RA; const RB = W1 - RA;
      for (let k = 0; k < N; k++) { const x = (k + 0.5) * Lc / N; V -= x >= a0 && x <= a1 ? q * Lc / N : 0; M += V * Lc / N; Mm = Math.max(Mm, M); }
      const Md = GF * Mm, Vd = GF * Math.max(RA, RB);
      let faixa = 0.40; while (faixa < 0.80 && Md * 100 > 0.25 * faixa * 100 * d * d * fcdc) faixa += 0.20;
      const kmdOk = Md * 100 <= 0.25 * faixa * 100 * d * d * fcdc;
      const asExist = nerv.filter(x => Math.abs(x - t.pos) <= faixa / 2).length * 0.312;
      const As = Md * 100 / (fyd50 * 0.85 * d), falta = Math.max(0, As - asExist);
      let bit = 10, n = Math.max(2, Math.ceil(falta / AREA['10'] - 1e-9));
      if (n > 4) { bit = 12.5; n = Math.max(2, Math.ceil(falta / AREA['12.5'] - 1e-9)); }
      const nMax = Math.floor((faixa - 2 * COB) / 0.045) + 1;   // espaço livre mínimo entre barras ~3,2 cm
      // cortante: concreto da faixa maciça + diagonais das 3 treliças da faixa (ø4,2 a cada 20 cm, 2 por treliça)
      const vsw = 3 * (2 * 0.139 / 20) * 0.9 * d * fyd50 * Math.SQRT2;
      const okV = Vd <= vrd(faixa * 100, asExist + n * AREA[String(bit)]) + vsw, ok = kmdOk && okV && n <= nMax;
      out.push({ modo: 'longo', pos: t.pos, i0: a0, i1: a1, faixa, n, bit, porNerv: false, q, Md, Vd, ok, macico: false,
        txt: ok ? `faixa maciça de ${Math.round(faixa * 100)} cm (sem isopor) + ${n} ø${String(bit).replace('.', ',')} embaixo` : 'NÃO RESOLVE NA LAJE: prever viga ou parede embaixo' });
    } else {        // atravessa: carga em linha a t.pos do apoio, por metro de largura
      const x = Math.min(Math.max(t.pos, 0.05), Lc - 0.05), larg = Math.min(W, t.i1 - t.i0), fr = larg / W;   // parte da largura com parede
      const Md = GF * q * fr * x * (Lc - x) / Lc, Vd = GF * q * fr * Math.max(x, Lc - x) / Lc;   // por metro de largura
      const nm = Math.max(1, nerv.length / W), asExist = nm * 0.312, As = Md * 100 / (fyd50 * 0.85 * d), falta = Math.max(0, As - asExist);
      const kmdOk = Md * 100 <= 0.25 * 100 * d * d * fcdc;
      let bit = 10, porNerv = true, n = Math.round(nm * W), esp_ = 0;
      if (falta > nm * AREA['10']) bit = 12.5;
      if (falta > nm * AREA['12.5']) { porNerv = false; bit = 12.5; esp_ = Math.floor(100 * AREA['12.5'] / As); n = Math.ceil(W * 100 / Math.max(esp_, 1)) + 1; }   // painel maciço: ø12,5 em todo o painel
      const okNerv = porNerv && Vd / nm <= vrd(3, 0.312 + AREA[String(bit)]), okMac = Vd <= vrd(100, porNerv ? asExist + nm * AREA[String(bit)] : As);
      const macico = !okNerv, ok = kmdOk && (porNerv ? (okNerv || okMac) : okMac && esp_ >= 8);
      out.push({ modo: 'atravessa', pos: x, i0: t.i0, i1: t.i1, faixa: 0.40, n, bit, porNerv, q, Md, Vd, ok, macico,
        txt: !ok ? 'NÃO RESOLVE NA LAJE: prever viga ou parede embaixo'
          : !porNerv ? `painel MACIÇO (sem isopor) + ø12,5 a cada ${esp_} cm embaixo, em toda a largura`
          : `${falta > 0 ? `+ 1 ø${String(bit).replace('.', ',')} embaixo em cada nervura` : 'ferro de baixo já basta'}; ${macico ? 'painel MACIÇO (sem isopor): o cortante não passa só nas nervuras' : 'faixa maciça de 40 cm (sem isopor) embaixo da parede'}` });
    }
  }
  return out;
}

// laje contínua (apoio no meio) com paredes de cima atravessando: as cargas das paredes entram juntas, como cargas em linha,
// numa viga contínua de 1 m de largura (equação dos três momentos). A parede perto do apoio desce quase toda no apoio;
// o trecho entre o apoio e a parede fica maciço (sem isopor) para o cortante e para a compressão do negativo.
export function continuaP(L: number, ai: number[], w: number, P: [number, number][]) {
  const x = [0, ...ai, L], n = x.length - 1, l = Array.from({ length: n }, (_, i) => x[i + 1] - x[i]);
  const vao = (p: number) => Math.min(n - 1, Math.max(0, x.findIndex((v, i) => i < n && p >= v && p <= x[i + 1])));
  const M = new Array(n + 1).fill(0);
  if (n > 1) {
    const m = n - 1, A = new Array(m).fill(0), B = new Array(m).fill(0), C = new Array(m).fill(0), D = new Array(m).fill(0);
    for (let i = 0; i < m; i++) { A[i] = l[i]; B[i] = 2 * (l[i] + l[i + 1]); C[i] = l[i + 1]; D[i] = -w * (l[i] ** 3 + l[i + 1] ** 3) / 4; }
    for (const [p, F] of P) { const j = vao(p), a = p - x[j], b = l[j] - a;
      if (j + 1 <= n - 1) D[j] -= F * a * (l[j] ** 2 - a * a) / l[j];       // apoio à direita do vão j (interno j+1)
      if (j >= 1) D[j - 1] -= F * b * (l[j] ** 2 - b * b) / l[j];           // apoio à esquerda do vão j (interno j)
    }
    for (let i = 1; i < m; i++) { const k = A[i] / B[i - 1]; B[i] -= k * C[i - 1]; D[i] -= k * D[i - 1]; }
    const s = new Array(m).fill(0); s[m - 1] = D[m - 1] / B[m - 1]; for (let i = m - 2; i >= 0; i--) s[i] = (D[i] - C[i] * s[i + 1]) / B[i];
    for (let i = 0; i < m; i++) M[i + 1] = s[i];
  }
  const R = new Array(n + 1).fill(0), Vs: number[] = [], Ms: number[] = [], xs: number[] = [];
  const Va = l.map((li, i) => { let v = w * li / 2 + (M[i + 1] - M[i]) / li; for (const [p, F] of P) if (vao(p) === i) v += F * (x[i + 1] - p) / li; return v; });
  l.forEach((li, i) => { const tot = w * li + P.filter(([p]) => vao(p) === i).reduce((s2, [, F]) => s2 + F, 0); R[i] += Va[i]; R[i + 1] += tot - Va[i]; });
  const N = 400;
  for (let k = 0; k <= N; k++) { const xx = L * k / N, i = vao(xx), u = xx - x[i];
    let v = Va[i] - w * u, mm = M[i] + Va[i] * u - w * u * u / 2;
    for (const [p, F] of P) if (vao(p) === i && p < xx) { v -= F; mm -= F * (xx - p); }
    xs.push(xx); Vs.push(v); Ms.push(mm); }
  return { M, R, xs, Vs, Ms, Mpos: Math.max(0, ...Ms), Mneg: Math.max(0, ...Ms.map(v => -v)), V: Math.max(...Vs.map(Math.abs)) };
}
export function reforcosCont(T: Trel[], Lc: number, W: number, esp: number, q: number, nerv: number[], ai: number[], AsSup: number, vp = false, pontaOk?: (along: number, pos: number) => boolean): Reforco[] {
  const d = esp * 100 - 3.5, fcdc = FCK / GC / 10, nm = Math.max(1, nerv.length / W);
  const vrd = (bcm: number, As: number) => 0.25 * fctd * Math.abs(1.6 - d / 100) * (1.2 + 40 * Math.min(0.02, As / (bcm * d))) * bcm * d;
  const at = T.filter(t => !t.vert), lo = T.filter(t => t.vert);
  const P: [number, number][] = at.map(t => [Math.min(Math.max(t.pos, 0.05), Lc - 0.05), GF * q * Math.min(W, t.i1 - t.i0) / W]);
  const w = GF * (pp(esp) + CARGA.rev + CARGA.q), c = continuaP(Lc, ai, w, P);
  const cq = continuaP(Lc, ai, 0, P.map(([p, F]) => [p, F / GF]));   // só as paredes, característico: carga na viga do meio
  // positivo (só a parte das paredes; o peso próprio já está no positivo da laje)
  const cw = continuaP(Lc, ai, 0, P), Mp = cw.Mpos, As = Mp * 100 / (fyd50 * 0.85 * d), asExist = nm * 0.312, falta = Math.max(0, As - asExist);
  let bit = 10; if (falta > nm * AREA['10']) bit = 12.5;
  const okPos = falta <= nm * AREA['12.5'] && Mp * 100 <= 0.25 * 100 * d * d * fcdc;
  // negativo sobre o apoio: ferro de cima (ø8 + ø5 + bordas + treliças) por metro
  const Mn = c.Mneg, Asn = Mn * 100 / (fyd50 * 0.85 * d), okNeg = Asn <= AsSup / W;
  // trecho maciço: onde o cortante não passa só nas nervuras ou onde o negativo comprime as nervuras embaixo
  const VnRd = vrd(3, 0.312 + (falta > 0 ? AREA[String(bit)] : 0)) * nm, MnRd = 0.25 * nm * 3 * d * d * fcdc / 100;
  const mac = c.xs.map((_, k) => Math.abs(c.Vs[k]) > VnRd || -c.Ms[k] > MnRd);
  const faixas: [number, number][] = []; mac.forEach((m, k) => { if (!m) return; const xx = c.xs[k]; const f = faixas[faixas.length - 1];
    if (f && xx - f[1] <= Lc / 400 + 1e-9) f[1] = xx; else faixas.push([xx, xx]); });
  const fx = faixas.map(([a0, a1]) => [Math.max(0, Math.floor((a0 - 0.05) * 10) / 10), Math.min(Lc, Math.ceil((a1 + 0.05) * 10) / 10)] as [number, number]);
  const okMac = c.V <= vrd(100, Math.max(AsSup / W, asExist + (falta > 0 ? nm * AREA[String(bit)] : 0)));
  const Rap = Math.max(...ai.map(y => cq.R[[0, ...ai, Lc].indexOf(y)]));
  const ok = okPos && okNeg && okMac;
  const br1 = (v: number) => String(Math.round(v * 10) / 10).replace('.', ',');
  const txtMac = fx.length ? `maciço (sem isopor) ${fx.map(([a0, a1]) => `de ${Math.round(a0 * 100)} a ${Math.round(a1 * 100)} cm`).join(' e ')} da ponta` : 'faixa maciça de 20 cm no apoio';
  const txt = !ok ? `NÃO RESOLVE NA LAJE CONTÍNUA: ${!okNeg ? `negativo pede ${br1(Asn)} cm²/m em cima (tem ${br1(AsSup / W)})` : !okMac ? 'cortante maior que a laje maciça aguenta' : 'positivo'} — prever viga ou parede embaixo`
    : `CONTÍNUA: o apoio do meio recebe ${br1(Rap)} kN/m das paredes de cima · ${falta > 0 ? `+ 1 ø${String(bit).replace('.', ',')} embaixo em cada nervura` : 'ferro de baixo já basta'} · ${txtMac}`;
  const out: Reforco[] = at.map(t => ({ modo: 'atravessa', pos: t.pos, i0: t.i0, i1: t.i1, faixa: 0.40, n: Math.round(nm * W), bit, porNerv: falta > 0, q, Md: Math.max(Mp, Mn), Vd: c.V, ok, macico: false, txt, Mneg: Mn, Rap }));
  // trechos maciços entram como faixas atravessadas (desenho e peso)
  for (const [a0, a1] of fx) out.push({ modo: 'atravessa', pos: (a0 + a1) / 2, i0: 0, i1: W, faixa: a1 - a0, n: 0, bit, porNerv: false, q: 0, Md: 0, Vd: 0, ok: true, macico: false, txt: 'trecho maciço da laje contínua' });
  out.push(...reforcosLongoCont(lo, Lc, W, esp, q, nerv, ai, AsSup, vp, pontaOk));
  return out;
}
// parede de cima ao longo do vão (laje biapoiada ou contínua): a faixa embaixo da parede vira viguinha maciça na espessura da laje.
// vp (viga-parede): a parede de cima trabalha como viga e leva o peso para as duas pontas — a faixa recebe 2 cargas concentradas.
// Procura a faixa mais estreita (de 20 em 20 cm... 10 em 10 cm, até a largura do painel) que passa no momento, no cortante, no espaço das barras e na flecha.
export function reforcosLongoCont(T: Trel[], Lc: number, W: number, esp: number, q: number, nerv: number[], ai: number[], AsSup: number, vp = false, pontaOk?: (along: number, pos: number) => boolean): Reforco[] {
  const h = esp * 100, d = h - 3.5, fcdc = FCK / GC / 10, out: Reforco[] = [];
  const vrd = (bcm: number, As: number) => 0.25 * fctd * Math.abs(1.6 - d / 100) * (1.2 + 40 * Math.min(0.02, As / (bcm * d))) * bcm * d;
  const br1 = (v: number) => String(Math.round(v * 10) / 10).replace('.', ','), br2 = (v: number) => v.toFixed(2).replace('.', ',');
  for (const t of T) {
    const a0 = Math.max(0, t.i0), a1 = Math.min(Lc, t.i1), Lw = a1 - a0, N = 60;
    // cargas da parede (característica, kN)
    // ponta da parede a até 30 cm de um apoio (parede/viga embaixo): o peso dela desce direto no apoio (mesma regra da parede que atravessa)
    const noApoio = (x: number) => [0, ...ai, Lc].some(y => Math.abs(x - y) <= 0.30) || !!pontaOk?.(x, t.pos);
    const Pk: [number, number][] = vp ? ([[Math.max(a0, 0.02), q * Lw / 2], [Math.min(a1, Lc - 0.02), q * Lw / 2]] as [number, number][]).filter(([x]) => !noApoio(x))
      : Array.from({ length: N }, (_, k) => [a0 + (k + 0.5) * Lw / N, q * Lw / N] as [number, number]);
    let esc: Reforco | null = null, ult: Reforco | null = null;
    for (let fx = 0.2; fx <= W + 1e-6; fx = Math.round((fx + 0.1) * 100) / 100) {
      // peso da faixa maciça + revestimento + uso (por metro de faixa)
      const gF = (esp * 25 + CARGA.rev) * fx, qF = CARGA.q * fx;
      const c = continuaP(Lc, ai, GF * (gF + qF), Pk.map(([x, P]) => [x, GF * P]));
      const Md = c.Mpos, Mn = c.Mneg, Vd = c.V;
      const kmdOk = Math.max(Md, Mn) * 100 <= 0.25 * fx * 100 * d * d * fcdc;
      const asExist = nerv.filter(x => Math.abs(x - t.pos) <= fx / 2).length * 0.312;
      const As = Md * 100 / (fyd50 * 0.85 * d), falta = Math.max(0, As - asExist);
      let bit = 10, n = Math.max(2, Math.ceil(falta / AREA['10'] - 1e-9));
      if (n > 4) { bit = 12.5; n = Math.max(2, Math.ceil(falta / AREA['12.5'] - 1e-9)); }
      const nMax = Math.floor((fx - 2 * COB) / 0.045) + 1;
      const Asn = Mn * 100 / (fyd50 * 0.85 * d), AsnTem = ai.length ? AsSup / W * fx : 0, faltaN = ai.length ? Math.max(0, Asn - AsnTem) : 0, nN = faltaN > 0.05 ? Math.max(2, Math.ceil(faltaN / AREA['10'] - 1e-9)) : 0;
      const vsw = 3 * (2 * 0.139 / 20) * 0.9 * d * fyd50 * Math.SQRT2;
      const AsT = asExist + n * AREA[String(bit)];
      const okV = Vd <= vrd(fx * 100, AsT) + vsw;
      // flecha (serviço, quase permanente): seção retangular fx × h fissurada (Branson), fluência, cada vão entre apoios
      const cs = continuaP(Lc, ai, gF + PSI2 * qF, Pk);
      const b = fx * 100, Ic = b * h ** 3 / 12, Mr = 1.5 * fctm * Ic / (h / 2), Ma = Math.max(...cs.Ms.map(Math.abs)) * 100;
      const ae = 210000 / (Ecs * 10), xii = (-ae * AsT + Math.sqrt((ae * AsT) ** 2 + 2 * b * ae * AsT * d)) / b, I2 = b * xii ** 3 / 3 + ae * AsT * (d - xii) ** 2;
      const Ieq = Ma > Mr ? Math.min(Ic, (Mr / Ma) ** 3 * Ic + (1 - (Mr / Ma) ** 3) * I2) : Ic;
      const sup = [0, ...ai, Lc]; let f = 0, Lf = Lc;
      for (let k = 0; k < sup.length - 1; k++) {   // v'' = -M/EI integrado no vão, com v = 0 nos dois apoios
        const pts = cs.xs.map((x, i) => [x, cs.Ms[i]] as [number, number]).filter(([x]) => x >= sup[k] - 1e-9 && x <= sup[k + 1] + 1e-9);
        if (pts.length < 3) continue;
        let th = 0, v = 0; const vs: number[] = [0];
        for (let i = 1; i < pts.length; i++) { const dx = (pts[i][0] - pts[i - 1][0]) * 100, m = (pts[i][1] + pts[i - 1][1]) / 2 * 100; th += -m / (Ecs * Ieq) * dx; v += th * dx; vs.push(v); }
        const L0 = pts[0][0], L1 = pts[pts.length - 1][0], vEnd = vs[vs.length - 1];
        const fk = Math.max(...vs.map((vv, i) => Math.abs(vv - vEnd * (pts[i][0] - L0) / (L1 - L0))));
        if (fk > f) { f = fk; Lf = L1 - L0; }
      }
      const fl = f * (1 + ALFA_F), flim = Lf * 100 / 250, okF = fl <= flim;
      const ok = kmdOk && okV && n <= nMax && nN <= nMax && okF;
      const rf: Reforco = { modo: 'longo', pos: t.pos, i0: a0, i1: a1, faixa: fx, n, bit, porNerv: false, q, Md: Math.max(Md, Mn), Vd, ok, macico: false, Mneg: Mn,
        est: { Pk, gF, qF, As, AsT, Asn, AsnT: AsnTem + nN * AREA['10'], VRd: vrd(fx * 100, AsT) + vsw, fl, flim, Mlim: 0.25 * fx * 100 * d * d * fcdc / 100 },
        txt: ok ? `${ai.length ? 'CONTÍNUA: ' : ''}faixa maciça de ${Math.round(fx * 100)} cm (sem isopor) + ${n} ø${String(bit).replace('.', ',')} embaixo${nN ? ` + ${nN} ø10 em cima sobre o apoio do meio (M- ${br1(Mn)} kN.m)` : ''} · flecha ${br2(fl)} <= ${br2(flim)} cm${vp ? ' · parede de cima apoiada nas pontas (viga-parede)' : ''}`
          : `NÃO RESOLVE NA LAJE: ${!kmdOk ? 'momento' : !okV ? 'cortante' : !okF ? `flecha ${br2(fl)} > ${br2(flim)} cm` : 'ferro não cabe'} mesmo com o painel todo maciço — prever viga ou parede embaixo` };
      ult = rf; if (ok) { esc = rf; break; }
    }
    out.push(esc ?? ult!);
  }
  return out;
}

// ---------- verificações ----------
const FCK = 30, GC = 1.4, GS = 1.15;
export const GF = 1.4, Q_USO = 1.5, G_REV = 1.0;
// cargas da laje em análise (kN/m²): revestimento e uso — mudam por pavimento (piso comum ou cobertura com telhado)
export const CARGA = { rev: G_REV, q: Q_USO };
export function usarCargas(rev = G_REV, q = Q_USO) { CARGA.rev = rev; CARGA.q = q; }
const PSI2 = 0.3, ALFA_F = 1.32, FCJ = 15;
const fcd = FCK / GC / 10, fyd50 = 50 / GS, fyd60 = 60 / GS, fctm = 0.3 * FCK ** (2 / 3) / 10, fctd = 0.7 * fctm / GC;
const Eci = 5600 * Math.sqrt(FCK) / 10, Ecs = (0.8 + 0.2 * FCK / 80) * Eci, fbd = 2.25 * fctd;
const AS: Record<string, number> = { '4.2': 0.139, '5': 0.196, '6.3': 0.312, '8': 0.503, '10': 0.785, '12.5': 1.227 };
export function secao(esp = 14, b = 15, cap = 2.5, bw = 3) {
  const hw = esp - 2 * cap, y = esp / 2;
  return { A: 2 * b * cap + bw * hw, y, I: 2 * (b * cap ** 3 / 12 + b * cap * (y - cap / 2) ** 2) + bw * hw ** 3 / 12 };
}
export const MAT = { FCK, Ecs, fctm, fcd, fyd50, PSI2, ALFA_F };   // materiais e coeficientes usados nas verificações (estudo das peças)
export const pp = (esp = 0.14, il = 0.12, ia = 0.09, ie = 0.03) => (esp - il / (il + ie) * ia) * 25;   // kN/m² descontando o isopor
export const lb = (phi: number, aco = 50) => phi / 4 * ((aco === 50 ? fyd50 : fyd60) * 10) / (fbd * 10);   // mm
// bal: balanço em cada ponta (laje que passa da parede, ex.: beiral) — L é o comprimento do painel; o vão é entre as paredes
// laje contínua com carga uniforme w (kN/m) e apoios em 0, ...ai, L: momentos nos apoios pela equação dos três momentos
export function continua(L: number, ai: number[], w: number) {
  const x = [0, ...ai, L], n = x.length - 1, l = Array.from({ length: n }, (_, i) => x[i + 1] - x[i]);
  const M = new Array(n + 1).fill(0);   // momento nos apoios (negativo = tração em cima)
  if (n > 1) {   // sistema tridiagonal nos apoios internos 1..n-1
    const m = n - 1, A = new Array(m).fill(0), B = new Array(m).fill(0), C = new Array(m).fill(0), D = new Array(m).fill(0);
    for (let i = 0; i < m; i++) { A[i] = l[i]; B[i] = 2 * (l[i] + l[i + 1]); C[i] = l[i + 1]; D[i] = -w * (l[i] ** 3 + l[i + 1] ** 3) / 4; }
    for (let i = 1; i < m; i++) { const k = A[i] / B[i - 1]; B[i] -= k * C[i - 1]; D[i] -= k * D[i - 1]; }
    const s = new Array(m).fill(0); s[m - 1] = D[m - 1] / B[m - 1]; for (let i = m - 2; i >= 0; i--) s[i] = (D[i] - C[i] * s[i + 1]) / B[i];
    for (let i = 0; i < m; i++) M[i + 1] = s[i];
  }
  let Mpos = 0, V = 0;
  for (let i = 0; i < n; i++) {
    const Va = w * l[i] / 2 + (M[i + 1] - M[i]) / l[i], Vb = w * l[i] - Va; V = Math.max(V, Math.abs(Va), Math.abs(Vb));
    const xm = Math.min(l[i], Math.max(0, Va / w)); Mpos = Math.max(Mpos, M[i] + Va * xm - w * xm * xm / 2);
  }
  return { Mpos, Mneg: Math.max(0, ...M.map(v => -v)), V, Lmax: Math.max(...l) };
}
export function verLaje(Lp: number, W: number, nNerv: number, esp: number, bitPos = 6.3, apoio = 0.06, bal: [number, number] = [0, 0],
  ai: number[] = [], AsSup = 0, AsTrelInf = 0) {
  if (ai.length) {   // laje contínua: passa por cima de viga/parede (apoio no meio)
    const gC = pp(esp) + CARGA.rev, pdC = GF * (gC + CARGA.q), c = continua(Lp, ai, pdC * W);
    const d = esp * 100 - 2.5 - bitPos / 20, b = W * 100, zz = (M: number) => { const aa = 0.85 * fcd * b * 0.8, disc = d * d - 4 * 0.4 * M * 100 / aa; return disc > 0 ? d - 0.4 * (d - Math.sqrt(disc)) / 0.8 : 0.5 * d; };
    const As_nec = c.Mpos * 100 / (fyd50 * zz(c.Mpos)), As_ef = (nNerv + 4) * AS[String(bitPos)] + AsTrelInf;
    const s1 = secao(esp * 100, 15, (esp * 100 - 9) / 2), nfx = Math.max(1, Math.round(W / 0.15)), As_min = 0.0015 * s1.A * nfx;
    const dn = esp * 100 - 2.5 - 0.4, Asn_nec = c.Mneg * 100 / (fyd50 * 0.9 * dn);
    // flecha: vão maior como biapoiado (a favor da segurança; a continuidade só diminui)
    const Ls = c.Lmax, pq = (gC + PSI2 * CARGA.q) * 0.15 / 100, Ma = pq * (Ls * 100) ** 2 / 8, Mr = 1.3 * fctm * s1.I / s1.y;
    let Ieq = s1.I;
    if (Ma > Mr) { const ae = 210000 / (Ecs * 10), As1 = As_ef / nfx, xii = (-ae * As1 + Math.sqrt((ae * As1) ** 2 + 2 * 15 * ae * As1 * d)) / 15;
      const I2 = 15 * xii ** 3 / 3 + ae * As1 * (d - xii) ** 2; Ieq = Math.min(s1.I, (Mr / Ma) ** 3 * s1.I + (1 - (Mr / Ma) ** 3) * I2); }
    const f = 5 * pq * (Ls * 100) ** 4 / (384 * Ecs * Ieq) * (1 + ALFA_F), flim = Ls * 100 / 250;
    // cortante: nervuras + diagonais das treliças que correm no painel (ø4,2 a cada 20 cm, 2 por treliça)
    const nT = Math.round(AsTrelInf / (2 * 0.139)), Vd1 = c.V / nfx, k = Math.abs(1.6 - d / 100), rho = Math.min(0.02, AS[String(bitPos)] / (3 * d));
    const VRd = 0.25 * fctd * k * (1.2 + 40 * rho) * 3 * d + nT * (2 * 0.139 / 20) * 0.9 * d * fyd60 * Math.SQRT2 / nfx;
    const lbn = Math.max(0.3 * lb(bitPos), 10 * bitPos, 100), disp = (apoio - 0.025) * 1000 + (esp - 0.05) * 1000;
    return { Md: c.Mpos, As_nec, As_ef, As_min, ok_As: As_ef >= Math.max(As_nec, As_min), f, flim, ok_f: f <= flim, Vd: Vd1, VRd, ok_V: Vd1 <= VRd, lb_min: lbn, ancor_disp: disp, ok_anc: disp >= lbn,
      Mneg: c.Mneg, Asn_nec: Math.max(Asn_nec, As_min), Asn_ef: AsSup, ok_neg: AsSup >= Math.max(Asn_nec, As_min) };   // NBR 6118 tab. 19.1: negativo ≥ ρmin
  }
  return verLajeBi(Lp, W, nNerv, esp, bitPos, apoio, bal);
}
function verLajeBi(Lp: number, W: number, nNerv: number, esp: number, bitPos = 6.3, apoio = 0.06, bal: [number, number] = [0, 0]) {
  const gancho = esp - 0.05, g = pp(esp) + CARGA.rev, q = CARGA.q, pd = GF * (g + q);
  const [b0, b1] = bal, L = Math.max(0.5, Lp - b0 - b1);
  // momento no meio do vão: (g+q) no vão menos o alívio dos balanços só com o peso próprio (a favor da segurança, sem sobrecarga na ponta)
  const Md = Math.max(pd * W * L ** 2 / 8 - GF * g * W * (b0 ** 2 + b1 ** 2) / 4, pd * W * L ** 2 / 8 * 0.6) * 100, Vd = pd * W * (L / 2 + Math.max(b0, b1)), d = esp * 100 - 2.5 - bitPos / 20, b = W * 100;
  const aa = 0.85 * fcd * b * 0.8, disc = d * d - 4 * 0.4 * Md / aa, x = disc > 0 ? (d - Math.sqrt(disc)) / 0.8 : 99, z = d - 0.4 * x;
  const As_nec = Md / (fyd50 * z), As_ef = (nNerv + 4) * AS[String(bitPos)];
  const s1 = secao(esp * 100, 15, (esp * 100 - 9) / 2), nfx = Math.max(1, Math.round(W / 0.15)), As_min = 0.0015 * s1.A * nfx;
  const pq = (g + PSI2 * q) * 0.15 / 100, Ma = pq * (L * 100) ** 2 / 8, Mr = 1.3 * fctm * s1.I / s1.y;
  let Ieq = s1.I;
  if (Ma > Mr) {
    const ae = 210000 / (Ecs * 10), As1 = As_ef / nfx, xii = (-ae * As1 + Math.sqrt((ae * As1) ** 2 + 2 * 15 * ae * As1 * d)) / 15;
    const I2 = 15 * xii ** 3 / 3 + ae * As1 * (d - xii) ** 2; Ieq = Math.min(s1.I, (Mr / Ma) ** 3 * s1.I + (1 - (Mr / Ma) ** 3) * I2);
  }
  const f = 5 * pq * (L * 100) ** 4 / (384 * Ecs * Ieq) * (1 + ALFA_F), flim = L * 100 / 250;
  const Vd1 = Vd / nfx, k = Math.abs(1.6 - d / 100), rho = Math.min(0.02, AS[String(bitPos)] / (3 * d)), VRd = 0.25 * fctd * k * (1.2 + 40 * rho) * 3 * d;
  const lbn = Math.max(0.3 * lb(bitPos), 10 * bitPos, 100), disp = (apoio - 0.025) * 1000 + gancho * 1000;
  return { Md: Md / 100, As_nec, As_ef, As_min, ok_As: As_ef >= Math.max(As_nec, As_min), f, flim, ok_f: f <= flim, Vd: Vd1, VRd, ok_V: Vd1 <= VRd, lb_min: lbn, ancor_disp: disp, ok_anc: disp >= lbn, Mneg: 0, Asn_nec: 0, Asn_ef: 0, ok_neg: true };
}
// comprimento de flambagem (NBR 16055): parede travada nas bordas verticais por paredes perpendiculares (L = distância entre elas)
//   2 bordas travadas: β = 1 / (1 + (H/L)²) se H <= L; β = L / (2H) se H > L · 1 borda: β = 1 / (1 + (H / 3L)²) · nenhuma: β = 1
export const betaParede = (H: number, trav?: { L: number; n: number } | null) => !trav || trav.n === 0 || trav.L <= 0 ? 1
  : trav.n >= 2 ? (H <= trav.L ? 1 / (1 + (H / trav.L) ** 2) : trav.L / (2 * H)) : 1 / (1 + (H / (3 * trav.L)) ** 2);
export function verParede(H: number, esp: number, carga: number, trav?: { L: number; n: number } | null) {
  const beta = Math.max(0.3, betaParede(H, trav)), lam = beta * H * Math.sqrt(12) / esp, Ac = (esp - 0.12 / 0.15 * 0.09) * 100 * 100, Nd = GF * (carga + pp(esp) * H), NRd = 0.85 * fcd * Ac * 0.6;
  return { lam, beta, ok_lam: lam <= 86, Nd, NRd, ok_N: Nd <= NRd };
}
// a: distância dos pontos de içamento até as pontas (0 = içada pelas pontas, painel biapoiado)
export function manuseio(vao: number, esp: number, a = 0) {
  const w = pp(esp) * 1.3 * 0.15 / 100, Lc = vao * 100, ac = a * 100, M = ac > 0 ? Math.max(w * ac ** 2 / 2, w * (Lc - 2 * ac) ** 2 / 8 - w * ac ** 2 / 2) : w * Lc ** 2 / 8, s1 = secao(esp * 100, 15, (esp * 100 - 9) / 2);
  const s = M * s1.y / s1.I * 10, lim = 0.7 * 0.3 * FCJ ** (2 / 3);
  return { sigma: s, lim, ok: s <= lim };
}

// ---------- alças, peso, relação do aço ----------
export const ALCA_CAP = 2 * 0.503 * 25.0 / 4 * 101.97;   // kg por alça (≈ 641 kg)
export const COEF_ICA = 1.3 * 1.155;                      // coef. dinâmico x cabos a 60°
export function pesoPeca(larg: number, compr: number, area: number, furos: { w: number; h: number }[], esp: number, r: Regras) {
  const il = r.isoporLarg ?? 0.12, ia = r.isoporAlt ?? 0.09, ie = r.isoporEspaco ?? 0.03, n = (w: number) => Math.max(0, Math.floor(w / (il + ie) + 1e-6));
  let iso = n(larg) * compr, ab = 0;
  for (const f of furos) { ab += f.w * f.h; iso -= n(f.w) * f.h; }
  const vol = Math.max(0, (area - ab) * esp - iso * il * ia);
  return { kg: vol * (r.densidade ?? 2500), vol, area: area - ab };
}
export function alcas(a: PecaArm, kg: number, laje: boolean): { pts: [number, number, number][]; ntrab: number } {
  const nerv = [...new Set(a.bars.filter(b => b.f === 'VI' && !b.borda).map(b => Math.round(b.x0 * 1000) / 1000))].sort((p, q) => p - q);
  const L = a.L, Hx = a.Hx;
  if (!nerv.length) nerv.push(L / 2);
  if (laje) {
    const Lc = Hx(0), xs = [nerv[Math.min(1, nerv.length - 1)], nerv[Math.max(0, nerv.length - 2)]];
    // peça pesada (parte maciça): 6 ou 8 alças em vez de 4
    const lin = kg * COEF_ICA / 4 <= ALCA_CAP ? 2 : kg * COEF_ICA / 6 <= ALCA_CAP ? 3 : 4;
    const ys = Array.from({ length: lin }, (_, i) => Lc / 5 + (Lc * 3 / 5) * (lin > 1 ? i / (lin - 1) : 0));
    return { pts: ys.flatMap(y => xs.map(x => [x, y, 0] as [number, number, number])), ntrab: lin * 2 };
  }
  // parede alta: tirar da mesa pelas pontas não passa → 4 alças de desforma na face de cima, a 21% da altura de cada ponta
  const Hm = Math.max(Hx(0), Hx(L)), face: [number, number, number][] = [];
  if (!manuseio(Hm, a.esp).ok) {
    // só em concreto: numa nervura ou no pilar fora de porta/janela, o mais perto de 1/4 e 3/4 da largura
    const cands = [...new Set([...nerv, ...a.zon.map(([z0, z1]) => Math.round((z0 + z1) / 2 * 1000) / 1000)])].sort((p, q) => p - q);
    for (const y of [0.21 * Hm, 0.79 * Hm]) {
      const ok = cands.filter(x => !a.ab.some(v => v.x0 - 0.05 < x && x < v.x1 + 0.05 && v.y0 - 0.10 < y && y < v.y1 + 0.10));
      const esq = ok.filter(x => x < L / 2).sort((p, q) => Math.abs(p - L / 4) - Math.abs(q - L / 4))[0], dir = ok.filter(x => x > L / 2).sort((p, q) => Math.abs(p - 3 * L / 4) - Math.abs(q - 3 * L / 4))[0];
      for (const x of [esq ?? Math.min(...ok, L / 4), dir ?? Math.max(...ok, 3 * L / 4)]) face.push([x, y, 0]);
    }
  }
  let por = L >= 1.80 - 1e-6 ? 4 : L >= 1.20 - 1e-6 ? 3 : 2;
  if (kg * COEF_ICA / por > ALCA_CAP) por = 5;
  if (kg * COEF_ICA / por > ALCA_CAP) por = 6;
  const alvo = Array.from({ length: por }, (_, i) => L * (2 * i + 1) / (2 * por));
  const livre = (x: number, base: boolean) => !a.ab.some(v => v.x0 - 0.03 < x && x < v.x1 + 0.03 && (base ? v.y0 < 0.2 : v.y1 > Hx(x) - 0.2));
  const zc = a.zon.map(([z0, z1]) => Math.round((z0 + z1) / 2 * 1000) / 1000), pts: [number, number, number][] = [];
  for (const base of [false, true]) {
    const tudo = [...new Set([...nerv, ...zc])].sort((p, q) => p - q), lv = tudo.filter(x => livre(x, base)), cand = lv.length ? lv : tudo, usados: number[] = [];
    for (const x of alvo) {
      const v = cand.filter(c => !usados.includes(c)).sort((p, q) => Math.abs(p - x) - Math.abs(q - x))[0] ?? x;
      usados.push(v); pts.push([v, base ? 0.03 : Hx(v) - 0.03, base ? -1 : 1]);
    }
  }
  return { pts: [...pts, ...face], ntrab: por };
}
// família da posição (tira a letra minúscula das variantes de comprimento: VIa, VS1b…)
export const fam = (k: string) => k.startsWith('T') ? 'T' : k.startsWith('A') ? 'A' : k.replace(/[a-z]$/, '');
export type Relacao = [string, [number, number][], string?][];   // nome da posição (VI, VSa…) → [(comprimento cm, quantidade)], posição interna (bitola, cor, desenho)
export function relacao(a: PecaArm, nal: number, laje: boolean): Relacao {
  const PD = laje ? POSL : POS, g: Relacao = [];
  for (const k of Object.keys(PD)) {
    const c = new Map<number, number>();
    for (const b of a.bars) if (b.f === k) { const cc = Math.round(comp(b) * 100); c.set(cc, (c.get(cc) ?? 0) + 1); }
    if (c.size) g.push([k, [...c].sort((p, q) => q[0] - p[0])]);
  }
  if (a.T.length) {
    const c = new Map<number, number>();
    for (const t of a.T) { const cc = Math.round((t.i1 - t.i0 - 2 * COB) * 100); c.set(cc, (c.get(cc) ?? 0) + 1); }
    g.push(['T', [...c].sort((p, q) => q[0] - p[0])]);
  }
  g.push(['A', [[Math.round((laje ? 1.20 : 0.90) * 100), nal]]]);
  // nomes para a fábrica: só VI, HI, VS e HS (mais PL, ES, VG, CV na parede, T e A); quando a mesma camada e direção tem mais de um ferro
  // (comprimento ou bitola diferente), leva letra: VIa, VIb… O reforço sob parede é um VI; os três ferros de cima da laje são VS
  const BASE: Record<string, string> = { RI1: 'VI', RI2: 'VI', RF1: 'VI', RF2: 'HI', VS1: 'VS', VS2: 'VS', VS3: 'VS' }, base = (k: string) => BASE[k] ?? k;
  const itens = g.flatMap(([k, L]) => L.map(cq => [k, cq] as [string, [number, number]]));
  const ordem = [...new Set(itens.map(([k]) => base(k)))], out: Relacao = [];
  for (const b of ordem) { const I = itens.filter(([k]) => base(k) === b); I.forEach(([k, cq], i) => out.push([I.length > 1 ? b + 'abcdefghijklmnopqrstuvwxyz'[i] : b, [cq], k])); }
  return out;
}
export const ALCA_KEY = 'ø8,0 CA-25';
// pos: bitola do positivo da laje (L1 e L4) escolhida na verificação; sem ela vale a do padrão (ø6,3)
export const bitDe = (k: string, laje: boolean, tg: string, pos?: number): number | string => fam(k) === 'T' ? tg : fam(k) === 'A' ? ALCA_KEY : laje && pos && fam(k) === 'VI' ? pos : (laje ? POSL : POS)[fam(k)][0];
export const kgmDe = (k: string, laje: boolean, tg: string, pos?: number) => fam(k) === 'T' ? TG_KG[tg] ?? 0.886 : fam(k) === 'A' ? 0.395 : KG[String(bitDe(k, laje, tg, pos))];
export const kgRel = (rel: Relacao, laje: boolean, tg: string, pos?: number) => rel.reduce((s, [k, L, fi]) => s + L.reduce((t, [c, q]) => t + c / 100 * q * kgmDe(fi ?? k, laje, tg, pos), 0), 0);
// positivo da laje: o menor entre ø6,3, ø8,0 e ø10,0 que passa na verificação (flexão, flecha, cortante e ancoragem)
export const BITS_POS = [6.3, 8, 10];
// opções da armação das lajes (aba Regras): bitola do ferro de cima (negativo e bordas) e positivo livre na laje contínua
export const ARM_LAJE = { neg: 8, posLivre: false };
export function usarArmLaje(neg = 8, posLivre = false) {
  ARM_LAJE.neg = neg; ARM_LAJE.posLivre = posLivre; const t = String(neg).replace('.', ',');
  POSL.VS1 = [neg, `Vertical superior: negativo ø${t} nas pontas (L/4) ou corrido sob parede de cima`];
  POSL.VS2 = [neg, `Vertical superior: borda, 2 ø${t} em cada lateral`];
}
// ferro de cima que passa sobre o apoio do meio: negativo ø8 + ø5 corrido em cada nervura + 2 ø8 em cada borda + banzo de cima das treliças
export function asSupLaje(a: PecaArm): number {
  const ai = a.apoiosInt ?? []; if (!ai.length) return 0;
  const sob = (b: Barra) => ai.every(y => Math.min(b.y0, b.y1) <= y + 1e-6 && Math.max(b.y0, b.y1) >= y - 1e-6);
  const bit: Record<string, number> = { VS1: AS[String(POSL.VS1[0])], VS2: AS[String(POSL.VS2[0])], VS3: 0.196 };
  return a.bars.filter(b => bit[b.f] && Math.abs(b.x1 - b.x0) < 1e-6 && sob(b)).reduce((s, b) => s + bit[b.f], 0) + (a.AsTrelSup ?? 0);
}
export function escolherPositivo(a: PecaArm, esp: number, apoio = 0.06, bal: [number, number] = [0, 0]): { bit: number; ok: boolean } {
  const nn = new Set(a.bars.filter(b => b.f === 'VI' && !b.borda).map(b => Math.round(b.x0 * 1000))).size, Lc = a.Hx(0);
  // laje contínua (passa por cima de viga/parede): positivo no mínimo ø8 — segurança se o apoio do meio ceder
  for (const bit of BITS_POS.filter(b => ARM_LAJE.posLivre || !(a.apoiosInt ?? []).length || b >= 8)) { const c = verLaje(Lc, a.L, nn, esp, bit, apoio, bal, a.apoiosInt ?? [], asSupLaje(a), a.AsTrelInf ?? 0); if (c.ok_As && c.ok_f && c.ok_V && c.ok_anc && c.ok_neg) return { bit, ok: true }; }
  return { bit: BITS_POS[BITS_POS.length - 1], ok: false };
}
