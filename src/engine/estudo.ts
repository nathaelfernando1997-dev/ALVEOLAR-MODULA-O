// Estudo do comportamento de cada peça (NBR 6118 / NBR 9062 / NBR 16055):
// lajes — cargas, momento, cortante, deformada, flecha imediata/diferida/total, aproveitamento;
// paredes — carga que desce, esbeltez, compressão; içamento — peso, centro de gravidade, alças, desforma.
import { analisar, type EntradaArm } from './pranchasArm.ts';
import { continuaP, secao, pp, GF, MAT, ALCA_CAP, COEF_ICA, ARM_LAJE, POSL, PASSO_HI, type PecaArm } from './armacao.ts';
import type { Painel } from './model.ts';
import type { PainelLaje } from './lajes.ts';

export interface Linha { nome: string; sol: number; res: number; un: string; ok: boolean; obs?: string; menorMelhor?: boolean }
export interface Carga { tipo: 'dist' | 'conc'; x0: number; x1?: number; F: number; txt: string }
export interface Faixa { txt: string; ok: boolean; larg: number; q: number; Pk: [number, number][]; xs: number[]; Md: number[]; Vd: number[]; R: number[]; linhas: Linha[] }
export interface EstudoLaje {
  kind: 'laje'; codigo: string; pav: string; tipo: string; pecas: string[]; comp: number; larg: number; esp: number; apoios: number[]; bal: [number, number];
  g: number; q: number; cargas: Carga[]; xs: number[]; Md: number[]; Vd: number[]; flecha: number[]; R: number[];
  fi: number; fd: number; ft: number; fq: number; lim: number; limq: number; vaoCrit: number; estadio: 'I' | 'II'; Mserv: number; Mr: number;
  linhas: Linha[]; ic: Icamento; reforcos: { txt: string; ok: boolean }[]; faixas: Faixa[]; ok: boolean;
}
export interface EstudoParede {
  kind: 'parede'; codigo: string; pav: string; tipo: string; pecas: string[]; larg: number; H: number; esp: number; carga: number; cargaTxt: string;
  linhas: Linha[]; ic: Icamento; ok: boolean;
}
export interface Icamento { kg: number; nAlcas: number; porAlca: number; capAlca: number; cg: [number, number]; centro: [number, number]; alcas: [number, number][]; sigma: number; lim: number }
export type Estudo = EstudoLaje | EstudoParede;

const r2 = (v: number) => Math.round(v * 100) / 100;
// NBR 6118: ductilidade (14.6.4.3), abertura de fissuras (17.3.3.2, tab. 13.4) e flecha de elemento que suporta parede (tab. 13.3)
const ES = 21000, ETA1 = 2.25, PSI1 = 0.4, WK_LIM = 0.03, XD_LIM = 0.45;   // kN/cm² · nervurada · residencial · 0,3 mm (CAA II) · fck ≤ 50
const ABAR: Record<string, number> = { '4.2': 0.139, '5': 0.196, '6.3': 0.312, '8': 0.503, '10': 0.785, '12.5': 1.227 };
const xdDe = (As: number, b: number, d: number) => As * MAT.fyd50 / (0.68 * b * MAT.fcd) / d;   // linha neutra (bloco 0,8x · 0,85fcd) / d
function fissura(M: number, Mr: number, As: number, b: number, d: number, phi: number, s: number) {
  // M e Mr em kN.m; As cm²; b, d, s (espaçamento das barras) em cm; phi em mm → wk em cm (estádio II, αe = 15)
  if (M <= Mr || As <= 0) return { wk: 0, sig: 0 };
  const ae = 15, xII = ae * As / b * (-1 + Math.sqrt(1 + 2 * b * d / (ae * As))), III = b * xII ** 3 / 3 + ae * As * (d - xII) ** 2, sig = ae * M * 100 * (d - xII) / III;
  const p = phi / 10, rho = (ABAR[String(phi)] ?? 0.312) / (s * Math.min(2.5 + 7.5 * p, d)), k = p / (12.5 * ETA1) * sig / ES;
  return { wk: Math.min(k * 3 * sig / MAT.fctm, k * (4 / rho + 45)), sig };
}

// flecha da viga contínua (rigidez constante): integra a curvatura e zera nos apoios
function deformada(xs: number[], Ms: number[], EI: number, apoios: number[]): number[] {
  const n = xs.length, th = new Array(n).fill(0), v = new Array(n).fill(0);
  for (let i = 1; i < n; i++) { const dx = xs[i] - xs[i - 1]; th[i] = th[i - 1] + (Ms[i] + Ms[i - 1]) / 2 * dx / EI; v[i] = v[i - 1] + (th[i] + th[i - 1]) / 2 * dx; }
  // v = integral + a + b·x ajustado por mínimos quadrados nos apoios (exato para o M correto)
  const S = apoios.map(a => { let k = 0; while (k < n - 1 && xs[k] < a) k++; return k; });
  const m = S.length, sx = S.reduce((s, k) => s + xs[k], 0), sy = S.reduce((s, k) => s + v[k], 0), sxx = S.reduce((s, k) => s + xs[k] ** 2, 0), sxy = S.reduce((s, k) => s + xs[k] * v[k], 0);
  const b = (m * sxy - sx * sy) / (m * sxx - sx * sx || 1), a = (sy - b * sx) / m;
  return v.map((y, i) => -(y - a - b * xs[i]));   // positivo = para baixo
}

function icamento(a: PecaArm, kg: number, alc: [number, number, number][], ntrab: number, sigma: number, lim: number, laje: boolean, esp: number): Icamento {
  const L = a.L, H = a.Hx(0), centro: [number, number] = [L / 2, H / 2];
  // centro de gravidade com a parte maciça (laje): soma o concreto a mais das faixas sem isopor
  let cg: [number, number] = centro;
  if (laje) {
    const fIso = 0.12 / 0.15 * 0.09, base = kg;   // m³ de isopor por m² de laje
    const z: [number, number, number][] = [];   // [x, y, kg]
    for (const y of a.apoiosInt ?? []) z.push([L / 2, y, 0.20 * L * fIso * 2500]);
    for (const r of a.ref ?? []) { if (r.macico) continue; const A = r.modo === 'longo' ? r.faixa * (r.i1 - r.i0) : r.faixa * Math.min(L, r.i1 - r.i0);
      z.push(r.modo === 'longo' ? [r.pos, (r.i0 + r.i1) / 2, A * fIso * 2500] : [(r.i0 + r.i1) / 2, r.pos, A * fIso * 2500]); }
    const extra = z.reduce((s, [, , w]) => s + w, 0), b0 = base - extra;
    cg = [(b0 * L / 2 + z.reduce((s, [x, , w]) => s + x * w, 0)) / base, (b0 * H / 2 + z.reduce((s, [, y, w]) => s + y * w, 0)) / base];
  }
  void esp;
  return { kg, nAlcas: alc.length, porAlca: kg * COEF_ICA / Math.max(1, ntrab), capAlca: ALCA_CAP, cg, centro, alcas: alc.map(p => [p[0], p[1]]), sigma, lim };
}

export function estudarPecas(E: EntradaArm): Estudo[] {
  const out: Estudo[] = [];
  const { Ecs, fctm } = MAT;
  if (E.pl.length) {
    const A = analisar({ ...E, ps: [] }, true);
    A.tipos.forEach((t, i) => {
      const a = t.a, W = a.L, Lc = a.Hx(0), esp = t.esp, ai = a.apoiosInt ?? [], v = A.ver[i] as any, c = v.c, mh = v.mh;
      const cl = A.cargasDaLaje(t.g[0].pav), g = pp(esp) + cl.rev, q = cl.q, apoios = [0, ...ai, Lc];
      const cargas: Carga[] = [{ tipo: 'dist', x0: 0, x1: Lc, F: (g + q) * W, txt: `peso próprio + piso ${(g).toFixed(2).replace('.', ',')} kN/m² · uso ${q.toFixed(2).replace('.', ',')} kN/m² (× ${W.toFixed(2).replace('.', ',')} m)` }];
      const P: [number, number][] = [];
      // faixas maciças embaixo das paredes de cima: modelo próprio (a parede apoia na faixa)
      const faixas: Faixa[] = (a.ref ?? []).filter(r => r.est).map(r => {
        const e = r.est!, F1 = continuaP(Lc, ai, GF * (e.gF + e.qF), e.Pk.map(([x, F]) => [x, GF * F]));
        const lin: Linha[] = [
          { nome: 'Flexão – aço embaixo da faixa', sol: e.As, res: e.AsT, un: 'cm²', ok: e.As <= e.AsT + 1e-9, obs: `Md = ${r2(F1.Mpos)} kN.m · ${r.n} ø${String(r.bit).replace('.', ',')} + nervuras` },
          ...(ai.length ? [{ nome: 'Flexão – aço em cima da faixa no apoio', sol: e.Asn, res: e.AsnT, un: 'cm²', ok: e.Asn <= e.AsnT + 0.05, obs: `M⁻d = ${r2(F1.Mneg)} kN.m` }] : []),
          { nome: 'Compressão no concreto (Md ≤ 0,25·b·d²·fcd)', sol: Math.max(F1.Mpos, F1.Mneg), res: e.Mlim, un: 'kN.m', ok: Math.max(F1.Mpos, F1.Mneg) <= e.Mlim },
          { nome: 'Cortante da faixa (Vd ≤ VRd + treliças)', sol: F1.V, res: e.VRd, un: 'kN', ok: F1.V <= e.VRd },
          { nome: 'Flecha da faixa ≤ L/250 (com fluência)', sol: e.fl, res: e.flim, un: 'cm', ok: e.fl <= e.flim },
        ];
        { // faixa maciça (retangular fx × h): ductilidade, fissura (combinação frequente) e flecha com parede em cima (L/500 e 1 cm)
          const b = r.faixa * 100, h = esp * 100, d = h - 3.5, Fq = continuaP(Lc, ai, e.gF + PSI1 * e.qF, e.Pk), Mr = 1.5 * 0.7 * MAT.fctm * (b * h * h / 6) / 100;
          const ws = [fissura(Fq.Mpos, Mr, e.AsT, b, d, r.bit, b / Math.max(1, r.n + 1)), ...(ai.length ? [fissura(Fq.Mneg, Mr, e.AsnT, b, d, 10, b / 3)] : [])], wk = Math.max(...ws.map(w => w.wk));
          const lim5 = Math.min(e.flim / 2, 1.0);
          lin.push({ nome: 'Ductilidade da faixa (x/d ≤ 0,45)', sol: xdDe(e.AsT, b, d), res: XD_LIM, un: '', ok: xdDe(e.AsT, b, d) <= XD_LIM },
            { nome: 'Abertura de fissura da faixa (wk ≤ 0,3 mm)', sol: wk * 10, res: WK_LIM * 10, un: 'mm', ok: wk <= WK_LIM, obs: wk ? `estádio II · σs = ${r2(Math.max(...ws.map(w => w.sig)) * 10)} MPa` : 'não fissura (M frequente < Mr)' },
            { nome: 'Flecha com a parede em cima ≤ L/500 e 10 mm', sol: e.fl, res: lim5, un: 'cm', ok: e.fl <= lim5, obs: 'flecha total da faixa (a favor da segurança)' });
        }
        return { txt: r.txt, ok: r.ok, larg: r.faixa, q: r.q, Pk: e.Pk, xs: F1.xs, Md: F1.Ms, Vd: F1.Vs, R: F1.R, linhas: lin };
      });
      const ELU = continuaP(Lc, ai, GF * (g + q) * W, P.map(([x, F]) => [x, GF * F]));
      const SERV = continuaP(Lc, ai, (g + MAT.PSI2 * q) * W, P), SQ = continuaP(Lc, ai, q * W, []);
      // rigidez: nervuras de 15 cm (estádio I; Branson se fissurar)
      const s1 = secao(esp * 100, 15, (esp * 100 - 9) / 2), nfx = Math.max(1, Math.round(W / 0.15)), Ic = s1.I * nfx, Mr = 1.3 * fctm * s1.I / s1.y * nfx / 100;   // kN.m
      const Mserv = Math.max(...SERV.Ms.map(Math.abs));
      let I = Ic, estadio: 'I' | 'II' = 'I';
      if (Mserv > Mr) { estadio = 'II'; const r = (Mr / Mserv) ** 3; I = Math.max(0.3 * Ic, r * Ic + (1 - r) * 0.35 * Ic); }
      const EI = Ecs * 1e4 * I * 1e-8;   // kN.m² (Ecs kN/cm² → kN/m²; I cm⁴ → m⁴)
      const fS = deformada(SERV.xs, SERV.Ms, EI, apoios), fQ = deformada(SQ.xs, SQ.Ms, EI, apoios);
      const imax = fS.reduce((k, v2, j) => v2 > fS[k] ? j : k, 0), xm = SERV.xs[imax];
      const vao = (() => { for (let k = 0; k < apoios.length - 1; k++) if (xm >= apoios[k] && xm <= apoios[k + 1]) return apoios[k + 1] - apoios[k]; return Lc; })();
      const fi = fS[imax] * 100, fd = fi * MAT.ALFA_F, ft = fi + fd, fq = Math.max(...fQ) * 100, lim = vao * 100 / 250, limq = vao * 100 / 350;
      const linhas: Linha[] = [
        { nome: 'Flexão – aço embaixo (As)', sol: c.As_nec, res: c.As_ef, un: 'cm²', ok: c.ok_As, obs: `Md = ${r2(c.Md)} kN.m` },
        ...(ai.length ? [{ nome: 'Flexão – aço em cima no apoio (As⁻)', sol: c.Asn_nec, res: c.Asn_ef, un: 'cm²', ok: c.ok_neg, obs: `M⁻d = ${r2(c.Mneg)} kN.m` }] : []),
        { nome: 'Cortante por nervura (Vd ≤ VRd)', sol: c.Vd, res: c.VRd, un: 'kN', ok: c.ok_V },
        { nome: 'Ancoragem do positivo', sol: c.lb_min / 10, res: c.ancor_disp / 10, un: 'cm', ok: c.ok_anc },
        { nome: 'Flecha total (imediata × (1 + αf)) ≤ L/250', sol: ft, res: lim, un: 'cm', ok: ft <= lim },
        { nome: 'Flecha da sobrecarga ≤ L/350 (vibração)', sol: fq, res: limq, un: 'cm', ok: fq <= limq },
        { nome: 'Desforma / içamento (tração no concreto)', sol: mh.sigma, res: mh.lim, un: 'MPa', ok: mh.ok },
      ];
      { // NBR 6118: ductilidade, fissuração (frequente: g + 0,4 q) e flecha depois da parede pronta (L/500 e 10 mm)
        const h = esp * 100, bit = a.bitPos ?? 6.3, d = h - 2.5 - bit / 20, dn = h - 2.5 - ARM_LAJE.neg / 20, b = W * 100;
        const FR = continuaP(Lc, ai, (g + PSI1 * q) * W, []), Mrk = 1.2 * 0.7 * MAT.fctm * s1.I / s1.y * nfx / 100;
        const wp = fissura(FR.Mpos, Mrk, c.As_ef, b, d, bit, 15), wn = ai.length ? fissura(FR.Mneg, Mrk, c.Asn_ef, b, dn, ARM_LAJE.neg, 15) : { wk: 0, sig: 0 };
        const xdp = xdDe(c.As_ef, b, d), xdn = ai.length ? xdDe(c.Asn_ef, b, dn) : 0;
        const PP = continuaP(Lc, ai, pp(esp) * W, []), fPP = deformada(PP.xs, PP.Ms, EI, apoios), fApos = Math.max(0, fS[imax] * (1 + MAT.ALFA_F) - fPP[imax]) * 100, lim5 = Math.min(vao * 100 / 500, 1.0);
        linhas.splice(linhas.length - 1, 0,
          { nome: 'Ductilidade no positivo (x/d ≤ 0,45)', sol: xdp, res: XD_LIM, un: '', ok: xdp <= XD_LIM },
          ...(ai.length ? [{ nome: 'Ductilidade no negativo (x/d ≤ 0,45)', sol: xdn, res: XD_LIM, un: '', ok: xdn <= XD_LIM }] : []),
          { nome: 'Abertura de fissura (wk ≤ 0,3 mm, CAA II)', sol: Math.max(wp.wk, wn.wk) * 10, res: WK_LIM * 10, un: 'mm', ok: Math.max(wp.wk, wn.wk) <= WK_LIM, obs: wp.wk || wn.wk ? `estádio II · σs = ${r2(Math.max(wp.sig, wn.sig) * 10)} MPa` : `não fissura: M frequente ${r2(Math.max(FR.Mpos, FR.Mneg))} < Mr ${r2(Mrk)} kN.m` },
          { nome: 'Flecha depois da parede pronta ≤ L/500 e 10 mm', sol: fApos, res: lim5, un: 'cm', ok: fApos <= lim5, obs: 'total menos a imediata do peso próprio' });
        // armadura de distribuição (tab. 19.1): ≥ 20% da principal, ≥ 0,9 cm²/m e ≥ 0,5·ρmin da capa
        const hi = a.bars.filter(br0 => br0.f === 'HI').map(br0 => br0.y0).sort((p1, p2) => p1 - p2), sHI = hi.length > 1 ? (hi[hi.length - 1] - hi[0]) / (new Set(hi.map(v => Math.round(v * 100))).size - 1) : PASSO_HI;
        const AsDist = ABAR[String(POSL.HI[0])] / sHI / 100 * 100, AsPrin = c.As_ef / W, req = Math.max(0.9, 0.2 * AsPrin, 0.5 * 0.0015 * 100 * ((esp * 100 - 9) / 2));
        linhas.splice(linhas.length - 1, 0, { nome: 'Armadura de distribuição embaixo (≥ 0,9 cm²/m, ≥ 20% da principal)', sol: req, res: AsDist, un: 'cm²/m', ok: AsDist >= req - 1e-6, obs: `HI ø${String(POSL.HI[0]).replace('.', ',')} c/${Math.round(sHI * 100)} = ${r2(AsDist)} cm²/m` });
      }
      const ic = icamento(a, t.kg, t.alc, t.ntrab, mh.sigma, mh.lim, true, esp);
      linhas.push({ nome: 'Peso por alça (com coef. dinâmico)', sol: ic.porAlca, res: ic.capAlca, un: 'kg', ok: ic.porAlca <= ic.capAlca });
      out.push({ kind: 'laje', codigo: `${A.pref}-${String(i + 1).padStart(2, '0')}`, pav: t.g[0].pav, tipo: `${A.pref}-${String(i + 1).padStart(2, '0')}`, pecas: t.g.map(p => E.codL(p as PainelLaje)),
        comp: Lc, larg: W, esp, apoios: ai, bal: a.bal ?? [0, 0], g, q, cargas, xs: ELU.xs, Md: ELU.Ms, Vd: ELU.Vs, flecha: fS.map(v2 => v2 * 100 * (1 + MAT.ALFA_F)), R: ELU.R,
        fi, fd, ft, fq, lim, limq, vaoCrit: vao, estadio, Mserv, Mr, linhas, ic, reforcos: (a.ref ?? []).filter(r => !r.est).map(r => ({ txt: r.txt, ok: r.ok })), faixas, ok: linhas.every(l => l.ok) && (a.ref ?? []).every(r => r.ok) && faixas.every(f => f.linhas.every(l => l.ok)) });
    });
  }
  if (E.ps.length) {
    const A = analisar({ ...E, pl: E.pl }, false);
    A.tipos.forEach((t, i) => {
      const v = A.ver[i] as any, cp = v.cp, mh = v.mh, H = t.a.Hx(0);
      const linhas: Linha[] = [
        { nome: 'Compressão (Nd ≤ NRd)', sol: cp.Nd, res: cp.NRd, un: 'kN/m', ok: cp.ok_N },
        { nome: `Esbeltez λ ≤ 86 (le = ${r2(cp.beta)}·H)`, sol: cp.lam, res: 86, un: '', ok: cp.ok_lam, obs: v.trav?.n ? `travada em ${v.trav.n} borda(s), L = ${r2(v.trav.L)} m` : 'sem travamento lateral considerado' },
        { nome: 'Desforma / içamento (tração no concreto)', sol: mh.sigma, res: mh.lim, un: 'MPa', ok: mh.ok },
      ];
      const ic = icamento(t.a, t.kg, t.alc, t.ntrab, mh.sigma, mh.lim, false, t.esp);
      linhas.push({ nome: 'Peso por alça (com coef. dinâmico)', sol: ic.porAlca, res: ic.capAlca, un: 'kg', ok: ic.porAlca <= ic.capAlca });
      const pvi = Math.min(...t.g.map(q => A.idxPav.get(q.pav) ?? 0)), acima = E.pavs.length - 1 - pvi;
      out.push({ kind: 'parede', codigo: `${A.pref}-${String(i + 1).padStart(2, '0')}`, pav: t.g[0].pav, tipo: `${A.pref}-${String(i + 1).padStart(2, '0')}`, pecas: t.g.map(p => E.codP(p as Painel)),
        larg: t.a.L, H, esp: t.esp, carga: v.carga, cargaTxt: `lajes de ${E.pavs.length - pvi} pavimento(s) (peso próprio + piso + uso, faixa de influência) + paredes de ${acima} pavimento(s) acima`,
        linhas, ic, ok: linhas.every(l => l.ok) });
    });
  }
  return out;
}
