// Modulação de paredes alveolares a partir da planta (DXF).
import { entPrims, entText, insertPrims } from './dxf.ts';
import type { Dxf, Pt, Prim } from './dxf.ts';

// ---------------- configuração ----------------
export interface Regras {
  larguraMax: number;      // 3,50
  fundEspac?: number;
  fundJunta?: number;      // pontos de fundação mais perto que isso viram um bloco só (m): 0,50
  bloco?: { lado: number; alt: number; armLado: number; armAlt: number; barras: number; bitola: number; barra: number; gancho?: number; estaca?: number; estrH?: number; bitH?: number };   // bloco de coroamento (m, mm na bitola)
  estaca?: { furo: number; comp: number; armDiam: number; armComp: number; barras: number; bitLong: number; bitEstr: number; espEstr: number; transpEstr: number; barra: number };   // estaca escavada
  esperaBorda?: number;    // esperas dos painéis na fundação: distância da ponta do painel (m)
  esperaEspac?: number;    // esperas: espaçamento máximo entre elas (m)      // planta de fundação: espaçamento máximo entre pontos ao longo da parede (0 = só cantos, encontros, pontas e colunas)
  emendaNoEncontro?: boolean;   // emenda dos painéis nos encontros de parede (cada parede faz canto com o seu cômodo) — padrão sim
  larguraAlta?: number;    // painel mais alto que alturaAlta: largura máxima menor (3,00); 0 = não limita
  alturaAlta?: number;     // 3,00 (pé-direito acima disso é parede alta)
  larguraExcecao?: number; // painel acima da largura máxima, até esta medida, é fabricado por exceção (só aviso na conferência)
  coluna: number;          // 0,15 entre painéis
  folga: number;           // 0,05 tirado de cada painel
  pilarCantoL?: number;    // canto em L: os dois painéis param a esta distância da face de fora da outra parede (pilar no canto); 0 = não
  boneca: number;          // 0,10 lateral e embaixo
  acrescimoLargura: number;// +0,10 nos recortes
  janelaDesce: number;     // 0,05 (recorte desce e sobe 5 cm)
  acrescimoPorta?: number;  // vão da porta maior em (m) — se vazio, usa acrescimoLargura
  acrescimoJanela?: number; // vão da janela maior em (m) — se vazio, usa acrescimoLargura
  bonecaFica?: boolean;     // a boneca da ponta NÃO é retirada na obra: o recorte já sai da fábrica com o vão todo
  espMin: number; espMax: number; // espessura de parede reconhecida (m)
  minParede: number;       // trecho mínimo para virar painel
  naoFabricar: number;     // abaixo disso marca "n fabricar"
  pinarAuto: boolean;      // no T, pinar a parede que chega e deixar a contínua sem emenda quando couber num painel
  lajeComp: number;        // comprimento máximo do painel de laje (vão)
  lajeLarg: number;        // largura máxima do painel de laje
  lajeApoio: number;       // quanto a laje entra em cima de cada parede de apoio
  lajeApoioBorda?: number; // apoio onde só uma laje apoia na parede (borda)
  lajeFolga?: number;      // folga entre um painel de laje e o vizinho (encaixe)
  lajeEsp: number;         // espessura da laje (para conferir com os cortes)
  platibanda?: number;     // altura da platibanda acima da laje de cobertura (parede de área descoberta sobe até ela)
  vigaAltura: number;      // altura da viga (rebaixo nas paredes embaixo dela)
  vigaLargura: number;     // largura da viga
  vigaApoio: number;       // quanto a viga entra em cima da parede de apoio
  // alvéolos de isopor (paredes e lajes), para o quantitativo de concreto
  isoporLarg?: number;     // 0,12
  isoporAlt?: number;      // 0,09
  isoporComp?: number;     // comprimento da barra de isopor: 4,00
  isoporEspaco?: number;   // concreto entre um isopor e o outro: 0,03
  capeamento?: number;     // concreto em cima e embaixo do isopor: 0,025
  perda?: number;          // % de perda no isopor e no concreto: 10
  // orçamento: valores por m²; área construída em branco = área das lajes; valor global em branco = calculado
  orcParede?: number; orcLaje?: number; orcCinza?: number; orcAreaCinza?: number; orcValor1?: number; orcValor2?: number;
  orcCliente?: string; orcObra?: string; orcValidade?: number; orcInicio?: string; orcPrazos?: string; orcPagamento?: string;
  orcEspParede?: number; orcEspLaje?: number;
  escadaAuto?: boolean;    // reconhece a escada desenhada (degraus) e abre o vão na laje (padrão: sim)
  juntaEncontro?: number;  // junta entre o painel que para no encontro e o painel da parede que cruza: 0,04 de cada lado (14 + 4 + 4 = 22 cm)
  espacoMax?: number;      // espaço máximo entre dois painéis alinhados (cálculo novo): 0,17
  motorFixo?: boolean;     // o usuário desligou o cálculo novo neste projeto (senão todo projeto abre no cálculo atual)
  paredeDominante?: boolean;  // parede com linha de detalhe junto (soleira, bancada): vale a espessura da maior parte (projetos novos; os antigos ligam na aba Regras)
  motor?: number;          // versão do cálculo: projetos salvos antes (sem o campo) continuam com o cálculo antigo (1)
  vigaPisoAbaixo?: number; // viga da linha de piso: quanto fica abaixo da laje (o resto passa pela laje e sobe)
  vaoViga: number;         // vão sem parede a partir do qual a viga é obrigatória
  beiral: number;          // balanço de laje permitido sem viga
  paredeVigaParede?: boolean; // parede de cima ao longo da laje trabalha como viga-parede: o peso desce nas duas pontas da parede (decisão do RT)
  // cargas que descem dos pavimentos de cima (NBR 6120): usadas na carga das paredes e na parede de cima apoiada na laje
  lajeNegBit?: number;     // bitola do ferro de cima da laje (negativo e bordas): 8 (padrão) ou 6,3
  lajePosLivre?: boolean;  // laje contínua: positivo pelo cálculo (pode ser ø6,3); padrão = mínimo ø8 (reserva se o apoio do meio falhar)
  revPiso?: number;        // piso + contrapiso + forro das lajes (kN/m²): 1,0
  revParede?: number;      // revestimento das paredes, somando as 2 faces (massa, cerâmica) (kN/m² de parede): 0
  cobertura?: number;      // a última laje é cobertura: telhado + impermeabilização em cima dela (kN/m²); 0 = piso comum
  qCobertura?: number;     // sobrecarga da cobertura sem acesso, só manutenção (kN/m²): 1,0
  trelicaSobreVao?: boolean; // parede de cima sobre vão livre (sem parede embaixo): reforço com treliça na laje, não viga
  // produção e montagem
  densidade?: number;      // peso do concreto (kg/m³): 2500
  cargaMax?: number;       // carga máxima por carreta (kg): 35000
  carretaComp?: number;    // comprimento útil da carroceria (m): 12,40
  carretaLarg?: number;    // largura da carroceria (m): 2,80
  carretaLargMax?: number; // largura máxima com excesso lateral (m): 3,20
  pilhaAlt?: number;       // altura máxima da pilha de peças deitadas (m): 1,50
  cargaModo?: 'auto' | 'montagem' | 'tamanho'; // plano de carga: auto = carreta cheia, na ordem da montagem quando dá
  escoraMax?: number;      // distância máxima entre linhas de escora da laje (m): 1,50
  trelicaBarra?: number;   // comprimento da barra de treliça comprada (m): 12
  mesas?: number;          // mesas de produção na fábrica: 4
  mesaComp?: number;       // comprimento útil da mesa (m): 12
  mesaLarg?: number;       // largura útil da mesa (m): 3,20
}
// regras de um projeto salvo: completa com as atuais e abre sempre no cálculo atual,
// a não ser que o usuário tenha desligado o cálculo novo nele
export function regrasDoSalvo(s?: Partial<Regras>): Regras {
  const r = { ...REGRAS_PADRAO, ...s };
  if (s && s.larguraAlta === undefined) r.larguraAlta = 0;   // projeto salvo antes da regra: não muda sozinho (liga na aba Regras)
  if (s?.isoporComp === 3) r.isoporComp = REGRAS_PADRAO.isoporComp;   // 3 m era o padrão antigo (antes da medida informada)
  // painel de laje: o padrão antigo era 3,00 x 5,00; a regra da Alveolar é no máximo 2,50 x 4,00
  if (s?.lajeComp === 5) r.lajeComp = REGRAS_PADRAO.lajeComp;
  if (s?.lajeLarg === 3) r.lajeLarg = REGRAS_PADRAO.lajeLarg;
  if (s?.cargaMax === 12000) r.cargaMax = REGRAS_PADRAO.cargaMax;
  if (s?.carretaLarg === 2.6) r.carretaLarg = REGRAS_PADRAO.carretaLarg;   // 2,60 foi o padrão por pouco tempo   // 12 t (caminhão) foi o padrão por pouco tempo; a carga é por carreta de 35 t
  // projeto salvo antes da leitura nova das paredes continua igual (as paredes dele não mudam sozinhas)
  return { ...r, motor: s?.motorFixo ? (s.motor ?? 1) : REGRAS_PADRAO.motor, paredeDominante: s ? !!s.paredeDominante : true };
}

// largura máxima do painel pela altura: parede mais alta que o pé-direito comum (3,00) tem limite menor
// encontro: o painel da parede que cruza (isopor + 2 capas = 14 cm) + junta de 4 cm de cada lado = 22 cm entre os painéis que param ali
export const meiaEncontro = (r: Regras) => ((r.isoporAlt ?? 0.09) + 2 * (r.capeamento ?? 0.025)) / 2 + (r.juntaEncontro ?? 0.04);
export const larguraMaxDe = (r: Regras, H: number) => r.larguraAlta && H > (r.alturaAlta ?? 3) + 1e-6 ? Math.min(r.larguraMax, r.larguraAlta) : r.larguraMax;

export const REGRAS_PADRAO: Regras = {
  larguraMax: 3.5, larguraAlta: 3.0, alturaAlta: 3.0, coluna: 0.15, folga: 0.05, boneca: 0.10, acrescimoLargura: 0.10, janelaDesce: 0.05,
  espMin: 0.12, espMax: 0.27, minParede: 0.12, naoFabricar: 0.25,
  pinarAuto: false, lajeComp: 4.0, lajeLarg: 2.5, lajeApoio: 0.06, lajeApoioBorda: 0.10, lajeFolga: 0.02, lajeEsp: 0.15, platibanda: 0.40,
  vigaAltura: 0.30, vigaLargura: 0.15, vigaApoio: 0.20, vigaPisoAbaixo: 0.45, motor: 2, paredeDominante: true, espacoMax: 0.17, isoporLarg: 0.12, isoporAlt: 0.09, isoporComp: 4.0, isoporEspaco: 0.03, capeamento: 0.025, perda: 10, vaoViga: 5.0, beiral: 1.0,
  densidade: 2500, cargaMax: 35000, carretaComp: 12.4, carretaLarg: 2.8, carretaLargMax: 3.2, pilhaAlt: 1.5, escoraMax: 1.5, trelicaBarra: 12, mesas: 4, mesaComp: 12, mesaLarg: 3.2,
};

export interface Esquadria { tag: string; larg: number; alt: number; peit: number }  // metros
export interface Box { x0: number; x1: number; y0: number; y1: number }
export interface Pavimento {
  id: string; nome: string; box: Box; altura: number; ativo: boolean; corte?: boolean;
  baseAcima?: number;   // só no cálculo: pé da parede acima do piso acabado (base de canaleta) — altura já descontada, portas e janelas descem junto
  // encaixe manual sobre a planta de baixo: canto esquerdo-inferior desta planta a (x, y) m do canto da de baixo
  // (planta de cima menor que a de baixo, recuada: o encaixe automático encosta numa fachada)
  encaixe?: { x: number; y: number };
}

// ---------------- leitura da planta ----------------
export interface Leitura {
  regioes: Box[];                 // agrupamentos de paredes (plantas, cortes, fachadas…)
  tags: { text: string; x: number; y: number }[];
  quadro: Esquadria[];
  textos: { text: string; x: number; y: number; h: number }[];
  prims: Prim[];                  // geometria toda (para desenhar)
  paredes: Prim[];                // geometria da camada de parede
  linhas: LinhaProjeto[];         // "LINHA DE PISO" (viga de apoio) e projeções de laje/beiral
}
export interface LinhaProjeto { tipo: 'piso' | 'proj'; o: 'H' | 'V'; c: number; a: number; b: number; texto: string }

// P01, J1 e também com letras do tipo: PM1 (madeira), PA1 (alumínio), PV1 (vidro), PT1 (portão), PP (pivotante)
const TAG_RE = /^(?:[PJ][A-Z]{0,2}\s?-?\d{1,2}[A-Z]?|PP)$/i;
const normTag = (t: string) => t.toUpperCase().replace(/[\s-]/g, '');

// camada das paredes: pelo nome (PAREDE, ALVENARIA, WALL, ALV); entre várias, a com mais linhas em pares paralelos
// com distância de parede (8 a 35 cm). Sem nenhuma com nome, a com mais pares (tirando cotas, móveis, esquadrias…)
export function camadaDasParedes(d: Dxf): string {
  const nomeado = (l: string) => /parede|wall|alven|(^|[^a-z])alv([^a-z]|$)/i.test(l);
  const por = new Map<string, { o: 'H' | 'V'; c: number; a: number; b: number }[]>();
  for (const e of d.ents) {
    if (e.type !== 'LINE' && e.type !== 'LWPOLYLINE') continue;
    const L = por.get(e.layer) || []; if (L.length > 6000) continue;
    for (const p of entPrims(e)) for (let i = 0; i < p.pts.length - 1; i++) {
      const [x1, y1] = p.pts[i], [x2, y2] = p.pts[i + 1];
      if (Math.abs(y1 - y2) < 0.005 && Math.abs(x1 - x2) > 0.3) L.push({ o: 'H', c: y1, a: Math.min(x1, x2), b: Math.max(x1, x2) });
      else if (Math.abs(x1 - x2) < 0.005 && Math.abs(y1 - y2) > 0.3) L.push({ o: 'V', c: x1, a: Math.min(y1, y2), b: Math.max(y1, y2) });
    }
    por.set(e.layer, L);
  }
  // camada com nome de parede: a de nome com mais pares (o nome manda; os pares só escolhem entre várias com nome)
  const comNome = d.layers.filter(nomeado);
  let melhor = '', nota = 0;
  for (const [lay, L] of por) {
    if (comNome.length ? !nomeado(lay) : /^(0|defpoints)$|mob|esquad|cota|dim|text|hach|hatch|layout|porta|janela|piso|forro|eletr|hidr|pdf|lote|rua|quadra/i.test(lay)) continue;
    const ord = [...L].sort((p, q) => p.o.localeCompare(q.o) || p.c - q.c);
    let n = 0;
    for (let i = 0; i < ord.length; i++) for (let j = i + 1; j < ord.length && ord[j].o === ord[i].o && ord[j].c - ord[i].c <= 0.35; j++)
      if (ord[j].c - ord[i].c >= 0.08 && Math.min(ord[i].b, ord[j].b) - Math.max(ord[i].a, ord[j].a) > 0.3) { n++; break; }
    if (n > nota) { nota = n; melhor = lay; }
  }
  return melhor || comNome[0] || 'PAREDE';
}

export function ler(d: Dxf, camadaParede: string): Leitura {
  const prims: Prim[] = [];
  for (const e of d.ents) prims.push(...entPrims(e));
  const paredes = d.ents.filter(e => e.layer === camadaParede).flatMap(entPrims);
  const textos = d.ents.map(entText).filter((t): t is NonNullable<typeof t> => !!t && !!t.text);
  const tags: Leitura['tags'] = [];
  for (const ins of d.inserts) for (const a of ins.attribs) if (TAG_RE.test(a.text.trim())) tags.push({ text: normTag(a.text.trim()), x: ins.x, y: ins.y });
  // pedaços de parede agrupados; os pequenos (sobra entre portas largas, pé-direito duplo, planta aberta) ainda podem juntar numa planta
  const regioes = agrupar(paredes).filter(g => g.comp >= 2);
  const dentro = (x: number, y: number) => regioes.some(b => x > b.x0 - 0.3 && x < b.x1 + 0.3 && y > b.y0 - 0.3 && y < b.y1 + 0.3);
  for (const t of textos) if (TAG_RE.test(t.text) && dentro(t.x, t.y)) tags.push({ text: normTag(t.text), x: t.x, y: t.y });
  // planta partida em pedaços (vão de porta sem linha de parede): pedaços encostados que têm etiquetas de porta/janela
  // são a mesma planta — junta (pedaço sem etiqueta só se a caixa encosta; cortes e fachadas encostados não têm etiquetas e ficam separados)
  const comTag = (b: Box) => tags.some(t => t.x > b.x0 - 0.3 && t.x < b.x1 + 0.3 && t.y > b.y0 - 0.3 && t.y < b.y1 + 0.3);
  for (let mudou = true; mudou;) {
    mudou = false;
    for (let i = 0; i < regioes.length && !mudou; i++) for (let j = i + 1; j < regioes.length; j++) {
      const A = regioes[i], B = regioes[j];
      const dx = Math.max(0, Math.max(A.x0, B.x0) - Math.min(A.x1, B.x1)), dy = Math.max(0, Math.max(A.y0, B.y0) - Math.min(A.y1, B.y1));
      const d = Math.hypot(dx, dy), ta = comTag(A), tb = comTag(B);
      // pedaço pequeno (não é desenho sozinho) alinhado com outro a até 3 m: é parte da mesma planta (vão grande, sala integrada)
      const ox = Math.min(A.x1, B.x1) - Math.max(A.x0, B.x0), oy = Math.min(A.y1, B.y1) - Math.max(A.y0, B.y0);
      const alinhado = ox >= 0.6 * Math.min(A.x1 - A.x0, B.x1 - B.x0) || oy >= 0.6 * Math.min(A.y1 - A.y0, B.y1 - B.y0);
      const pedaco = (!grande(A) || !grande(B)) && d <= 3 && alinhado && (ta || tb);
      if ((d <= 1.6 && ta && tb) || (d === 0 && (ta || tb)) || pedaco) {
        regioes[i] = { x0: Math.min(A.x0, B.x0), x1: Math.max(A.x1, B.x1), y0: Math.min(A.y0, B.y0), y1: Math.max(A.y1, B.y1), comp: A.comp + B.comp };
        regioes.splice(j, 1); mudou = true; break;
      }
    }
  }
  for (let i = regioes.length - 1; i >= 0; i--) if (!grande(regioes[i])) regioes.splice(i, 1);
  // etiquetas de novo, agora com a planta inteira (a de uma janela no vão entre dois pedaços fica dentro)
  for (const t of textos) if (TAG_RE.test(t.text) && dentro(t.x, t.y) && !tags.some(g => g.x === t.x && g.y === t.y)) tags.push({ text: normTag(t.text), x: t.x, y: t.y });
  const quadro = lerQuadro(textos, regioes);
  const Q = new Map(quadro.map(q => [q.tag, q]));
  // blocos de porta dinâmicos trazem várias folhas (arcos); fica só a do tamanho da porta
  for (const ins of d.inserts) {
    const pr = insertPrims(d, ins);
    const arcs = pr.filter(p => p.kind === 'arc') as Extract<Prim, { kind: 'arc' }>[];
    if (arcs.length < 3) { prims.push(...pr); continue; }
    const tg = tags.reduce<{ t: Leitura['tags'][number] | null; d: number }>((m, t) => { const dd = Math.hypot(t.x - ins.x, t.y - ins.y); return dd < m.d ? { t, d: dd } : m; }, { t: null, d: 1.2 }).t;
    const q = tg ? Q.get(tg.text) : undefined;
    const alvo = q ? (q.larg > 1.2 ? q.larg / 2 : q.larg) - 0.01 : 0.79;
    const rr = arcs.reduce((m, a) => Math.abs(a.r - alvo) < Math.abs(m - alvo) ? a.r : m, arcs[0].r);
    const sel = arcs.filter(a => Math.abs(a.r - rr) < 0.02);
    prims.push(...sel);
    for (const p of pr) {
      if (p.kind !== 'line') continue;
      const comp = p.pts.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p.pts[i][0], q[1] - p.pts[i][1]), 0);
      const doCentro = sel.some(a => [p.pts[0], p.pts[p.pts.length - 1]].some(q => Math.hypot(q[0] - a.c[0], q[1] - a.c[1]) < 0.03));
      if (comp < 0.2 || (doCentro && Math.abs(comp - rr) < 0.06)) prims.push(p);
    }
  }
  return { regioes, tags, quadro, textos, prims, paredes, linhas: linhasDoProjeto(d, camadaParede, textos) };
}

// linhas indicadas por texto no projeto: "LINHA DE PISO" vira viga de apoio da laje;
// "PROJ. LAJE / COBERTURA / BEIRAL" marca até onde a laje vai (beiral)
function linhasDoProjeto(d: Dxf, camadaParede: string, textos: Leitura['textos']): LinhaProjeto[] {
  const segs: { o: 'H' | 'V'; c: number; a: number; b: number; layer: string }[] = [];
  for (const e of d.ents) {
    if (e.layer === camadaParede) continue;
    for (const p of entPrims(e)) {
      if (p.kind !== 'line') continue;
      for (let i = 0; i < p.pts.length - 1; i++) {
        const [u, w] = [p.pts[i], p.pts[i + 1]];
        if (Math.abs(u[1] - w[1]) < 0.01 && Math.abs(u[0] - w[0]) > 0.3) segs.push({ o: 'H', c: u[1], a: Math.min(u[0], w[0]), b: Math.max(u[0], w[0]), layer: e.layer });
        else if (Math.abs(u[0] - w[0]) < 0.01 && Math.abs(u[1] - w[1]) > 0.3) segs.push({ o: 'V', c: u[0], a: Math.min(u[1], w[1]), b: Math.max(u[1], w[1]), layer: e.layer });
      }
    }
  }
  const out: LinhaProjeto[] = [];
  for (const t of textos) {
    const tx = t.text.toUpperCase().replace(/\s+/g, ' ');
    const tipo = /LINHA DE PISO/.test(tx) ? 'piso' : (/PROJ/.test(tx) && /LAJE|COBERT|BEIRAL|MARQUISE/.test(tx)) || /^BEIRAL/.test(tx) ? 'proj' : null;
    if (!tipo) continue;
    let m: (typeof segs)[number] | null = null, md = 0.4;
    for (const g of segs) {
      const [al, pd] = g.o === 'H' ? [t.x, t.y - g.c] : [t.y, t.x - g.c];
      if (al < g.a - 0.6 || al > g.b + 0.6 || g.b - g.a < 0.8) continue;
      if (Math.abs(pd) < md) { md = Math.abs(pd); m = g; }
    }
    if (!m) continue;
    // segue a linha inteira: pedaços da mesma camada ligados pelas pontas (contorno da projeção, com as quinas)
    const pontas = (g: (typeof segs)[number]): Pt[] => g.o === 'H' ? [[g.a, g.c], [g.b, g.c]] : [[g.c, g.a], [g.c, g.b]];
    const cadeia = [m], fila = [m];
    const raio = tipo === 'proj' ? 0.05 : 0;   // a linha de piso fica só no alinhamento
    while (fila.length) {
      const g = fila.pop()!;
      // ponta de um encostando no outro (quina); outra camada só se for linha longa (o contorno às vezes muda de camada)
      const sobre = (p: Pt, h: (typeof segs)[number]) => h.o === 'H' ? Math.abs(p[1] - h.c) < raio && p[0] >= h.a - raio && p[0] <= h.b + raio : Math.abs(p[0] - h.c) < raio && p[1] >= h.a - raio && p[1] <= h.b + raio;
      for (const h of segs) {
        if (cadeia.includes(h) || (h.layer !== g.layer && h.b - h.a < 3)) continue;
        const liga = (raio > 0 && (pontas(g).some(p => sobre(p, h)) || pontas(h).some(p => sobre(p, g)))) ||
          (h.layer === g.layer && h.o === g.o && Math.abs(h.c - g.c) < 0.01 && h.a <= g.b + 0.05 && h.b >= g.a - 0.05);
        if (liga) { cadeia.push(h); fila.push(h); }
      }
    }
    // junta os pedaços alinhados
    for (const g of cadeia) {
      const ig = out.find(l => l.tipo === tipo && l.o === g.o && Math.abs(l.c - g.c) < 0.02 && l.a <= g.b + 0.05 && l.b >= g.a - 0.05);
      if (ig) { ig.a = Math.min(ig.a, g.a); ig.b = Math.max(ig.b, g.b); } else out.push({ tipo, o: g.o, c: g.c, a: g.a, b: g.b, texto: t.text });
    }
  }
  return out;
}

// região que é um desenho sozinho (planta/corte): bastante parede e mais de 3 m nos dois sentidos
const grande = (g: Box & { comp: number }) => g.comp > 15 && g.x1 - g.x0 > 3 && g.y1 - g.y0 > 3;
// agrupa as linhas de parede em regiões (cada planta/corte vira uma região), com o comprimento de parede de cada uma
function agrupar(ps: Prim[]): (Box & { comp: number })[] {
  const bx = ps.map(p => { const xs = p.pts.map(q => q[0]), ys = p.pts.map(q => q[1]); return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; });
  const par = bx.map((_, i) => i);
  const f = (i: number): number => (par[i] === i ? i : (par[i] = f(par[i])));
  const gap = 0.6;
  const ord = bx.map((b, i) => i).sort((a, b) => bx[a].x0 - bx[b].x0);
  for (let a = 0; a < ord.length; a++) {
    const A = bx[ord[a]];
    for (let b = a + 1; b < ord.length; b++) {
      const B = bx[ord[b]];
      if (B.x0 > A.x1 + gap) break;
      if (B.y0 <= A.y1 + gap && A.y0 <= B.y1 + gap) par[f(ord[a])] = f(ord[b]);
    }
  }
  const grupos = new Map<number, Box & { comp: number }>();
  bx.forEach((b, i) => {
    const r = f(i); const len = Math.hypot(b.x1 - b.x0, b.y1 - b.y0);
    const g = grupos.get(r);
    if (!g) grupos.set(r, { ...b, comp: len });
    else { g.x0 = Math.min(g.x0, b.x0); g.x1 = Math.max(g.x1, b.x1); g.y0 = Math.min(g.y0, b.y0); g.y1 = Math.max(g.y1, b.y1); g.comp += len; }
  });
  const gs = [...grupos.values()];
  return gs.sort((a, b) => a.x0 - b.x0);
}

// quadro de aberturas: "P01 … 150 CM … 365 CM" / "J01 … 80 CM 70 CM 160 CM"
function lerQuadro(textos: Leitura['textos'], regioes: Box[]): Esquadria[] {
  const dentro = (x: number, y: number) => regioes.some(b => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1);
  const out = new Map<string, Esquadria>();
  for (const t of textos) {
    if (!TAG_RE.test(t.text) || dentro(t.x, t.y)) continue;
    const linha = textos.filter(o => o !== t && Math.abs(o.y - t.y) < Math.max(0.06, t.h * 0.6) && o.x > t.x && o.x < t.x + 15 && /\d+([.,]\d+)?\s*CM/i.test(o.text))
      .sort((a, b) => a.x - b.x).map(o => parseFloat(o.text.replace(',', '.')) / 100);
    if (linha.length < 2) continue;
    const tag = normTag(t.text);
    out.set(tag, { tag, larg: linha[0], alt: linha[1], peit: tag.startsWith('J') ? (linha[2] ?? 1.1) : 0 });
  }
  return [...out.values()].sort((a, b) => a.tag.localeCompare(b.tag));
}

// ---------------- paredes ----------------
type Face = { c: number; a: number; b: number; k?: number };   // k = inclinação (linha quase reta, terreno torto)
type Eixo = { c: number; ps: [number, number][]; esp: number; cid?: number; real?: { c: number; esp: number } };   // real = eixo e espessura certos (sem a linha de detalhe), usados pela laje   // cid = posição antiga do eixo, só para o código (id) da parede

function faces(ps: Prim[], box: Box) {
  const H: Face[] = [], V: Face[] = [];
  const inn = (p: Pt) => p[0] > box.x0 - 0.05 && p[0] < box.x1 + 0.05 && p[1] > box.y0 - 0.05 && p[1] < box.y1 + 0.05;
  for (const p of ps) {
    if (p.kind !== 'line') continue;
    for (let i = 0; i < p.pts.length - 1; i++) {
      const [a, b] = [p.pts[i], p.pts[i + 1]];
      if (!inn(a) || !inn(b)) continue;
      const dx = b[0] - a[0], dy = b[1] - a[1];
      if (Math.hypot(dx, dy) < 0.03) continue;
      if (Math.abs(dy) <= 0.05 * Math.abs(dx)) H.push({ c: (a[1] + b[1]) / 2, a: Math.min(a[0], b[0]), b: Math.max(a[0], b[0]), k: Math.abs(dy / dx) >= 0.004 ? dy / dx : 0 });
      else if (Math.abs(dx) <= 0.05 * Math.abs(dy)) V.push({ c: (a[0] + b[0]) / 2, a: Math.min(a[1], b[1]), b: Math.max(a[1], b[1]), k: Math.abs(dx / dy) >= 0.004 ? dx / dy : 0 });
    }
  }
  const junta = (F: Face[]) => {
    F.sort((p, q) => p.c - q.c || p.a - q.a);
    const out: Face[] = [];
    for (const f of F) {
      const m = out.find(o => Math.abs(o.c - f.c) < 0.012 && f.a <= o.b + 0.04 && o.a <= f.b + 0.04);
      if (m) { m.a = Math.min(m.a, f.a); m.b = Math.max(m.b, f.b); } else out.push({ ...f });
    }
    return out;
  };
  return { H: junta(H), V: junta(V) };
}

function eixos(F: Face[], r: Regras): Eixo[] {
  const pedacos: (Face & { d: number })[] = [];
  for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) {
    const d = Math.abs(F[i].c - F[j].c);
    if (d < r.espMin || d > r.espMax) continue;
    const lo = Math.max(F[i].a, F[j].a), hi = Math.min(F[i].b, F[j].b);
    // parede grossa (> 22 cm) só com trecho longo: evita juntar linhas de detalhe com a face externa
    if (hi - lo > 0.03 && (d <= 0.22 || hi - lo >= 0.3)) pedacos.push({ c: (F[i].c + F[j].c) / 2, a: lo, b: hi, d, k: ((F[i].k ?? 0) + (F[j].k ?? 0)) / 2 });
  }
  pedacos.sort((p, q) => p.c - q.c);
  const grupos: { cs: number[]; ps: [number, number][]; ds: number[]; ks: number[] }[] = [];
  for (const p of pedacos) {
    const g = grupos.find(g => Math.abs(g.cs.reduce((s, v) => s + v, 0) / g.cs.length - p.c) < 0.07);
    if (g) { g.cs.push(p.c); g.ps.push([p.a, p.b]); g.ds.push(p.d); g.ks.push(p.k ?? 0); } else grupos.push({ cs: [p.c], ps: [[p.a, p.b]], ds: [p.d], ks: [p.k ?? 0] });
  }
  // parede inclinada (terreno torto): os pedaços entre as janelas ficam com eixos diferentes;
  // junta os que estão na mesma reta (mesma inclinação, um no prolongamento do outro)
  const med = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
  const meio = (g: (typeof grupos)[number]) => { const as = g.ps.map(p => (p[0] + p[1]) / 2); return med(as); };
  for (let mudou = (r.motor ?? 1) >= 2; mudou;) {
    mudou = false;
    for (const g of grupos) for (const h of grupos) {
      if (g === h || !g.cs.length || !h.cs.length) continue;
      const k = med(g.ks);
      if (Math.abs(k) < 0.004 || Math.abs(med(h.ks) - k) > 0.006 || Math.abs(med(g.ds) - med(h.ds)) > 0.04) continue;
      const [ga, gb] = [Math.min(...g.ps.map(p => p[0])), Math.max(...g.ps.map(p => p[1]))], [ha, hb] = [Math.min(...h.ps.map(p => p[0])), Math.max(...h.ps.map(p => p[1]))];
      const vao = Math.max(ha - gb, ga - hb);
      if (vao < -0.05 || vao > 3) continue;
      if (Math.abs(med(g.cs) + k * (meio(h) - meio(g)) - med(h.cs)) > 0.04) continue;
      if (Math.abs(k) * (Math.max(gb, hb) - Math.min(ga, ha)) > 0.4) continue;
      g.cs.push(...h.cs); g.ps.push(...h.ps); g.ds.push(...h.ds); g.ks.push(...h.ks);
      h.cs = []; h.ps = []; h.ds = []; h.ks = []; mudou = true;
    }
  }
  for (let i = grupos.length - 1; i >= 0; i--) if (!grupos[i].cs.length) grupos.splice(i, 1);
  return grupos.map(g => {
    const cMed = g.cs.reduce((s, v) => s + v, 0) / g.cs.length, eMed = g.ds.reduce((s, v) => s + v, 0) / g.ds.length;
    // linha de detalhe (soleira, bancada) junto da face formou um pedaço com outra espessura: vale a espessura
    // que ocupa a maior parte da parede (senão o eixo sai do lugar e a parede "engorda")
    let c = cMed, esp = eMed, real: { c: number; esp: number } | undefined;
    if ((r.motor ?? 1) >= 2 && g.ds.length > 1) {
      const L = g.ps.map(p => p[1] - p[0]), tot = L.reduce((s, v) => s + v, 0);
      let best = { peso: 0, c: cMed, d: eMed, ix: [] as number[] };
      for (let i = 0; i < g.ds.length; i++) {
        // mesma espessura e mesmo eixo (batente de porta tem a mesma espessura, mas fica 2-3 cm fora do eixo da parede)
        const ix = g.ds.map((d, j) => Math.abs(d - g.ds[i]) <= 0.015 && Math.abs(g.cs[j] - g.cs[i]) <= 0.01 ? j : -1).filter(j => j >= 0);
        const peso = ix.reduce((s, j) => s + L[j], 0);
        if (peso > best.peso) best = { peso, c: ix.reduce((s, j) => s + g.cs[j] * L[j], 0) / peso, d: ix.reduce((s, j) => s + g.ds[j] * L[j], 0) / peso, ix };
      }
      // quanto da parede (de ponta a ponta) o par principal cobre
      const uniao = (xs: [number, number][]) => { const o = [...xs].sort((p, q) => p[0] - q[0]); let t = 0, a0 = -1e9, b0 = -1e9;
        for (const [a, b] of o) { if (a > b0) { t += b0 - a0; a0 = a; b0 = b; } else b0 = Math.max(b0, b); } return t + b0 - a0; };
      const cob = uniao(best.ix.map(j => g.ps[j])) / Math.max(1e-9, uniao(g.ps));
      if ((best.peso >= 0.6 * tot || cob >= 0.75) && (Math.abs(best.d - eMed) > 0.015 || Math.abs(best.c - cMed) > 0.005)) {
        real = { c: best.c, esp: best.d };
        // leitura nova: a parede também usa o eixo e a espessura certos (projetos salvos antes ligam na aba Regras)
        if (r.paredeDominante) { c = best.c; esp = best.d; }
      }
    }
    const ps = g.ps.sort((a, b) => a[0] - b[0]);
    const m: [number, number][] = [];
    for (const [lo, hi] of ps) { if (m.length && lo <= m[m.length - 1][1] + 0.02) m[m.length - 1][1] = Math.max(m[m.length - 1][1], hi); else m.push([lo, hi]); }
    return { c, ps: m.filter(([a, b]) => b - a >= 0.03), esp, cid: c !== cMed ? cMed : undefined, real };
  });
}

export interface Vao { a: number; b: number; tag: string | null; tipo: string; w: number; x0: number; x1: number; base: number; h: number; inteiro: boolean; key?: string;
  continua?: boolean; sobe?: boolean;
  topo?: number }   // altura do topo da abertura a partir do piso (porta = altura do quadro)   // sobe = porta que continua na parede de cima   // continuação de porta mais alta que o pavimento de baixo (começa no pé da parede, sem boneca embaixo)
export interface Trecho { id: string; pav: string; o: 'H' | 'V'; c: number; s: number; e: number; vaos: Vao[]; H: number; esp: number; pinado?: boolean; real?: { c: number; esp: number } }

export interface Ajustes {
  excluir: string[];                       // ids de trechos excluídos
  juntar: string[];                        // id de trecho que junta com o seguinte no mesmo alinhamento
  naoDividir: string[];                    // não divide automaticamente
  cortes: Record<string, number[]>;        // cortes manuais (distância a partir do início, sem coluna)
  colunas?: Record<string, number[]>;      // cortes manuais com coluna (distância a partir do início)
  altura: Record<string, number>;          // altura manual do trecho
  painelGirado?: string[];                 // painéis montados virados (chave do painel): porta e janela trocam de ponta, mesma fabricação
  rebaixoTopo?: Record<string, { dl: number; w: number; h: number }[]>;   // rebaixo no topo de um painel (chave = a do painel): ex.: 30 cm da ponta até a janela para a viga de borda passar
  alturaPainel?: Record<string, number>;   // altura manual de um painel só (chave = trecho@início do painel), ex.: parede que baixa para a viga da sacada
  vaoTipo: Record<string, string>;         // `${trecho}@${posição}` -> tag (ex.: P04) ou "livre"
  vaoCentro?: string[];                    // vãos (mesma chave) centralizados na parede (ex.: janelas dos banheiros)
  vaoPos?: Record<string, number>;         // vão movido: distância (m) do começo da parede (face) até o vão
  paredesManuais?: { pav: string; o: 'H' | 'V'; c: number; a: number; b: number; esp?: number }[];   // paredes desenhadas no sistema
  revisoes?: { n: number; em: string; nota: string; pecas: { k: string; cod: string; d: string }[] }[];   // revisões salvas (para comparar)
  vigasManuais?: { pav: string; o: 'H' | 'V'; c: number; a: number; b: number }[];   // vigas desenhadas no sistema (apoio da laje, como a LINHA DE PISO)
  naoPinar?: string[];                     // trechos onde a pinagem automática não deve ser feita
  lajeFora?: string[];                     // ambientes sem laje (vazio, área externa)
  lajeArea?: { pav: string; x0: number; x1: number; y0: number; y1: number }[];   // onde este pavimento leva laje embaixo do de cima (ex.: só a garagem do subsolo); o resto fica no chão, sem laje e sem viga de borda
  lajeGiro?: string[];                     // ambientes com o sentido dos painéis invertido
  paredeNumFixa?: Record<string, number>;  // numeração das paredes congelada (chaveNumParede -> número): etiquetas já impressas não mudam
  lajeNumFixa?: Record<string, number>;    // numeração das lajes congelada (chaveNumLaje -> número): etiquetas já impressas não mudam
  fundExtra?: { pav: string; x: number; y: number }[];     // pontos de fundação acrescentados à mão
  fundRemover?: { pav: string; x: number; y: number }[];
  fundOk?: { pav: string; x: number; y: number }[];       // blocos conferidos na obra (marcados OK)
  fundPar2?: { pav: string; x: number; y: number; x2: number; y2: number }[];   // blocos de 2 estacas pedidos pelo cálculo (segunda estaca)
  fundDivisa?: ('esq' | 'dir' | 'fundo' | 'frente')[];   // lados do terreno com blocos de divisa (bloco encostado na divisa, estaca para dentro)   // pontos de fundação tirados à mão
  fundOrigem?: { pav: string; x: number; y: number; dx: number; dy: number };   // origem da locação: ponto escolhido + deslocamento (ex.: até a divisa)
  lajeApoioLado?: Record<string, Partial<Record<'o' | 'l' | 's' | 'n', number>>>;   // apoio da laje em cima da parede (m) por ambiente e lado, digitado no sistema
  lajeInteira?: string[];
  lajeFuros?: { pav: string; x0: number; y0: number; x1: number; y1: number; nome?: string }[];   // furo que atravessa a laje (shaft, prumada, claraboia): recorte no painel, maciço em volta e reforço
  lajeCompAmb?: Record<string, number>;   // comprimento máximo do painel só neste ambiente (ex.: laje que passa por cima da parede até o beiral, contínua)
  lajeSeparar?: { pav: string; o: 'H' | 'V'; c: number; a: number; b: number }[];   // linha que separa duas lajes sem ser apoio (ex.: patamar da escada e corredor lado a lado)
  lajeEmendas?: Record<string, number[]>;   // emendas dos painéis de laje por ambiente (posição do meio da emenda, na largura), para alinhar com a fileira vizinha                  // ambientes com um painel só na largura, mesmo acima da largura máxima (fabricar por exceção)
  paredeInteira?: { pav: string; o: 'H' | 'V'; c: number; a: number; b: number }[];   // paredes de cima feitas inteiras (uma peça/amarradas): viga-parede entre dois apoios
  lajeJuntar?: { pav: string; o: 'H' | 'V'; c: number; a: number; b: number; apoio?: boolean }[];   // apoio: a laje continua apoiada nessa viga/parede (laje contínua)
  //   // trecho de parede que não divide a laje (a laje passa por cima e junta os ambientes)
  laje16?: string[];                       // (antigo) ambientes com laje de 16 cm
  lajeEspPav?: Record<string, number>;     // espessura da laje de um pavimento inteiro (m), quando o ambiente não tem a dele
  arm?: { liberado?: boolean; trelBorda16?: boolean; pavs?: string[]; revisao?: string };   // detalhamento da armação: folhas liberadas, treliça nas laterais das lajes de 16 cm, pavimentos
  lajeEspAmb?: Record<string, number>;     // espessura da laje por ambiente (m); 16 cm usa treliça TG12, 20 cm TG16, 25 cm TG20
  lajeEspPainel?: Record<string, number>;  // espessura de um painel de laje só (chave = ambiente@canto), vale mais que a do ambiente
  viga?: string[];                         // trechos que são viga (muxarabi, vidro, esquadria): não viram painel, a laje apoia neles
  naoMuro?: string[];                      // trechos que parecem muro (fora dos ambientes) mas são parede
  pilares?: { pav: string; nome: string; x0: number; x1: number; y0: number; y1: number }[];   // pilares de concreto moldados no local: a parede para na face deles
  vigaSecao?: Record<string, { nome?: string; larg: number; alt: number; abaixo?: boolean }>;   // seção definida pelo engenheiro (id da viga): largura e altura (m), toda embaixo da laje ou com o topo no topo da laje
  escadaVao?: Record<string, { x0?: number; x1?: number; y0?: number; y1?: number }>;   // bordas do vão da escada ajustadas à mão (chave da escada), ex.: até a junta das lajes já produzidas
  naoEscada?: string[];                    // escadas reconhecidas que NÃO abrem vão na laje (chave pav|x0|y0)
  trelicasPainel?: Record<string, { compMin: number; borda: number; qtd?: number }>;   // por pavimento: painéis de laje a partir de compMin levam treliças ao longo (uma em cada lateral, a borda da beira, e as outras distribuídas)
  telhado?: Record<string, Telhado>;
  bonecaLateral?: Record<string, number>;  // boneca lateral própria do trecho (m), ex.: porta/vidro na parede toda — o painel sai inteiro e as bonecas saem depois da montagem       // por pavimento: telhado em caimento (paredes no sentido do caimento saem chanfradas)
  peAmb?: Record<string, number>;          // pé-direito próprio de um ambiente (sala de 4 m, pé-direito duplo): as paredes em volta sobem até ele
  fund?: import('./sondagem.ts').DadosFund;   // fundação: sondagem, tipo de estaca, carga dos pavimentos, baldrame
}
export const AJUSTES_VAZIOS: Ajustes = { excluir: [], juntar: [], naoDividir: [], cortes: {}, colunas: {}, altura: {}, vaoTipo: {}, naoPinar: [], lajeFora: [], lajeGiro: [] };

const idTrecho = (pav: string, o: string, c: number, s: number) => `${pav}|${o}|${c.toFixed(2)}|${s.toFixed(2)}`;

export function trechos(L: Leitura, pav: Pavimento, quadro: Esquadria[], r: Regras, aj: Ajustes): Trecho[] {
  const dB = pav.baseAcima ?? 0;
  const L0 = L;
  const { H, V } = faces(L.paredes, pav.box);
  const ax = { H: eixos(H, r), V: eixos(V, r) };
  const Q = new Map(quadro.map(q => [q.tag, q]));
  const tags = L.tags.filter(t => t.x > pav.box.x0 - 0.5 && t.x < pav.box.x1 + 0.5 && t.y > pav.box.y0 - 0.5 && t.y < pav.box.y1 + 0.5);
  const out: Trecho[] = [];
  const novo = (r.motor ?? 1) >= 2;
  // projeto com etiquetas de porta: o arco sem etiqueta não vira porta do quadro (vão livre, o usuário escolhe)
  const temPorta = novo && tags.some(t => t.text.startsWith('P'));
  const arcos = L.prims.filter((p): p is Extract<Prim, { kind: 'arc' }> => p.kind === 'arc' && p.c[0] > pav.box.x0 - 0.5 && p.c[0] < pav.box.x1 + 0.5 && p.c[1] > pav.box.y0 - 0.5 && p.c[1] < pav.box.y1 + 0.5);
  for (const o of ['H', 'V'] as const) {
    const perp = ax[o === 'H' ? 'V' : 'H'];
    for (const { c, ps, esp, cid, real } of ax[o]) {
      if (!ps.length || ps[ps.length - 1][1] - ps[0][0] < 0.25) continue;
      const nos = perp.filter(q => q.ps.length && Math.min(...q.ps.map(p => p[0])) - 0.2 <= c && c <= Math.max(...q.ps.map(p => p[1])) + 0.2).map(q => q.c);
      let cur = { s: ps[0][0], vaos: [] as { a: number; b: number; tag: string | null }[] };
      const fecha = (e: number) => { const t = montar(pav, o, c, cur.s, e, cur.vaos, esp, cid); if (real) t.real = real; out.push(t); };
      const tagEm = (l: number, h: number) => {
        let best: string | null = null, bd = 1e9;
        for (const t of tags) {
          const along = o === 'H' ? t.x : t.y, pd = o === 'H' ? t.y - c : t.x - c;
          // cálculo novo: a distância até a parede também conta (etiqueta da parede ao lado não rouba o vão)
          if (Math.abs(pd) < (novo ? 0.45 : 0.6) && along >= l - 0.1 && along <= h + 0.1) { const d = Math.abs(along - (l + h) / 2) + (novo ? Math.abs(pd) : 0); if (d < bd) { bd = d; best = t.text; } }
        }
        return best ?? (temPorta ? null : portaPorArco(l, h));
      };
      // sem etiqueta: se tem a folha da porta desenhada no vão (arco com centro numa ponta), é porta
      // do tamanho mais próximo do quadro
      function portaPorArco(l: number, h: number): string | null {
        const portas = quadro.filter(q => q.tag.startsWith('P'));
        if (!portas.length) return null;
        for (const p of arcos) {
          const [ax, ay] = p.c, al = o === 'H' ? ax : ay, pd = o === 'H' ? ay - c : ax - c;
          if (Math.abs(pd) > esp / 2 + 0.12) continue;
          if (Math.abs(al - l) > 0.15 && Math.abs(al - h) > 0.15) continue;
          if (p.r < 0.5 || p.r > h - l + 0.1) continue;
          return portas.reduce((m, q) => Math.abs(q.larg - p.r) < Math.abs(m.larg - p.r) ? q : m).tag;
        }
        return null;
      }
      for (let i = 0; i < ps.length - 1; i++) {
        const a1 = ps[i][1], b0 = ps[i + 1][0], gp = b0 - a1;
        const inn = nos.filter(n => a1 - 0.03 <= n && n <= b0 + 0.03).sort((x, y) => x - y);
        if (!inn.length) {
          const tag = gp > 0.3 ? tagEm(a1, b0) : null;
          if (gp < 0.2 && !tag) { fecha(a1); cur = { s: b0, vaos: [] }; continue; }
          cur.vaos.push({ a: a1, b: b0, tag });
          continue;
        }
        // o vão tem encontros de parede: cada encontro vira coluna e cada pedaço entre eles pode ser porta/janela
        let l = a1;
        for (const n of inn) {
          const h = Math.max(l, n - r.coluna / 2);
          if (h - l > 0.2) cur.vaos.push({ a: l, b: h, tag: tagEm(l, h) });
          fecha(Math.min(h, Math.max(l, a1)) === a1 && h - l <= 0.2 ? a1 : h);
          l = Math.min(b0, n + r.coluna / 2);
          cur = { s: l, vaos: [] };
        }
        if (b0 - l > 0.2) cur.vaos.push({ a: l, b: b0, tag: tagEm(l, b0) });
        else cur = { s: b0, vaos: [] };
      }
      fecha(ps[ps.length - 1][1]);
    }
  }
  // parede que é só a janela (sem linhas de parede, só o bloco): fica entre as pontas de duas paredes perpendiculares
  // etiqueta já atendida = existe um vão com essa etiqueta perto dela
  const soJanela = new Set<Trecho>();
  const usadas = out.flatMap(t => t.vaos.filter(v => v.tag).map(v => { const m = (v.a + v.b) / 2; return { tag: v.tag, x: t.o === 'H' ? m : t.c, y: t.o === 'H' ? t.c : m }; }));
  for (const t of tags) {
    const q = Q.get(t.text);
    if (!q || !q.tag.startsWith('J') || usadas.some(u => u.tag === q.tag && Math.hypot(u.x - t.x, u.y - t.y) < 0.8 + q.larg / 2)) continue;
    let melhor: { o: 'H' | 'V'; c: number; s: number; e: number; esp: number; d: number } | null = null;
    for (const o of ['H', 'V'] as const) {
      // paredes perpendiculares (eixo constante no outro sentido) que terminam perto da etiqueta
      const along = o === 'H' ? t.x : t.y, across = o === 'H' ? t.y : t.x;
      const pontas: { c: number; fim: number; dir: number; esp: number }[] = [];
      for (const ax2 of ax[o === 'H' ? 'V' : 'H']) for (const [p0, p1] of ax2.ps) {
        if (p1 - p0 < 0.3) continue;
        if (Math.abs(p0 - across) < 0.7) pontas.push({ c: ax2.c, fim: p0, dir: 1, esp: ax2.esp });
        if (Math.abs(p1 - across) < 0.7) pontas.push({ c: ax2.c, fim: p1, dir: -1, esp: ax2.esp });
      }
      for (const a of pontas) for (const b of pontas) {
        if (a.c >= b.c || a.c > along || b.c < along || Math.abs(a.fim - b.fim) > 0.2) continue;
        const s = a.c + a.esp / 2, e = b.c - b.esp / 2, L = e - s;
        if (L < q.larg - 0.1 || L > q.larg + 0.6 || L > r.larguraMax) continue;
        let esp = (a.esp + b.esp) / 2, c = (a.fim + b.fim) / 2 + (a.dir === b.dir ? a.dir * esp / 2 : 0);
        // posição exata pelas linhas do bloco da janela (paralelas à parede, no vão)
        const ls: number[] = [];
        for (const p of L0.prims) if (p.kind === 'line') for (let i = 0; i < p.pts.length - 1; i++) {
          const [u, w] = [p.pts[i], p.pts[i + 1]];
          const [ua, wa, uc, wc] = o === 'H' ? [u[0], w[0], u[1], w[1]] : [u[1], w[1], u[0], w[0]];
          if (Math.abs(uc - wc) > 0.01 || Math.abs(uc - c) > 0.3) continue;
          const lo = Math.min(ua, wa), hi = Math.max(ua, wa);
          if (hi - lo >= 0.5 * L && lo >= s - 0.12 && hi <= e + 0.12) ls.push(uc);
        }
        if (ls.length >= 2 && Math.max(...ls) - Math.min(...ls) >= r.espMin - 0.03 && Math.max(...ls) - Math.min(...ls) <= r.espMax) {
          c = (Math.max(...ls) + Math.min(...ls)) / 2; esp = Math.max(...ls) - Math.min(...ls);
        }
        if (out.some(x => x.pav === pav.id && x.o === o && Math.abs(x.c - c) < 0.1 && x.s < e - 0.05 && x.e > s + 0.05)) continue;
        const d = Math.abs(across - c) + Math.abs(L - q.larg);
        if (!melhor || d < melhor.d) melhor = { o, c, s, e, esp, d };
      }
    }
    if (!melhor) continue;
    const { o, c, s, e, esp } = melhor;
    // a janela ocupa a parede toda: recorte = largura do painel − bonecas de cada lado
    const tj = montar(pav, o, c, s, e, [{ a: s, b: e, tag: q.tag }], esp);
    out.push(tj); soJanela.add(tj);
    usadas.push({ tag: q.tag, x: o === 'H' ? (s + e) / 2 : c, y: o === 'H' ? c : (s + e) / 2 });
  }
  // etiqueta do quadro perto de uma parede sem o vão dela: a abertura não foi recortada nas linhas do desenho
  // (Revit); abre o vão pela etiqueta, ou dá a etiqueta ao vão livre que estiver ali
  if (novo) for (const tg of tags) {
    const q = Q.get(tg.text);
    if (!q) continue;
    // já tem o vão: um vão com a mesma etiqueta perto, e esta é a etiqueta igual mais perto dele
    // (duas portas iguais lado a lado: cada etiqueta fica com o seu vão)
    const dV = (t: Trecho, v: Vao, x: number, y: number) => Math.hypot((t.o === 'H' ? (v.a + v.b) / 2 : t.c) - x, (t.o === 'H' ? t.c : (v.a + v.b) / 2) - y);
    const ja = out.some(t => t.pav === pav.id && t.vaos.some(v => v.tag === q.tag && dV(t, v, tg.x, tg.y) < 0.8 + q.larg / 2 &&
      !tags.some(o => o !== tg && o.text === tg.text && dV(t, v, o.x, o.y) < dV(t, v, tg.x, tg.y) - 0.05)));
    if (ja) continue;
    let best: { t: Trecho; pd: number; along: number; ponta?: { lado: 's' | 'e'; face: number } } | null = null;
    for (const t of out) {
      if (t.pav !== pav.id) continue;
      const along = t.o === 'H' ? tg.x : tg.y, pd = Math.abs((t.o === 'H' ? tg.y : tg.x) - t.c);
      if (pd > 0.45) continue;
      // porta na ponta da parede: a parede para no batente e o vão vai até a face da parede perpendicular
      // (a folha da porta desenhada na camada das paredes "fechou" o vão); a etiqueta fica nesse vão
      let ponta: { lado: 's' | 'e'; face: number } | undefined;
      if ((along > t.e + 0.1 || along < t.s - 0.1) && q.tag.startsWith('P')) {
        const lado = along > t.e ? 'e' as const : 's' as const, v0 = t[lado];
        const faces = out.filter(x => x.pav === pav.id && x.o !== t.o && x.s - 0.2 <= t.c && t.c <= x.e + 0.2)
          .map(x => { const w = x.real ?? x; return lado === 'e' ? w.c - (w.esp || r.espMin) / 2 : w.c + (w.esp || r.espMin) / 2; })   // face real (sem linha de detalhe engordando a parede)
          .filter(f => lado === 'e' ? f > v0 + 0.3 && f < v0 + q.larg + 0.35 : f < v0 - 0.3 && f > v0 - q.larg - 0.35);
        const f = lado === 'e' ? Math.min(...faces) : Math.max(...faces);
        const livre = faces.length && !out.some(x => x !== t && x.pav === pav.id && x.o === t.o && Math.abs(x.c - t.c) < 0.05 && x.s < Math.max(v0, f) && x.e > Math.min(v0, f));
        if (livre && Math.abs(f - v0) >= q.larg - 0.15 && (lado === 'e' ? along <= f + 0.1 : along >= f - 0.1)) ponta = { lado, face: f };
      }
      if (!ponta && (along < t.s - 0.1 || along > t.e + 0.1)) continue;
      if (ponta) { if (!best || pd < best.pd - 0.05) best = { t, pd, along, ponta }; continue; }
      // na mesma parede, prefere o pedaço do tamanho da abertura, depois o que contém a etiqueta
      const nota = (x: Trecho, al: number) => (x.e - x.s <= q.larg + 0.3 ? Math.abs(x.e - x.s - q.larg) : 1) + (al >= x.s && al <= x.e ? 0 : 0.5);
      if (!best || pd < best.pd - 0.05 || (Math.abs(pd - best.pd) <= 0.05 && nota(t, along) < nota(best.t, along))) best = { t, pd, along };
    }
    if (!best) continue;
    const { t, along } = best;
    if (best.ponta) {
      const { lado, face } = best.ponta, v0 = t[lado];
      t[lado] = face;
      t.vaos.push(vao(t.id, lado === 'e' ? { a: v0, b: face, tag: q.tag } : { a: face, b: v0, tag: q.tag }, t.H));
      t.vaos.sort((x, y) => x.a - y.a);
      continue;
    }
    const livre = t.vaos.find(v => !v.tag && v.a - q.larg / 2 <= along && along <= v.b + q.larg / 2);
    // trecho do tamanho da abertura: é a própria abertura (o desenho trouxe o batente como parede)
    const m = livre ? (livre.a + livre.b) / 2 : t.e - t.s <= q.larg + 0.3 ? (t.s + t.e) / 2 : along;
    const a = Math.max(t.s, m - q.larg / 2), b = Math.min(t.e, m + q.larg / 2);
    const nv = vao(t.id, { a, b, tag: q.tag }, t.H);
    if (livre) t.vaos.splice(t.vaos.indexOf(livre), 1, nv); else t.vaos.push(nv);
  }
  function montar(pav: Pavimento, o: 'H' | 'V', c: number, s: number, e: number, vs: { a: number; b: number; tag: string | null }[], esp: number, cid?: number): Trecho {
    // eixo corrigido (linha de detalhe): o código continua o de antes, para não perder os ajustes salvos
    let sId = s;
    for (const q of ax[o === 'H' ? 'V' : 'H']) if (q.cid !== undefined) for (const d of [0, r.coluna / 2, -r.coluna / 2]) if (Math.abs(s - (q.c + d)) < 1e-9) sId = q.cid + d;
    const id = idTrecho(pav.id, o, cid ?? c, sId);
    const Hh = aj.altura[id] != null ? aj.altura[id] - (pav.baseAcima ?? 0) : pav.altura;
    const vaos = vs.map(v => vao(id, v, Hh));
    return { id, pav: pav.id, o, c, s, e, vaos, H: Hh, esp };
  }
  function vao(id: string, v: { a: number; b: number; tag: string | null }, Hh: number): Vao {
    const key = `${id}@${((v.a + v.b) / 2).toFixed(2)}`;
    const tag = aj.vaoTipo[key] ?? v.tag ?? 'livre';
    const q = tag !== 'livre' ? Q.get(tag) : undefined;
    const m = (v.a + v.b) / 2;
    if (!q) return { a: v.a, b: v.b, tag: tag === 'livre' ? null : tag, tipo: tag === 'livre' ? 'vão livre' : tag, w: v.b - v.a, x0: v.a, x1: v.b, base: 0, h: Hh, inteiro: true, topo: Hh, key };
    const janela = q.tag.startsWith('J');
    let w = q.larg + (janela ? r.acrescimoJanela || r.acrescimoLargura : r.acrescimoPorta || r.acrescimoLargura);
    let base: number, h: number;
    if (janela) { base = q.peit - r.janelaDesce - dB; h = q.alt + 2 * r.janelaDesce; }
    else { base = r.boneca; h = q.alt - dB; }   // dB: pé da parede acima do piso acabado (alturas do quadro são do piso)   // porta: boneca embaixo + altura do quadro
    const inteiro = (!janela && base + h >= Hh - 1e-6) || w > larguraMaxDe(r, Hh) - 2 * r.boneca;
    if (inteiro) { w = Math.max(w, v.b - v.a); }
    return { a: inteiro ? m - w / 2 : v.a, b: inteiro ? m + w / 2 : v.b, tag: q.tag, tipo: q.tag, w, x0: m - w / 2, x1: m + w / 2, base, h: Math.min(h, Hh - base), inteiro, topo: (janela ? q.peit + q.alt + r.janelaDesce : r.boneca + q.alt) - dB, key };   // mesmo topo do recorte (porta = boneca + altura)
  }
  // paredes desenhadas no sistema (o desenho não tinha a parede)
  for (const m of aj.paredesManuais || []) if (m.pav === pav.id) out.push(montar(pav, m.o, m.c, m.a, m.b, [], m.esp ?? 0.14));
  // ajustes: excluir e juntar
  let res = out.filter(t => t.e - t.s >= r.minParede && !aj.excluir.includes(t.id));
  const proximo = (t: Trecho) => res.filter(x => x.pav === t.pav && x.o === t.o && Math.abs(x.c - t.c) < 0.05 && x.s > t.s).sort((a, b) => a.s - b.s)[0];
  const junta = (t: Trecho, nx: Trecho) => { t.e = nx.e; t.vaos.push(...nx.vaos); t.pinado = true; res = res.filter(x => x !== nx); };
  // trecho que é só a porta/janela (sem parede dos lados) não vira painel: passa direto pelo encontro e junta com a parede vizinha
  {
    let mudou = true;
    while (mudou) {
      mudou = false;
      for (const t of [...res]) {
        if (!res.includes(t) || soJanela.has(t) || !t.vaos.length || t.vaos.some(v => v.inteiro)) continue;
        const solido = (t.e - t.s) - t.vaos.reduce((s, v) => s + (v.b - v.a), 0);
        if (solido > 0.25) continue;
        const mesmos = res.filter(x => x !== t && !soJanela.has(x) && x.pav === t.pav && x.o === t.o && Math.abs(x.c - t.c) < 0.05);
        const ant = mesmos.filter(x => x.e <= t.s + 0.01 && t.s - x.e < 0.35 && !x.vaos.some(v => v.inteiro)).sort((a, b) => b.e - a.e)[0];
        const prox = mesmos.filter(x => x.s >= t.e - 0.01 && x.s - t.e < 0.35 && !x.vaos.some(v => v.inteiro)).sort((a, b) => a.s - b.s)[0];
        const viz = ant ?? prox; if (!viz) continue;
        if (viz === ant) { ant.e = t.e; ant.vaos.push(...t.vaos); ant.pinado = true; }
        else { prox.s = t.s; prox.vaos.unshift(...t.vaos); prox.pinado = true; prox.id = t.id; }
        res = res.filter(x => x !== t); mudou = true;
      }
    }
  }
  // no T, a parede que chega para na face da parede que passa (não entra no espaço da coluna)
  for (const t of res) {
    const perp = res.filter(x => x.pav === t.pav && x.o !== t.o);
    const passa = (c: number) => perp.filter(x => Math.abs(x.c - c) < 0.2);
    for (const ponta of ['s', 'e'] as const) {
      const v = t[ponta];
      for (const c of [...new Set(passa(v).map(x => x.c))]) {
        const ps2 = perp.filter(x => Math.abs(x.c - c) < 0.02);
        const esq = ps2.some(x => x.s <= t.c - 0.05 && x.e >= t.c - 0.35), dir = ps2.some(x => x.e >= t.c + 0.05 && x.s <= t.c + 0.35);
        if (!esq || !dir) continue;
        const face = (ps2[0].esp || r.espMin) / 2;
        if (ponta === 's' && v < c + face && t.e > c + face + 0.3) t.s = c + face;
        if (ponta === 'e' && v > c - face && t.s < c - face - 0.3) t.e = c - face;
      }
    }
  }
  // pedaço curto (sem porta/janela) colado em outro trecho do mesmo alinhamento: pina nele (sem coluna)
  {
    let mudou = true;
    while (mudou) {
      mudou = false;
      for (const t of [...res]) {
        if (!res.includes(t) || t.e - t.s >= 0.5 || t.vaos.length || aj.naoPinar?.includes(t.id)) continue;
        const cs = res.filter(x => x !== t && x.pav === t.pav && x.o === t.o && Math.abs(x.c - t.c) < 0.05 && !x.vaos.some(v => v.inteiro) &&
          (Math.abs(x.s - t.e) <= r.coluna + 0.1 || Math.abs(t.s - x.e) <= r.coluna + 0.1) && Math.max(x.e, t.e) - Math.min(x.s, t.s) - r.folga <= larguraMaxDe(r, Math.max(x.H, t.H)));
        // prefere o lado em que a parede juntada fica do tamanho das paralelas vizinhas (mesmo início e fim)
        const nota = (x: Trecho) => { const a = Math.min(x.s, t.s), b = Math.max(x.e, t.e);
          return res.filter(y => y.pav === t.pav && y.o === t.o && Math.abs(y.c - t.c) > 0.3 && Math.abs(y.s - a) < 0.1 && Math.abs(y.e - b) < 0.1).length; };
        const viz = cs.sort((p, q) => nota(q) - nota(p) || (p.e - p.s) - (q.e - q.s))[0];
        if (!viz) continue;
        if (viz.s > t.s) { viz.s = t.s; viz.id = t.id; } else viz.e = t.e;
        viz.pinado = true; res = res.filter(x => x !== t); mudou = true;
      }
    }
  }
  for (const id of aj.juntar) {
    const t = res.find(x => x.id === id); if (!t) continue;
    const nx = proximo(t); if (nx) junta(t, nx);
  }
  // T pinado automático: a parede contínua passa direto (sem coluna) quando cabe num painel só
  if (r.pinarAuto) {
    let mudou = true;
    while (mudou) {
      mudou = false;
      for (const t of [...res].sort((a, b) => a.s - b.s)) {
        if (!res.includes(t)) continue;
        const nx = proximo(t);
        if (!nx || nx.s - t.e > r.coluna + 0.2) continue;
        if (nx.e - t.s - r.folga > larguraMaxDe(r, Math.max(t.H, nx.H))) continue;
        if (t.vaos.some(v => v.inteiro) || nx.vaos.some(v => v.inteiro)) continue;
        if (aj.naoPinar?.includes(t.id)) continue;
        junta(t, nx); mudou = true;
      }
    }
  }
  // a medida de toda parede vai até a face da parede em que ela chega (canto em L ou T): se a parede termina
  // antes da face (ex.: porta encostada no canto, batente desenhado afastado), estica até a face, no máximo 12 cm
  if ((r.motor ?? 1) >= 2) {
    for (const t of res) for (const q of res) {
      // q atravessa a linha de t (T) ou termina na face de t (canto em L, quina com quina)
      const tol = t.esp / 2 + 0.05;
      if (q === t || q.pav !== t.pav || q.o === t.o || !(q.s - tol <= t.c && t.c <= q.e + tol)) continue;
      const fFim = q.c - q.esp / 2, fIni = q.c + q.esp / 2;
      if (q.c > t.e && fFim - t.e > 0.005 && fFim - t.e <= 0.12) t.e = fFim;
      if (q.c < t.s && t.s - fIni > 0.005 && t.s - fIni <= 0.12) t.s = fIni;
    }
  }
  // janela marcada para centralizar: fica no meio da parede (de face a face)
  for (const t of res) for (const v of t.vaos) if (v.key && (aj.vaoCentro?.includes(v.key) || aj.vaoPos?.[v.key] != null)) {
    const pos = v.key ? aj.vaoPos?.[v.key] : undefined;
    const d = pos != null ? t.s + pos - v.x0 : (t.s + t.e) / 2 - (v.x0 + v.x1) / 2;
    if (Math.abs(d) > 0.005) { v.a += d; v.b += d; v.x0 += d; v.x1 += d; }
  }
  return res;
}

// porta mais alta que o pavimento de baixo: o vão continua no pé da parede de cima, no mesmo lugar
// (dx, dy levam a planta de cima para a de baixo)
export function continuarVaos(baixo: Trecho[], cima: Trecho[], quadro: Esquadria[], r: Regras, dx: number, dy: number): void {
  const Q = new Map(quadro.map(q => [q.tag, q]));
  for (const t of baixo) for (const v of t.vaos) {
    const q = v.tag ? Q.get(v.tag) : undefined;
    // janela mais alta que o pavimento (cálculo novo): o recorte também continua na parede de cima
    const jan = q?.tag.startsWith('J');
    if (!q || (jan && (r.motor ?? 1) < 2)) continue;
    const topo = jan ? q.peit + q.alt + r.janelaDesce : r.boneca + q.alt;
    const resto = topo - (t.H + r.lajeEsp);
    if (resto <= 0.02) continue;
    const off = t.o === 'H' ? dx : dy, offC = t.o === 'H' ? dy : dx;
    const x0 = v.x0 - off, x1 = v.x1 - off;
    const us = cima.filter(u => u.o === t.o && Math.abs(u.c + offC - t.c) < 0.15 && u.s < x1 && u.e > x0);
    if (us.length) v.sobe = true;
    for (const u of us) {
      // a planta de cima costuma repetir o desenho da porta: esse vão é a própria continuação
      u.vaos = u.vaos.filter(w => w.continua || !(w.x0 < x1 - 0.05 && w.x1 > x0 + 0.05) || (w.tag ?? '').startsWith('J'));
      if (u.vaos.some(w => w.continua && Math.abs(w.x0 - x0) < 0.05)) continue;
      u.vaos.push({ a: x0, b: x1, tag: q.tag, tipo: `${q.tag} (continuação)`, w: x1 - x0, x0, x1, base: 0, h: Math.min(resto, u.H), inteiro: false, continua: true });
    }
  }
}

// ---------------- painéis ----------------
export interface Recorte { tipo: string; dl: number; w: number; base: number; h: number;
  /** vão encostado na ponta do painel: 'ini' (começo) ou 'fim'; vaoFinal = largura do vão depois de cortar a boneca da ponta */
  ponta?: 'ini' | 'fim'; vaoFinal?: number }

/** Depois de todos os acertos das pontas dos painéis (encaixes, pilar de canto): o recorte de porta/janela
 *  encostado na ponta volta a terminar a uma boneca (bl) da ponta e com a largura que dá o vão final certo
 *  (o vão do quadro + acréscimo), para a porta não sair menor nem maior depois de cortar a boneca. */
export function acertarRecortesNaPonta(P: Painel[], r: Regras) {
  const bl = r.boneca;
  for (const p of P) for (const rc of p.recortes) {
    if (!rc.ponta || !rc.vaoFinal) continue;
    const w = Math.min(rc.vaoFinal - (r.bonecaFica ? 0 : bl), p.larg - 2 * bl);
    if (w <= 0.2) continue;
    rc.w = w;
    rc.dl = rc.ponta === 'ini' ? bl : p.larg - bl - w;
  }
}
export interface Painel { num: number; trecho: string; pav: string; o: 'H' | 'V'; c: number; a: number; b: number; larg: number; H: number; comp: number; recortes: Recorte[]; aviso?: string; chave?: string;
  chanfro?: { ha: number; hb: number }
  z0?: number; desce?: number }   // desce: quanto a parede passa para baixo do piso (vazio embaixo: desce até a parede de baixo; os recortes sobem junto)   // tira: painel em cima da laje (base acima do piso do pavimento)   // topo inclinado (telhado em caimento): altura na ponta a e na ponta b; H = a maior
// área de um painel (com topo inclinado: trapézio)
export const areaPainel = (p: Pick<Painel, 'larg' | 'H' | 'chanfro'>) => p.larg * (p.chanfro ? (p.chanfro.ha + p.chanfro.hb) / 2 : p.H);
// muda a altura do painel (soma d), levando junto as duas pontas do chanfro
export function somaAltura(p: Painel, d: number) { p.H += d; if (p.chanfro) p.chanfro = { ha: p.chanfro.ha + d, hb: p.chanfro.hb + d }; }
// telhado em caimento no pavimento: altura das paredes varia em linha reta ao longo de x ou de y
export interface Telhado { eixo: 'x' | 'y'; p0: number; h0: number; p1: number; h1: number }
export function aplicarTelhado(ps: Painel[], t: Telhado, manuais: Record<string, number> = {}) {
  const h = (v: number) => Math.round((t.h0 + (t.h1 - t.h0) * (v - t.p0) / (t.p1 - t.p0)) * 100) / 100;
  for (const p of ps) {
    if (p.chave && manuais[p.chave] != null) continue;
    const ao = (t.eixo === 'y') === (p.o === 'V');   // a parede corre no sentido do caimento: topo inclinado
    if (!ao) { p.H = h(p.c); delete p.chanfro; continue; }
    const ha = h(p.a), hb = h(p.b);
    if (Math.abs(ha - hb) < 0.005) { p.H = ha; delete p.chanfro; } else { p.H = Math.max(ha, hb); p.chanfro = { ha, hb }; }
  }
}
export interface VaoInteiro { trecho: string; pav: string; o: 'H' | 'V'; c: number; a: number; b: number; tipo: string; sobe?: boolean; topo?: number; H?: number }

export function paineis(ts: Trecho[], r: Regras, aj: Ajustes, Halto: Record<string, { a: number; b: number; H: number }[]> = {}, forc: Record<string, { a: number; b: number }[]> = {}, todos?: Trecho[]): { paineis: Painel[]; vaos: VaoInteiro[] } {
  const P: Painel[] = []; const VI: VaoInteiro[] = [];
  for (const t of ts) {
    const subs: [number, number, Vao[]][] = [];
    let a = t.s;
    for (const v of [...t.vaos].sort((p, q) => p.x0 - q.x0)) {
      if (!v.inteiro) continue;
      subs.push([a, v.a, t.vaos.filter(o => !o.inteiro && a - 0.08 <= o.x0 && o.x0 < v.a)]);
      VI.push({ trecho: t.id, pav: t.pav, o: t.o, c: t.c, a: v.a, b: v.b, tipo: v.tipo, sobe: v.sobe, topo: v.topo, H: t.H });
      a = v.b;
    }
    subs.push([a, t.e, t.vaos.filter(o => !o.inteiro && a - 0.08 <= o.x0 && o.x0 < t.e)]);
    for (const [sa, sb, ops] of subs) {
      const Lr = sb - sa;
      if (Lr < r.minParede) continue;
      let edges: number[];
      const manual = [...(aj.cortes[t.id] || []).map(d => ({ x: t.s + d, col: false })), ...((aj.colunas || {})[t.id] || []).map(d => ({ x: t.s + d, col: true }))]
        .filter(c => c.x > sa + 0.05 && c.x < sb - 0.05).sort((a, b) => a.x - b.x);
      // divide [ia, ib] em partes iguais até caber na largura lmax (o corte foge das portas e janelas)
      const divide = (ia: number, ib: number, lmax: number) => {
        const L = ib - ia; let n = 1;
        if (!aj.naoDividir.includes(t.id)) while ((L - (n - 1) * r.coluna) / n - r.folga > lmax) n++;
        const cuts: number[] = [];
        for (let i = 1; i < n; i++) {
          let m = ia + i * (L - (n - 1) * r.coluna) / n + (i - 1) * r.coluna + r.coluna / 2;
          for (const o of ops) if (o.x0 - r.coluna / 2 < m && m < o.x1 + r.coluna / 2) m = m - o.x0 < o.x1 - m ? o.x0 - r.coluna / 2 : o.x1 + r.coluna / 2;
          cuts.push(m);
        }
        return [ia, ...cuts.flatMap(m => [m - r.coluna / 2, m + r.coluna / 2]), ib];
      };
      // corte obrigatório (ex.: parede que muda de altura no encontro com outra): divide ali e modula cada lado
      // (a: onde termina o painel de antes, b: onde começa o de depois — o espaço entre eles é o fechamento do encontro)
      const fc = (forc[t.id] || []).filter(f => f.a > sa + 0.3 && f.b < sb - 0.3).sort((x, y) => x.a - y.a);
      // cada parede faz canto com o seu cômodo: onde outra parede chega (T) ou cruza, a emenda vai para o encontro
      // (os painéis param nas faces dela e o quadrado do encontro fica para o fechamento) — não fica emenda solta no meio do cômodo do lado
      if (r.emendaNoEncontro !== false && (r.motor ?? 1) >= 2) {
        const tol = t.esp / 2 + 0.12;
        const js = (todos ?? ts).filter(x => x !== t && x.pav === t.pav && x.o !== t.o && x.s - tol <= t.c && t.c <= x.e + tol && x.c > sa + 0.5 && x.c < sb - 0.5)
          .map(x => ({ a: x.c - meiaEncontro(r) + r.folga, b: x.c + meiaEncontro(r), c: x.c })).sort((x, y) => x.c - y.c);
        for (const j of js) {
          if (fc.some(f => f.a - 0.3 < j.b && j.a < f.b + 0.3)) continue;   // já tem corte ali
          if (ops.some(o => o.x0 < j.b && j.a < o.x1)) continue;   // cairia na porta/janela (encostada no encontro: vão até a ponta do painel)
          const ant = Math.max(sa, ...fc.filter(f => f.b <= j.a).map(f => f.b)), dep = Math.min(sb, ...fc.filter(f => f.a >= j.b).map(f => f.a));
          if (j.a - ant < 1.0 || dep - j.b < 1.0) continue;   // pedaço curto (menos de 1 m): a parede passa direto
          fc.push({ a: j.a, b: j.b }); fc.sort((x, y) => x.a - y.a);
        }
      }
      const lim = [sa, ...fc.flatMap(f => [f.a, f.b]), sb];
      edges = manual.length ? [sa, ...manual.flatMap(c => c.col ? [c.x - r.coluna / 2, c.x + r.coluna / 2] : [c.x, c.x]), sb]
        : lim.filter((_, i) => i % 2 === 0).flatMap((x, i) => divide(x, lim[2 * i + 1], larguraMaxDe(r, t.H)));
      // parede alta (pé-direito do ambiente): o pedaço que fica no trecho alto respeita a largura de painel alto
      const altos = Halto[t.id];
      if (altos?.length) {
        const e2: number[] = [];
        for (let i = 0; i < edges.length; i += 2) {
          const ia = edges[i], ib = edges[i + 1], H = Math.max(0, ...altos.filter(x => Math.min(ib, x.b) - Math.max(ia, x.a) > 0.05).map(x => x.H));
          const lm = larguraMaxDe(r, Math.max(t.H, H));
          e2.push(...(ib - ia - r.folga > lm ? divide(ia, ib, lm) : [ia, ib]));
        }
        edges = e2;
      }
      for (let i = 0; i < edges.length; i += 2) {
        const pa = edges[i], pb = edges[i + 1], larg = pb - pa - r.folga;
        const rec: Recorte[] = []; let aviso: string | undefined;
        for (const o of ops) {
          // cada porta/janela fica no painel onde está o seu centro
          const mo = (o.x0 + o.x1) / 2;
          if (!(pa - 1e-6 <= mo && mo < pb + 1e-6)) continue;
          if (o.x0 < pa - 0.08 || o.x1 > pb + 0.08) aviso = `${o.tipo}: cortada pela divisão da parede — mova o corte`;
          const toda = o.x0 <= t.s + 0.06 && o.x1 >= t.e - 0.06;   // janela ocupando a parede toda
          // boneca lateral própria da parede (porta/vidro na parede toda): o painel sai inteiro e as bonecas são retiradas depois de montar
          const bm = aj.bonecaLateral?.[t.id], bl = bm ?? r.boneca;
          let w = Math.min(o.w, larg - 2 * bl);
          if (bm !== undefined) aviso = `${o.tipo}: bonecas laterais de ${Math.round(bm * 100)} cm — retirar após a montagem`;
          else if (toda) aviso = `${o.tipo} na parede toda: bonecas de ${r.boneca * 100} cm nas laterais (retirar após concretar)`;
          else if (w < o.w - 1e-6) aviso = `${o.tipo}: recorte reduzido para caber as bonecas`;
          let dl = Math.min(Math.max(o.x0 - pa, bl), larg - w - bl);
          // janela centralizada: fica no meio da peça (as mesmas sobras dos dois lados)
          if (o.key && aj.vaoCentro?.includes(o.key) && aj.vaoPos?.[o.key] == null && !toda && larg - w >= 2 * bl - 1e-6) dl = (larg - w) / 2;
          if (dl < bl - 1e-6) { dl = (larg - w) / 2; aviso = `${o.tipo}: sem espaço para boneca de ${bl * 100} cm`; }
          // vão encostado na ponta do painel (ex.: janela no recorte entre a parede do banho e a do quarto): o recorte vai até a ponta,
          // com boneca de transporte nessa ponta (retirada depois de montar) — o vão não pode correr para dentro da parede do lado
          if (bm === undefined && !toda && (r.motor ?? 1) >= 2) {
            const ini = o.x0 - pa, fim = pa + larg - (o.x0 + o.w);
            // a porta/janela que passa da ponta do painel (desenhada colada na parede do lado) perderia largura:
            // ela é deslocada para dentro do painel o necessário para o vão final (sem a boneca) ter a largura toda
            const desl = (cm: number) => (cm >= 1 ? ` · posição acertada na ponta para o vão ficar com ${Math.round(o.w * 100)} cm` : '');
            const fica = !!r.bonecaFica, bf = fica ? bl : 0;   // boneca que fica: o vão inteiro já sai no recorte
            const txtB = fica ? `boneca de ${Math.round(bl * 100)} cm na ponta (fica, não é retirada)` : `boneca de ${Math.round(bl * 100)} cm na ponta, retirar após a montagem`;
            if (fim < bl - 1e-6 && ini >= bl - 1e-6 && larg - ini - bl > 0.2) {
              const ini2 = Math.max(bl, Math.min(ini, larg - o.w - bf));
              dl = ini2; w = Math.min(larg - ini2 - bl, fica ? o.w : Infinity);
              aviso = `${o.tipo}: vão até a ponta do painel — ${txtB}${desl(Math.round((ini - ini2) * 100))}`;
            } else if (ini < bl - 1e-6 && fim >= bl - 1e-6 && o.x0 + o.w - pa - bl > 0.2) {
              const fimV = Math.min(larg - bl, Math.max(o.x0 + o.w - pa, o.w + bf));
              dl = bl; w = Math.min(fimV - bl, fica ? o.w : Infinity);
              aviso = `${o.tipo}: vão até a ponta do painel — ${txtB}${desl(Math.round((fimV - (o.x0 + o.w - pa)) * 100))}`;
            }
            if (fica && w < o.w - 1e-3) aviso = (aviso ? aviso + ' · ' : '') + `${o.tipo}: VÃO MENOR QUE O PEDIDO (${Math.round(w * 100)} de ${Math.round(o.w * 100)} cm) — painel estreito, mudar a divisão`;
          }
          let base = o.base, h = o.h;
          if (base < r.boneca && !o.continua) { h -= r.boneca - base; base = r.boneca; }
          // cálculo novo: recorte que vai até o topo ou sai do pé do painel (continua no pavimento de cima)
          // fica com boneca de transporte, cortada depois de montar
          if ((r.motor ?? 1) >= 2) {
            const bt: string[] = [];
            if (o.continua && base < r.boneca) { h -= r.boneca - base; base = r.boneca; bt.push('embaixo'); }
            if (base + h > t.H - r.boneca + 1e-6) { h = t.H - r.boneca - base; bt.push('no topo'); }
            if (bt.length) aviso = (aviso ? aviso + ' · ' : '') + `${o.tipo}: boneca de transporte de ${Math.round(r.boneca * 100)} cm ${bt.join(' e ')} (cortar depois de montar)`;
          }
          const ponta = /vão até a ponta/.test(aviso ?? '') && (Math.abs(dl - bl) < 1e-6 ? 'ini' : Math.abs(dl + w - (larg - bl)) < 1e-6 ? 'fim' : undefined);
          rec.push(ponta ? { tipo: o.tipo, dl, w, base, h, ponta, vaoFinal: o.w } : { tipo: o.tipo, dl, w, base, h });
        }
        if (larg < r.naoFabricar) aviso = 'n fabricar';
        // altura manual do painel: pela chave exata ou, se a parede mudou um pouco (medida esticada até a face), pelo início mais próximo (até 15 cm)
        let chave = `${t.id}@${pa.toFixed(2)}`;
        if (aj.alturaPainel && aj.alturaPainel[chave] == null) {
          const perto = Object.keys(aj.alturaPainel).filter(k => k.startsWith(t.id + '@')).map(k => ({ k, d: Math.abs(parseFloat(k.slice(t.id.length + 1)) - pa) })).filter(x => x.d <= 0.15).sort((x, y) => x.d - y.d)[0];
          if (perto) chave = perto.k;
        }
        const Hp = aj.alturaPainel?.[chave];
        if (Hp !== undefined) aviso = (aviso ? aviso + ' · ' : '') + `altura de ${Hp.toFixed(2).replace('.', ',')} m definida à mão`;
        P.push({ num: 0, trecho: t.id, pav: t.pav, o: t.o, c: t.c, a: pa, b: pb, larg, H: Hp ?? t.H, comp: pb - pa, recortes: rec, aviso, chave });
      }
    }
  }
  // dois painéis alinhados: o espaço entre eles (coluna, encontro) não passa do máximo; os dois crescem para fechar
  const max = (r.motor ?? 1) >= 2 ? r.espacoMax : undefined;
  if (max) {
    const lin = new Map<string, Painel[]>();
    for (const p of P) { const k = `${p.pav}|${p.o}|${Math.round(p.c * 20)}`; (lin.get(k) ?? lin.set(k, []).get(k)!).push(p); }
    for (const ps of lin.values()) {
      ps.sort((x, y) => x.a - y.a);
      for (let i = 0; i < ps.length - 1; i++) {
        const p = ps[i], q = ps[i + 1], fim = p.a + p.larg, gap = q.a - fim;
        if (gap <= max + 1e-6 || gap > 0.6 || Math.abs(p.c - q.c) > 0.05) continue;
        // vão entre eles, ou parede que chega no encontro (atravessa, T ou L — o painel dela ocupa o espaço): não é emenda,
        // a junta de no máximo 17 cm é só para dois painéis seguindo alinhados sem outra parede ali
        if (VI.some(v => v.pav === p.pav && v.o === p.o && Math.abs(v.c - p.c) < 0.05 && v.a < q.a && v.b > fim)) continue;
        const xc = P.find(x => x.pav === p.pav && x.o !== p.o && x.c > fim - 0.02 && x.c < q.a + 0.02 && x.a < p.c + 0.3 && x.a + x.larg > p.c - 0.3);
        if (xc) {
          // encontro: os dois painéis param a 4 cm do painel que cruza (14 + 4 + 4 = 22 cm entre eles), centrado na parede que cruza
          const m = meiaEncontro(r), fa = xc.c - m, fb = xc.c + m, d = fb - q.a, fq = q.a + q.larg;
          const cabe = fa - p.a >= 0.3 && fq - fb >= 0.3 && fa - p.a <= larguraMaxDe(r, p.H) + 1e-6 && fq - fb <= larguraMaxDe(r, q.H) + 1e-6
            && p.recortes.every(rc => rc.dl + rc.w <= fa - p.a + 1e-6) && q.recortes.every(rc => rc.dl - d >= -1e-6);
          if (cabe && Math.abs(gap - 2 * m) > 0.005) { p.larg = fa - p.a; q.a = fb; q.larg = fq - fb; for (const rc of q.recortes) rc.dl -= d; }
          continue;
        }
        const e = gap - max;
        let ep = e / 2, eq = e / 2;
        // fechamento do encontro (parede que muda de altura ali): os painéis ficam nas faces da parede que cruza, não crescem
        if (p.trecho === q.trecho && (forc[p.trecho] || []).some(f => f.a > fim - 0.02 && f.b < q.a + 0.02 + r.folga)) continue;
        const mp = larguraMaxDe(r, p.H), mq = larguraMaxDe(r, q.H);
        if (p.larg + ep > mp) { eq += ep - Math.max(0, mp - p.larg); ep = Math.max(0, mp - p.larg); }
        if (q.larg + eq > mq) { const sobra = q.larg + eq - mq; eq -= sobra; ep += Math.min(sobra, Math.max(0, mp - p.larg - ep)); }
        p.larg += ep; q.a -= eq; q.larg += eq; for (const rc of q.recortes) rc.dl += eq;
        if (q.a - (p.a + p.larg) > max + 0.005) q.aviso = (q.aviso ? q.aviso + ' · ' : '') + `espaço de ${Math.round((q.a - p.a - p.larg) * 100)} cm até o painel vizinho (máx. ${Math.round(max * 100)}) — painéis no limite de largura`;
        if (p.aviso === 'n fabricar' && p.larg >= r.naoFabricar) p.aviso = undefined;
        if (q.aviso === 'n fabricar' && q.larg >= r.naoFabricar) q.aviso = undefined;
      }
    }
    // a ponta e o comprimento acompanham a largura nova (planta de paredes, cotas e 3D com o mesmo número)
    for (const p of P) if (p.b > p.a) { p.b = p.a + p.larg + r.folga; p.comp = p.b - p.a; }
  }
  return { paineis: P, vaos: VI };
}

// chave da numeração fixa: pavimento, direção, eixo e pontas do painel (painel que mudou de lugar ou de tamanho ganha número novo)
export const chaveNumParede = (p: Painel) => `${p.pav}|${p.o}|${p.c.toFixed(2)}|${Math.min(p.a, p.b).toFixed(2)}|${Math.max(p.a, p.b).toFixed(2)}`;
export function numerar(P: Painel[], ordemPav: string[], fixa?: Record<string, number>) {
  let n = 0;
  const seq: Painel[] = [];
  for (const pav of ordemPav) {
    const ps = P.filter(p => p.pav === pav).sort((p, q) => {
      const cy = (x: Painel) => x.o === 'H' ? x.c : (x.a + x.b) / 2, cx = (x: Painel) => x.o === 'H' ? (x.a + x.b) / 2 : x.c;
      return Math.round(-cy(p)) - Math.round(-cy(q)) || cx(p) - cx(q);
    });
    for (const p of ps) { p.num = ++n; seq.push(p); }
  }
  // numeração fixa (etiquetas já impressas): painel igual mantém o número; painel novo ganha número depois do maior
  if (fixa && Object.keys(fixa).length) {
    let prox = Math.max(0, ...Object.values(fixa));
    const usados = new Set<number>();
    for (const p of seq) { const f = fixa[chaveNumParede(p)]; p.num = f && !usados.has(f) ? f : 0; if (p.num) usados.add(p.num); }
    for (const p of seq) if (!p.num) p.num = ++prox;
  }
  return P.sort((a, b) => a.num - b.num);
}

// quadro de quantitativos: área e volume de concreto por pavimento (paredes e lajes)
// painel com alvéolos de isopor: espessura = isopor + capeamento em cima e embaixo; na largura cabem
// floor(largura / (isopor + espaço)) isopores, cada um correndo o comprimento do painel (paredes: a altura).
// Porta/janela não leva isopor nem concreto; as sobras das barras são usadas (em cima das janelas, nas lajes),
// então as barras saem do total de metros, sem perda
export interface LinhaQuant { pav: string; item: 'Paredes' | 'Lajes'; qtd: number; area: number; aberturas: number; esp: number; bruto: number; isoporM: number; isoporPecas: number; isoporM3: number; concreto: number; isoporPerda: number; concretoPerda: number }
export function quantitativos(pavs: Pavimento[], P: Painel[], PL: { pav: string; amb: string; comp: number; larg: number; dente?: Box; furos?: Box[] }[], r: Regras, espAmb: (p: { amb: string; x0?: number; y0?: number }) => number | undefined = () => undefined): LinhaQuant[] & { barras: number; barrasPerda: number } {
  const out: LinhaQuant[] = [];
  const il = r.isoporLarg ?? 0.12, ia = r.isoporAlt ?? 0.09, ic = r.isoporComp ?? 4, ie = r.isoporEspaco ?? 0.03, cap = r.capeamento ?? 0.025;
  const k = 1 + (r.perda ?? 10) / 100;
  const esp = ia + 2 * cap, passo = il + ie, nIso = (w: number) => Math.max(0, Math.floor(w / passo + 1e-6));
  const linha = (pav: string, item: LinhaQuant['item'], xs: { larg: number; comp: number; area: number; furos: { w: number; h: number }[] }[], e = esp) => {
    let area = 0, ab = 0, iso = 0;
    for (const x of xs) {
      area += x.area; iso += nIso(x.larg) * x.comp;
      for (const f of x.furos) { ab += f.w * f.h; iso -= nIso(f.w) * f.h; }
    }
    const liq = area - ab, isoM3 = iso * il * ia;
    out.push({ pav, item, qtd: xs.length, area, aberturas: ab, esp: e, bruto: liq * e, isoporM: iso, isoporPecas: Math.ceil(iso / ic - 1e-6), isoporM3: isoM3, concreto: liq * e - isoM3,
      isoporPerda: Math.ceil(iso * k / ic - 1e-6), concretoPerda: (liq * e - isoM3) * k });
  };
  for (const pav of pavs) {
    const ps = P.filter(p => p.pav === pav.id);
    if (ps.length) linha(pav.nome, 'Paredes', ps.map(p => ({ larg: p.larg, comp: areaPainel(p) / p.larg, area: areaPainel(p), furos: p.recortes.map(rc => ({ w: rc.w, h: rc.h })) })));
    const ls = PL.filter(p => p.pav === pav.id);
    // uma linha por espessura de laje (ambiente alterado para 16 cm, por exemplo)
    const porEsp = new Map<number, typeof ls>();
    for (const p of ls) { const e = Math.round((espAmb(p) ?? esp) * 1000) / 1000; porEsp.set(e, [...(porEsp.get(e) || []), p]); }
    for (const [e, g] of [...porEsp].sort((a, b) => a[0] - b[0]))
      linha(pav.nome, 'Lajes', g.map(p => ({ larg: p.larg, comp: p.comp, area: p.comp * p.larg - (p.dente ? (p.dente.x1 - p.dente.x0) * (p.dente.y1 - p.dente.y0) : 0) - (p.furos ?? []).reduce((t, f) => t + (f.x1 - f.x0) * (f.y1 - f.y0), 0), furos: [] })), e);
  }
  const total = out.reduce((s, l) => s + l.isoporM, 0);
  return Object.assign(out, { barras: Math.ceil(total / ic - 1e-6), barrasPerda: Math.ceil(total * k / ic - 1e-6) });
}

// orçamento: área cheia das paredes (comprimento de eixo a eixo × pé-direito, sem descontar portas, janelas
// nem a folga dos painéis) e área das lajes, por pavimento
export interface LinhaOrc { pav: string; paredes: number; lajes: number }
export function orcamentoAreas(pavs: Pavimento[], ts: Trecho[], PL: { pav: string; comp: number; larg: number; dente?: Box; furos?: Box[] }[]): LinhaOrc[] {
  return pavs.map(p => ({
    pav: p.nome,
    paredes: ts.filter(t => t.pav === p.id).reduce((s, t) => {
      // de eixo a eixo: a ponta que para na face da parede perpendicular vai até o eixo dela
      const T = ts.filter(q => q.pav === p.id && q.o !== t.o && q.s - 0.12 <= t.c && t.c <= q.e + 0.12);
      const ate = (lim: number, dir: 1 | -1) => T.filter(q => dir * (q.c - lim) > 0 && dir * (q.c - lim) <= 0.3).reduce((m, q) => dir * (q.c - m) > 0 ? q.c : m, lim);
      return s + (ate(t.e, 1) - ate(t.s, -1)) * t.H;
    }, 0),
    lajes: PL.filter(l => l.pav === p.id).reduce((s, l) => s + l.comp * l.larg - (l.dente ? (l.dente.x1 - l.dente.x0) * (l.dente.y1 - l.dente.y0) : 0) - (l.furos ?? []).reduce((t, f) => t + (f.x1 - f.x0) * (f.y1 - f.y0), 0), 0),
  })).filter(l => l.paredes > 0 || l.lajes > 0);
}

export function resumo(P: Painel[]) {
  const bruta = P.reduce((s, p) => s + areaPainel(p), 0);
  const rec = P.reduce((s, p) => s + p.recortes.reduce((t, r) => t + r.w * r.h, 0), 0);
  return { qtd: P.length, bruta, recortes: rec, liquida: bruta - rec };
}

  // canto em L com pilar: os dois painéis param a r.pilarCantoL (ex.: 0,19) da face de fora da outra parede
export function pilarCantoL(P: Painel[], todos: Trecho[], r: Regras) {
  if (r.pilarCantoL && r.pilarCantoL > 0) {
    const pc = r.pilarCantoL, fim = (p: Painel) => p.a + p.larg;
    for (const p of P) {
      for (const lado of [0, 1] as const) {
        const e = lado ? fim(p) : p.a;
        const tt = todos, tp = tt.find(t => t.id === p.trecho);
        if (!tp || Math.abs((lado ? tp.e : tp.s) - e) > 0.3) continue;
        const q = P.find(x => {
          if (x === p || x.pav !== p.pav || x.o === p.o || Math.abs(x.c - e) > 0.3) return false;
          if (!(Math.abs(x.a - p.c) < 0.35 || Math.abs(fim(x) - p.c) < 0.35)) return false;
          const tq = tt.find(t => t.id === x.trecho);   // L de verdade: as duas paredes terminam no canto
          return !!tq && Math.min(Math.abs(tq.s - p.c), Math.abs(tq.e - p.c)) <= 0.3;
        });
        if (!q) continue;
        const meia = 0.075; 
        if (lado) { const novo = q.c + meia - pc; if (novo < e + 0.05) { p.larg = novo - p.a; p.b = p.a + p.larg + r.folga; p.comp = p.b - p.a; } }
        else { const novo = q.c - meia + pc; if (novo > e - 0.05) { const d = novo - p.a; p.a = novo; p.larg -= d; p.comp = p.b - p.a; for (const rc of p.recortes) rc.dl -= d; } }
      }
    }
  }
  // encontro (T) com junta fora do padrão (ex.: na mudança de altura): os dois painéis ficam a pilarCantoL/2 do eixo da parede que chega
  if (r.pilarCantoL && r.pilarCantoL > 0) {
    const pc = r.pilarCantoL, lin = new Map<string, Painel[]>();
    for (const p of P) { const k = `${p.pav}|${p.o}|${Math.round(p.c * 20)}`; (lin.get(k) ?? lin.set(k, []).get(k)!).push(p); }
    for (const ps of lin.values()) {
      ps.sort((x, y) => x.a - y.a);
      for (let i = 0; i < ps.length - 1; i++) {
        const p = ps[i], q = ps[i + 1], f = p.a + p.larg, gap = q.a - f;
        if (gap > 0.4 || Math.abs(gap - pc) < 0.005) continue;
        const x = todos.find(t => t.pav === p.pav && t.o !== p.o && t.c > f - 0.12 && t.c < q.a + 0.12 && Math.min(Math.abs(t.s - p.c), Math.abs(t.e - p.c)) < 0.3)
          ?? P.find(t => t.pav === p.pav && t.o !== p.o && t.c > f - 0.12 && t.c < q.a + 0.12 && Math.min(Math.abs(t.a - p.c), Math.abs(t.a + t.larg - p.c)) < 0.35);
        if (!x) continue;
        const na = x.c - pc / 2, nb = x.c + pc / 2;
        if (p.recortes.some(rc => p.a + rc.dl + rc.w > na) || q.recortes.some(rc => q.a + rc.dl < nb)) continue;
        p.larg = na - p.a; p.b = p.a + p.larg + r.folga; p.comp = p.b - p.a;
        const d = nb - q.a; q.a = nb; q.larg -= d; for (const rc of q.recortes) rc.dl -= d; q.comp = q.b - q.a;
      }
    }
  }
}
