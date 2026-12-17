// 15. Estudo das peças: clica na peça e vê o comportamento dela (cargas, esforços, deformada, flecha, compressão, içamento)
import { useMemo, useState } from 'react';
import type { EntradaArm } from './engine/pranchasArm.ts';
import type { Estudo, EstudoLaje, EstudoParede, Linha } from './engine/estudo.ts';
import { estudarPecas } from './engine/estudo.ts';

const br = (v: number, d = 2) => (Number.isFinite(v) ? v : 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const aprov = (l: Linha) => l.res > 0 ? l.sol / l.res : 0;
// nome curto da verificação (lista à esquerda)
const curto = (n: string, faixa: boolean) => (faixa ? 'faixa: ' : '') + (/^Peso por alça/.test(n) ? 'alça' : /içamento|Desforma/.test(n) ? 'desforma' : /distribui/.test(n) ? 'distribuição'
  : /Ductilidade/.test(n) ? 'ductilidade' : /fissura/i.test(n) ? 'fissura' : /parede pronta|parede em cima/.test(n) ? 'flecha c/ parede' : /sobrecarga/.test(n) ? 'vibração'
  : /Flecha/.test(n) ? 'flecha' : /Cortante/.test(n) ? 'cortante' : /Ancoragem/.test(n) ? 'ancoragem' : /em cima/.test(n) ? 'aço em cima' : /Compressão no concreto/.test(n) ? 'concreto'
  : /Compressão/.test(n) ? 'compressão' : /Esbeltez/.test(n) ? 'esbeltez' : 'aço embaixo');
// verificação mais apertada; a armadura de distribuição (mínimo da norma) só entra se não passar
const pior = (e: Estudo) => {
  const L = [...e.linhas.map(l => ({ l, fx: false })), ...(e.kind === 'laje' ? e.faixas.flatMap(f => f.linhas.map(l => ({ l, fx: true }))) : [])];
  const cand = L.filter(({ l }) => !/distribui/.test(l.nome) || !l.ok), falha = L.filter(({ l }) => !l.ok);
  const top = (falha.length ? falha : cand).reduce((a, b) => aprov(b.l) > aprov(a.l) ? b : a, (falha.length ? falha : cand)[0] ?? L[0]);
  return { r: top ? aprov(top.l) : 0, nome: top ? curto(top.l.nome, top.fx) : '' };
};
const corAprov = (r: number) => r > 1 ? '#c62828' : r > 0.85 ? '#ef6c00' : r > 0.6 ? '#f9a825' : '#2e7d32';

// gráfico simples: curva y(x) com eixo zero e apoios
function Grafico({ xs, ys, titulo, un, apoios, cor, inverte, L }: { xs: number[]; ys: number[]; titulo: string; un: string; apoios: number[]; cor: string; inverte?: boolean; L: number }) {
  const W = 640, H = 150, m = 34, sx = (x: number) => m + (x / L) * (W - 2 * m);
  const mx = Math.max(1e-9, ...ys.map(Math.abs)), sy = (y: number) => H / 2 + (inverte ? 1 : -1) * (y / mx) * (H / 2 - 22);
  const d = xs.map((x, i) => `${i ? 'L' : 'M'}${sx(x).toFixed(1)},${sy(ys[i]).toFixed(1)}`).join(' ');
  const iMax = ys.reduce((k, v, j) => v > ys[k] ? j : k, 0), iMin = ys.reduce((k, v, j) => v < ys[k] ? j : k, 0);
  return <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', maxWidth: W, background: '#fff', border: '1px solid #e3e6ea', borderRadius: 6 }}>
    <text x={8} y={14} fontSize={11} fontWeight={700} fill="#1f3a5f">{titulo}</text>
    <line x1={sx(0)} y1={H / 2} x2={sx(L)} y2={H / 2} stroke="#888" strokeWidth={1} />
    <path d={`${d} L${sx(xs[xs.length - 1])},${H / 2} L${sx(xs[0])},${H / 2} Z`} fill={cor} fillOpacity={0.15} stroke="none" />
    <path d={d} fill="none" stroke={cor} strokeWidth={1.8} />
    {[0, ...apoios, L].map((a, k) => <path key={k} d={`M${sx(a)},${H / 2 + 2} l-6,10 h12 z`} fill="#1f3a5f" />)}
    {[iMax, iMin].filter((k, j, arr) => arr.indexOf(k) === j && Math.abs(ys[k]) > mx * 0.05).map(k => <text key={k} x={sx(xs[k])} y={sy(ys[k]) + (((inverte ? -1 : 1) * ys[k]) > 0 ? -5 : 13)} fontSize={10.5} textAnchor="middle" fill="#111">{br(ys[k])} {un}</text>)}
  </svg>;
}

function Cargas({ e }: { e: EstudoLaje }) {
  const W = 640, H = 120, m = 34, L = e.comp, sx = (x: number) => m + (x / L) * (W - 2 * m), y0 = 78;
  return <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', maxWidth: W, background: '#fff', border: '1px solid #e3e6ea', borderRadius: 6 }}>
    <text x={8} y={14} fontSize={11} fontWeight={700} fill="#1f3a5f">Modelo e cargas (característicos) — laje {e.apoios.length ? 'contínua' : 'simplesmente apoiada'}, {br(L)} m</text>
    <rect x={sx(0)} y={y0 - 8} width={sx(L) - sx(0)} height={8} fill="#cfd8e3" stroke="#1f3a5f" />
    {[0, ...e.apoios, L].map((a, k) => <path key={k} d={`M${sx(a)},${y0} l-7,12 h14 z`} fill="#1f3a5f" />)}
    {Array.from({ length: 24 }, (_, k) => { const x = sx(L * (k + 0.5) / 24); return <line key={k} x1={x} y1={y0 - 30} x2={x} y2={y0 - 10} stroke="#607d8b" strokeWidth={1} markerEnd="url(#seta)" />; })}
    <line x1={sx(0)} y1={y0 - 30} x2={sx(L)} y2={y0 - 30} stroke="#607d8b" />
    <text x={sx(L / 2)} y={y0 - 34} fontSize={10} textAnchor="middle" fill="#37474f">g + q = {br((e.g + e.q) * e.larg)} kN/m</text>
    {e.cargas.filter(c => c.tipo === 'conc').map((c, k) => <g key={k}><line x1={sx(c.x0)} y1={22} x2={sx(c.x0)} y2={y0 - 10} stroke="#6a1b9a" strokeWidth={2.2} markerEnd="url(#seta2)" /><text x={sx(c.x0) + 4} y={30} fontSize={10} fill="#6a1b9a">{br(c.F, 1)} kN</text></g>)}
    {e.cargas.filter(c => c.tipo === 'dist' && c.x1 != null && c.x0 > 0.001).map((c, k) => <g key={k}><rect x={sx(c.x0)} y={26} width={sx(c.x1!) - sx(c.x0)} height={12} fill="#ce93d8" opacity={0.6} /><text x={sx(c.x0)} y={22} fontSize={10} fill="#6a1b9a">{br(c.F, 1)} kN/m</text></g>)}
    <text x={8} y={H - 6} fontSize={10} fill="#555">Reações de cálculo: {e.R.map(r => br(r, 1) + ' kN').join(' · ')}</text>
    <defs><marker id="seta" markerWidth="6" markerHeight="6" refX="3" refY="5" orient="auto"><path d="M0,0 L6,0 L3,6 z" fill="#607d8b" transform="rotate(-90 3 3)" /></marker>
      <marker id="seta2" markerWidth="7" markerHeight="7" refX="3.5" refY="6" orient="auto"><path d="M0,0 L7,0 L3.5,7 z" fill="#6a1b9a" transform="rotate(-90 3.5 3.5)" /></marker></defs>
  </svg>;
}

function Icamento({ e, L, H }: { e: Estudo; L: number; H: number }) {
  const ic = e.ic, S = 260 / Math.max(L, H), W = L * S + 40, Hh = H * S + 40, X = (x: number) => 20 + x * S, Y = (y: number) => 20 + (H - y) * S;
  return <svg viewBox={`0 0 ${W} ${Hh}`} style={{ width: Math.min(W, 320), background: '#fff', border: '1px solid #e3e6ea', borderRadius: 6 }}>
    <rect x={X(0)} y={Y(H)} width={L * S} height={H * S} fill="#eef2fb" stroke="#1f3a5f" />
    {ic.alcas.map(([x, y], k) => <circle key={k} cx={X(x)} cy={Y(y)} r={4} fill="#2e7d32" />)}
    <g stroke="#999" strokeDasharray="3 2"><line x1={X(ic.centro[0])} y1={Y(0)} x2={X(ic.centro[0])} y2={Y(H)} /><line x1={X(0)} y1={Y(ic.centro[1])} x2={X(L)} y2={Y(ic.centro[1])} /></g>
    <g stroke="#c62828" strokeWidth={2}><line x1={X(ic.cg[0]) - 7} y1={Y(ic.cg[1])} x2={X(ic.cg[0]) + 7} y2={Y(ic.cg[1])} /><line x1={X(ic.cg[0])} y1={Y(ic.cg[1]) - 7} x2={X(ic.cg[0])} y2={Y(ic.cg[1]) + 7} /></g>
  </svg>;
}

function Tabela({ linhas }: { linhas: Linha[] }) {
  return <table className="tabela" style={{ width: '100%', fontSize: 13 }}>
    <thead><tr><th style={{ textAlign: 'left' }}>Verificação</th><th>Solicitante</th><th>Resistente / limite</th><th style={{ width: 170 }}>Aproveitamento</th><th>Situação</th></tr></thead>
    <tbody>{linhas.map((l, k) => { const r = aprov(l); return <tr key={k}>
      <td>{l.nome}{l.obs && <div style={{ fontSize: 11, color: '#666' }}>{l.obs}</div>}</td>
      <td style={{ textAlign: 'center' }}>{br(l.sol, l.un === 'kg' ? 0 : l.un === '' && l.res > 1 ? 0 : 2)} {l.un}</td><td style={{ textAlign: 'center' }}>{br(l.res, l.un === 'kg' ? 0 : l.un === '' && l.res > 1 ? 0 : 2)} {l.un}</td>
      <td><div style={{ background: '#eceff1', borderRadius: 4, height: 12, position: 'relative' }}><div style={{ width: `${Math.min(100, r * 100)}%`, background: corAprov(r), height: 12, borderRadius: 4 }} /></div><small>{br(r * 100, 1)} %</small></td>
      <td style={{ textAlign: 'center', fontWeight: 700, color: l.ok ? '#2e7d32' : '#c62828' }}>{l.ok ? 'OK' : 'NÃO PASSA'}</td></tr>; })}</tbody>
  </table>;
}

function DetalheLaje({ e }: { e: EstudoLaje }) {
  return <>
    <p className="dica">Peças deste tipo: <b>{e.pecas.join(', ')}</b> · {br(e.comp)} × {br(e.larg)} m · h = {br(e.esp * 100, 0)} cm · estádio <b>{e.estadio}</b> (M serviço {br(e.Mserv)} kN.m {e.estadio === 'I' ? '<' : '>'} Mr {br(e.Mr)} kN.m)</p>
    <div className="estudo-graf">
      <Cargas e={e} />
      <Grafico xs={e.xs} ys={e.Md} titulo="Momento fletor de cálculo Md (kN.m) — positivo embaixo" un="kN.m" apoios={e.apoios} cor="#c62828" inverte L={e.comp} />
      <Grafico xs={e.xs} ys={e.Vd} titulo="Cortante de cálculo Vd (kN)" un="kN" apoios={e.apoios} cor="#1565c0" L={e.comp} />
      <Grafico xs={e.xs} ys={e.flecha} titulo={`Deformada — flecha total (quase permanente, com fluência) · máx. ${br(e.ft, 3)} cm ≤ L/250 = ${br(e.lim)} cm`} un="cm" apoios={e.apoios} cor="#2e7d32" inverte L={e.comp} />
    </div>
    <h4>Flechas (NBR 6118, tabela 13.3)</h4>
    <p className="dica">imediata <b>{br(e.fi, 3)}</b> cm · diferida (αf = 1,32) <b>{br(e.fd, 3)}</b> cm · total <b>{br(e.ft, 3)}</b> cm ≤ L/250 = {br(e.lim)} cm (vão {br(e.vaoCrit)} m) · só a sobrecarga {br(e.fq, 3)} cm ≤ L/350 = {br(e.limq)} cm</p>
    <h4>Verificações</h4>
    <Tabela linhas={e.linhas} />
    {e.faixas.map((f, k) => <div key={k} style={{ borderTop: '2px solid #ce93d8', marginTop: 16, paddingTop: 8 }}>
      <h4>Faixa maciça embaixo da parede de cima {k + 1} — {br(f.larg * 100, 0)} cm de largura · parede com {br(f.q, 1)} kN/m (3 pavimentos acima)</h4>
      <p className="dica">{f.txt}. A parede de cima apoia nesta faixa{f.Pk.length <= 2 ? ' pelas pontas (viga-parede)' : ''}; cargas da parede na faixa: {!f.Pk.length ? <b>nenhuma — as pontas da parede de cima caem a menos de 30 cm dos apoios, então o peso dela desce direto nas paredes de baixo (a laje só leva o peso próprio)</b> : f.Pk.length <= 6 ? f.Pk.map(([x, F]) => `${br(F, 1)} kN a ${br(x)} m`).join(' · ') : `${br(f.q, 1)} kN/m distribuída ao longo da parede`}. Reações de cálculo: {f.R.map(r => br(r, 1) + ' kN').join(' · ')}.</p>
      <div className="estudo-graf">
        <Grafico xs={f.xs} ys={f.Md} titulo="Faixa: momento fletor de cálculo Md (kN.m)" un="kN.m" apoios={e.apoios} cor="#6a1b9a" inverte L={e.comp} />
        <Grafico xs={f.xs} ys={f.Vd} titulo="Faixa: cortante de cálculo Vd (kN)" un="kN" apoios={e.apoios} cor="#8e24aa" L={e.comp} />
      </div>
      <Tabela linhas={f.linhas} />
    </div>)}
    {e.reforcos.length > 0 && <><h4>Outras paredes de cima nesta laje</h4><ul>{e.reforcos.map((r, k) => <li key={k} style={{ color: r.ok ? undefined : '#c62828' }}>{r.txt}</li>)}</ul></>}
    <h4>Içamento</h4>
    <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start', flexWrap: 'wrap' }}>
      <Icamento e={e} L={e.larg} H={e.comp} />
      <p className="dica" style={{ maxWidth: 360 }}>Peso <b>{br(e.ic.kg, 0)} kg</b> (com a parte maciça) · {e.ic.nAlcas} alças (verde) · {br(e.ic.porAlca, 0)} kg por alça ≤ {br(e.ic.capAlca, 0)} kg.<br />
        Centro de gravidade (cruz vermelha) a {br(Math.hypot(e.ic.cg[0] - e.ic.centro[0], e.ic.cg[1] - e.ic.centro[1]) * 100, 1)} cm do centro da peça{Math.hypot(e.ic.cg[0] - e.ic.centro[0], e.ic.cg[1] - e.ic.centro[1]) > 0.05 ? ' — içar com balancim ou ajustar o comprimento dos cabos para a peça subir nivelada' : ''}.</p>
    </div>
  </>;
}

function DetalheParede({ e }: { e: EstudoParede }) {
  return <>
    <p className="dica">Peças deste tipo: <b>{e.pecas.join(', ')}</b> · {br(e.larg)} × {br(e.H)} m · e = {br(e.esp * 100, 0)} cm</p>
    <p className="dica">Carga que desce no topo: <b>{br(e.carga, 1)} kN/m</b> (característica) — {e.cargaTxt}.</p>
    <h4>Verificações (NBR 16055)</h4>
    <Tabela linhas={e.linhas} />
    <h4>Içamento</h4>
    <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start', flexWrap: 'wrap' }}>
      <Icamento e={e} L={e.larg} H={e.H} />
      <p className="dica" style={{ maxWidth: 360 }}>Peso <b>{br(e.ic.kg, 0)} kg</b> · {e.ic.nAlcas} alças · {br(e.ic.porAlca, 0)} kg por alça ≤ {br(e.ic.capAlca, 0)} kg.</p>
    </div>
  </>;
}

export function EstudoPecas({ montar, pavs }: { montar: (pav: string) => EntradaArm; pavs: { id: string; nome: string }[] }) {
  const [pav, setPav] = useState(pavs[0]?.id ?? '');
  const [kind, setKind] = useState<'laje' | 'parede'>('laje');
  const [sel, setSel] = useState<string>('');
  const [vp, setVp] = useState(true);
  const lista = useMemo(() => { try { const E = montar(pav); return estudarPecas(vp ? E : { ...E, regras: { ...E.regras, paredeVigaParede: false } }); } catch (e) { console.error(e); return []; } }, [montar, pav, vp]);
  (globalThis as any).__estudo = lista;
  const itens = lista.filter(e => e.kind === kind), atual = itens.find(e => e.codigo === sel) ?? itens[0];
  return <section className="card">
    <h3>Estudo das peças</h3>
    <p className="dica">Comportamento de cada tipo de peça pelo mesmo cálculo da armação (NBR 6118, NBR 9062 e NBR 16055). Clique na peça para ver cargas, esforços, deformada, flechas, compressão e içamento. Na lista: a verificação mais apertada da peça e quanto ela usa do limite (verde até 60%, amarelo até 85%, laranja até 100%). A armadura de distribuição, que é um mínimo da norma, só aparece ali se não passar. Vigas e pilares: em seguida.</p>
    <div className="botoes">
      {pavs.map(p => <button key={p.id} className={pav === p.id ? 'on' : ''} onClick={() => { setPav(p.id); setSel(''); }}>{p.nome}</button>)}
      <span style={{ width: 16 }} />
      <button className={kind === 'laje' ? 'on' : ''} onClick={() => { setKind('laje'); setSel(''); }}>Lajes sobre este pavimento</button>
      <button className={kind === 'parede' ? 'on' : ''} onClick={() => { setKind('parede'); setSel(''); }}>Paredes deste pavimento</button>
    </div>
    {kind === 'laje' && <label style={{ display: 'block', margin: '6px 0' }}><input type="checkbox" checked={vp} onChange={e => setVp(e.target.checked)} /> Parede de cima trabalha como viga-parede (leva o peso para as pontas) — desmarque para ver a laje levando o peso da parede de cima ao longo dela</label>}
    {!itens.length ? <p>Nenhuma peça {kind === 'laje' ? 'de laje' : 'de parede'} neste pavimento.</p> :
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(220px, 280px) 1fr', gap: 16, alignItems: 'start' }}>
      <div style={{ maxHeight: '75vh', overflow: 'auto', border: '1px solid #e3e6ea', borderRadius: 6 }}>
        {itens.map(e => { const pr = pior(e), r = pr.r; return <div key={e.codigo} onClick={() => setSel(e.codigo)} style={{ padding: '6px 10px', cursor: 'pointer', borderBottom: '1px solid #eee', background: atual?.codigo === e.codigo ? '#e3f2fd' : undefined }}>
          <b>{e.codigo}</b> <span style={{ float: 'right', color: corAprov(e.ok ? r : 2), fontWeight: 700, textAlign: 'right' }}>{e.ok ? br(r * 100, 0) + ' %' : 'NÃO PASSA'}<div style={{ fontSize: 11, fontWeight: 400, color: '#555' }}>{pr.nome}</div></span>
          <div style={{ fontSize: 11, color: '#555' }}>{e.pecas.slice(0, 6).join(', ')}{e.pecas.length > 6 ? '…' : ''}</div></div>; })}
      </div>
      <div>{atual && <><h3 style={{ marginTop: 0 }}>{atual.codigo} <small style={{ color: atual.ok ? '#2e7d32' : '#c62828' }}>{atual.ok ? 'todas as verificações passam' : 'tem verificação que não passa'}</small></h3>
        {atual.kind === 'laje' ? <DetalheLaje e={atual} /> : <DetalheParede e={atual} />}</>}</div>
    </div>}
  </section>;
}
