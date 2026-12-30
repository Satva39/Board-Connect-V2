import { useEffect, useRef, useState } from 'react';
import { BUSINESS_BOARD, BUSINESS_GROUPS } from '@boardconnect/shared';

const COLOURS = { start: '#2fbf71', rest: '#8c99ad', skip: '#8c99ad', again: '#38bdf8', event: '#ec5f9d', fee: '#ef5b4c', transport: '#f2b01e' };
const ICONS = { start: '➜', rest: '⛓', skip: '⏸', again: '🎲', event: '?', fee: '💰', transport: '🏛' };
const H = (...c) => c.map((fill, i) => <rect key={i} y={(30 / c.length) * i} width="30" height={30 / c.length} fill={fill} />);
const V = (...c) => c.map((fill, i) => <rect key={i} x={(30 / c.length) * i} width={30 / c.length} height="30" fill={fill} />);
const cross = (fill, width, x = 15) => <path d={`M${x} 0V30M0 15H30`} stroke={fill} strokeWidth={width} />;
const dot = (fill, x, y, r) => <circle cx={x} cy={y} r={r} fill={fill} />;
const FLAGS = {
  uk: [...V('#1f3f8f'), <path key="d" d="M0 0L30 30M30 0L0 30" stroke="#fff" strokeWidth="6" />, <g key="w">{cross('#fff', 10)}{cross('#d31f36', 5)}</g>],
  no: [...V('#ba0c2f'), <g key="c">{cross('#fff', 8, 11)}{cross('#00205b', 4, 11)}</g>],
  au: [...V('#012169'), <path key="d" d="M0 0L13 13M13 0L0 13M6 0V13M0 6H13" stroke="#fff" strokeWidth="2" />, <g key="s">{dot('#fff', 8, 22, 3)}{dot('#fff', 22, 9, 2)}{dot('#fff', 23, 20, 2)}</g>],
  nz: [...V('#012169'), <g key="s">{dot('#d31f36', 21, 9, 2.5)}{dot('#d31f36', 17, 17, 2.5)}{dot('#d31f36', 23, 22, 2.5)}</g>],
  in: [...H('#ff9933', '#fff', '#138808'), <circle key="c" cx="15" cy="15" r="3.5" fill="none" stroke="#000080" strokeWidth="1.5" />],
  de: H('#111', '#d00', '#ffce00'),
  us: [...H('#b22234', '#fff', '#b22234', '#fff', '#b22234', '#fff', '#b22234'), <rect key="c" width="16" height="15" fill="#3c3b6e" />],
  ch: [...V('#d52b1e'), <path key="p" d="M15 7V23M7 15H23" stroke="#fff" strokeWidth="6" />],
  sg: [...H('#ef3340', '#fff'), <g key="m">{dot('#fff', 10, 8, 5)}{dot('#ef3340', 12, 8, 4.5)}</g>],
  ae: [...H('#00843d', '#fff', '#111'), <rect key="b" width="9" height="30" fill="#c8102e" />],
  ca: [...V('#d52b1e', '#fff', '#fff', '#d52b1e'), <g key="l">{dot('#d52b1e', 15, 15, 5)}</g>],
  pt: [...V('#046a38', '#046a38', '#da291c', '#da291c', '#da291c'), <g key="c">{dot('#ffe900', 12, 15, 5)}</g>],
  fr: V('#0055a4', '#fff', '#ef4135'),
  cu: [...H('#002a8f', '#fff', '#002a8f', '#fff', '#002a8f'), <path key="t" d="M0 0L17 15L0 30Z" fill="#cf142b" />],
  lk: [...V('#ffb700', '#8d153a', '#8d153a', '#8d153a'), <rect key="g" x="3" width="3" height="30" fill="#00534e" />],
};
const COUNTRY = { Manchester: 'uk', Oslo: 'no', Melbourne: 'au', Perth: 'au', Wellington: 'nz', Chennai: 'in', Ahmedabad: 'in', Guwahati: 'in', Berlin: 'de', 'Los Angeles': 'us', 'Las Vegas': 'us', Miami: 'us', Zurich: 'ch', Singapore: 'sg', Dubai: 'ae', Ottawa: 'ca', Lisbon: 'pt', Paris: 'fr', Havana: 'cu', Colombo: 'lk' };
const MONUMENT = { 'Great Wall of China': '🧱', Petra: '🏺', 'Christ the Redeemer': '🗿', 'Machu Picchu': '⛰️', 'Chichen Itza': '🛕', Colosseum: '🏟️', 'Taj Mahal': '🕌' };
const SIZE = BUSINESS_BOARD.length;
const grid = (i) => (i <= 10 ? { row: 10, col: 10 - i } : i <= 20 ? { row: 20 - i, col: 0 } : i <= 30 ? { row: 0, col: i - 20 } : { row: i - 30, col: 10 });
const edge = (k) => ({ at: k === 0 ? 0 : 145 + (k - 1) * 90, size: k === 0 || k === 10 ? 145 : 90 });
const box = (i) => { const { row, col } = grid(i); const x = edge(col); const y = edge(row); return { x: x.at, y: y.at, w: x.size, h: y.size }; };
const centre = (i) => { const b = box(i); return { x: b.x + b.w / 2, y: b.y + b.h / 2 }; };
const lines = (name) => name.split(' ').reduce((out, word) => {
  if (out.length && `${out.at(-1)} ${word}`.length <= 9) out[out.length - 1] += ` ${word}`; else out.push(word);
  return out;
}, []).slice(0, 3);
const positionsOf = (state) => Object.fromEntries(state.players.map((p) => [p.memberId, p.position]));

function useAnimatedMoves(state) {
  const [positions, setPositions] = useState(() => positionsOf(state));
  const [moving, setMoving] = useState({});
  const [pops, setPops] = useState([]);
  const previous = useRef(state); const queue = useRef(Promise.resolve()); const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    const before = previous.current; previous.current = state;
    if (before === state) return;
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const changes = state.players.map((p) => ({ p, old: before.players.find((q) => q.memberId === p.memberId) })).filter(({ old }) => old);
    const tween = (id, from, to, ms, height) => new Promise((done) => {
      const a = centre(from); const b = centre(to); const start = performance.now();
      const frame = (now) => {
        const t = Math.min(1, (now - start) / ms);
        if (!alive.current) return done();
        setMoving((m) => ({ ...m, [id]: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, lift: Math.sin(Math.PI * t) * height } }));
        return t < 1 ? requestAnimationFrame(frame) : done();
      };
      requestAnimationFrame(frame);
    });
    queue.current = queue.current.then(async () => {
      for (const { p, old } of changes) {
        const id = p.memberId;
        if (old.position !== p.position && !still) {
          await new Promise((done) => setTimeout(done, 550)); // let the dice land first
          let at = old.position;
          const total = state.lastDiceTotal ?? 0;
          const forward = (p.position - at + SIZE) % SIZE;
          const rolled = before.currentTurnMemberId === id && total > 0 && !(p.position === 10 && state.lastDice?.[0] === state.lastDice?.[1]);
          const hops = rolled ? total : forward <= 12 ? forward : 0;
          for (let n = 0; n < hops; n += 1) { const next = (at + 1) % SIZE; await tween(id, at, next, 190, 55); at = next; }
          if (at !== p.position && hops) await new Promise((done) => setTimeout(done, 900)); // pause on the Chance square
          if (at !== p.position) await tween(id, at, p.position, 700, 160); // card or penalty moves fly across
        }
        setPositions((all) => ({ ...all, [id]: p.position }));
        setMoving((m) => { const rest = { ...m }; delete rest[id]; return rest; });
      }
      const money = changes.filter(({ p, old }) => p.cash !== old.cash).map(({ p, old }) => ({ key: `${p.memberId}-${performance.now()}`, at: p.position, amount: p.cash - old.cash }));
      if (money.length) { setPops(money); setTimeout(() => alive.current && setPops([]), 1600); }
    });
  }, [state]);
  return { positions, moving, pops };
}

export default function BusinessBoard3D({ state, onSelectSpace }) {
  const { positions, moving, pops } = useAnimatedMoves(state);
  const colourOf = Object.fromEntries(state.players.map((p) => [p.memberId, p.tokenColour]));
  const pawns = state.players.filter((p) => p.status === 'active').map((p) => {
    const at = positions[p.memberId] ?? p.position;
    const here = state.players.filter((q) => q.status === 'active' && (positions[q.memberId] ?? q.position) === at);
    const slot = here.findIndex((q) => q.memberId === p.memberId);
    const base = centre(at);
    const spot = moving[p.memberId] ?? { x: base.x + (here.length > 1 ? ((slot % 3) - 1) * 24 : 0), y: base.y + (here.length > 1 ? Math.floor(slot / 3) * 24 - 8 : 0) };
    return { ...p, spot };
  }).sort((a, b) => a.spot.y - b.spot.y);

  return <div className="business-board-frame">
    <svg viewBox="0 0 1100 1100" role="img" aria-label="Interactive 3D-style Business board">
      <defs><clipPath id="biz-round" clipPathUnits="objectBoundingBox"><circle cx=".5" cy=".5" r=".5" /></clipPath><radialGradient id="biz-felt"><stop offset="0" stopColor="#3a2a66" /><stop offset="1" stopColor="#1b1429" /></radialGradient></defs>
      <rect width="1100" height="1100" fill="url(#biz-felt)" />
      <text x="550" y="265" textAnchor="middle" fontSize="92" fontWeight="900" fill="#fff" letterSpacing="6">BUSINESS</text>
      <rect x="480" y="135" width="140" height="60" rx="18" fill="#7c5cff" /><text x="550" y="178" textAnchor="middle" fontSize="40" fontWeight="900" fill="#fff">BC</text>
      <text x="550" y="318" textAnchor="middle" fontSize="32" fontWeight="700" fill="#b8a9e0">Round {state.round}</text>
      {BUSINESS_BOARD.map((space) => {
        const b = box(space.index); const asset = state.assets?.[space.id]; const owner = colourOf[asset?.ownerMemberId];
        const band = space.category === 'district' ? BUSINESS_GROUPS[space.group].colour : COLOURS[space.category] ?? '#536071';
        return <g key={space.id} className="biz-tile" onClick={() => onSelectSpace(space.id)}>
          <rect x={b.x} y={b.y} width={b.w} height={b.h} rx="9" fill={owner ? `${owner}99` : '#2f2547'} stroke="#1b1429" strokeWidth="4" />
          <rect x={b.x + 2} y={b.y + 2} width={b.w - 4} height="22" fill={band} />
          {lines(space.displayName).map((line, i) => <text key={line} x={b.x + b.w / 2} y={b.y + 42 + i * 17} textAnchor="middle" fontSize="16" fontWeight="800" fill="#fff">{line}</text>)}
          <text x={b.x + b.w / 2} y={b.y + b.h - 8} textAnchor="middle" fontSize="16" fontWeight="700" fill="#c9bdf0">{asset?.mortgaged ? 'MORTGAGED' : space.purchasePrice ?? (space.fee ? `-${space.fee}` : '')}</text>
          {ICONS[space.category] && <text x={b.x + b.w / 2} y={b.y + b.h - 26} textAnchor="middle" fontSize="28" fontWeight="900" fill={band}>{MONUMENT[space.displayName] ?? ICONS[space.category]}</text>}
          {COUNTRY[space.displayName] && <svg x={b.w > b.h ? b.x + 8 : b.x + b.w / 2 - 17} y={b.y + b.h - (b.w > b.h ? 36 : 66)} width="32" height="32" viewBox="0 0 30 30">
            <g clipPath="url(#biz-round)">{FLAGS[COUNTRY[space.displayName]]}</g>
          </svg>}
          {owner && <circle cx={b.x + b.w - 13} cy={b.y + 13} r="9" fill={owner} stroke="#fff" strokeWidth="3" />}
          {Array.from({ length: asset?.level === 5 ? 1 : asset?.level ?? 0 }, (_, i) => <g key={`${asset.level}-${i}`} className="biz-house" transform={`translate(${b.x + 5 + i * 21} ${b.y + 3})`}>
            <path d={asset.level === 5 ? 'M0 9L20 0L40 9V24H0Z' : 'M0 9L9 0L18 9V21H0Z'} fill={asset.level === 5 ? '#e0342c' : '#22c55e'} stroke="#fff" strokeWidth="2" />
          </g>)}
        </g>;
      })}
      {pawns.map((p) => <g key={p.memberId} transform={`translate(${p.spot.x} ${p.spot.y})`} pointerEvents="none">
        <ellipse cy="17" rx="23" ry="9" fill="#000" opacity=".35" />
        {p.memberId === state.currentTurnMemberId && <ellipse cy="17" rx="31" ry="13" fill="none" stroke="#f5a300" strokeWidth="6" />}
        <g transform={`translate(0 ${-(p.spot.lift ?? 0)})`} stroke="#1a1020" strokeWidth="3">
          <path d="M-21 17Q-8 2-9-22H9Q8 2 21 17Q0 28-21 17Z" fill={p.tokenColour} /><circle cy="-31" r="16" fill={p.tokenColour} />
          <circle cx="-6" cy="-37" r="5" fill="#fff" opacity=".7" stroke="none" />
          <text y="13" textAnchor="middle" fontSize="19" fontWeight="900" fill="#fff" stroke="none">{p.seatNumber}</text>
        </g>
      </g>)}
      {pops.map((pop) => <text key={pop.key} className="biz-pop" x={centre(pop.at).x} y={centre(pop.at).y - 45} textAnchor="middle" fontSize="44" fontWeight="900" fill={pop.amount > 0 ? '#0d8a3c' : '#d0182b'} stroke="#fff" strokeWidth="8" paintOrder="stroke">{pop.amount > 0 ? '+' : ''}{pop.amount}</text>)}
    </svg>
  </div>;
}
