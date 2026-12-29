import { useEffect, useRef, useState } from 'react';
import { squareToGrid } from './boardView.js';
import './snake3d.css';

export const TOKEN_COLORS = ['#1e6fe0', '#e0342c', '#f2b01e', '#1c9e4b', '#8b46c9', '#ec5f9d', '#14a7b5', '#f26f21'];
const SKINS = [['#2fae45', '#c9ef5a'], ['#d9482f', '#ffd25a'], ['#7a47bd', '#f0b3ff'], ['#1c8f9c', '#b7f4e6']];
const DICE_MS = 500;
const point = (square) => { const { row, col } = squareToGrid(square); return { x: col * 100 + 50, y: row * 100 + 50 }; };
const home = (index) => ({ x: 28 + (index % 4) * 24, y: 962 - Math.floor(index / 4) * 30 });
const rest = (square, index) => (square ? point(square) : home(index));
const snakePath = (from, to) => {
  const a = point(from); const b = point(to);
  const dx = b.x - a.x; const dy = b.y - a.y; const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * 75; const ny = (dx / len) * 75;
  return `M${a.x} ${a.y} C${a.x + dx / 3 + nx} ${a.y + dy / 3 + ny} ${a.x + (dx * 2) / 3 - nx} ${a.y + (dy * 2) / 3 - ny} ${b.x} ${b.y}`;
};

function Snake({ from, to, index, bite }) {
  const d = snakePath(from, to); const a = point(from); const [skin, spot] = SKINS[index % SKINS.length];
  const angle = (Math.atan2(a.y - point(to).y, a.x - point(to).x) * 180) / Math.PI;
  return <g fill="none" strokeLinecap="round">
    <path d={d} stroke="#000" strokeOpacity=".28" strokeWidth="30" transform="translate(8 11)" />
    <path d={d} stroke="#173018" strokeWidth="29" /><path d={d} stroke={skin} strokeWidth="23" />
    <path d={d} stroke={spot} strokeWidth="10" strokeDasharray="2 26" />
    <path d={d} stroke="#fff" strokeOpacity=".35" strokeWidth="5" transform="translate(-4 -4)" />
    <g transform={`translate(${a.x} ${a.y}) rotate(${angle}) scale(${1 + 0.6 * (bite?.open ?? 0)})`}>
      {bite && <g transform={`translate(30 0) scale(${bite.open})`}><ellipse rx="20" ry="26" fill="#7d0a18" stroke="#173018" strokeWidth="4" /><path d="M-4-23L4-6L10-21ZM-4 23L4 6L10 21Z" fill="#fff" /></g>}
      <path d="M26 0h22l12-8M48 0l12 8" stroke="#d3122b" strokeWidth="4" />
      <ellipse cx="8" rx="30" ry="23" fill={skin} stroke="#173018" strokeWidth="4" />
      {[-10, 10].map((y) => <g key={y}><circle cx="16" cy={y} r="7" fill="#fff" /><circle cx="18" cy={y} r="3.5" fill="#111" /></g>)}
    </g>
  </g>;
}

function Ladder({ from, to }) {
  const a = point(from); const b = point(to);
  const len = Math.hypot(b.x - a.x, b.y - a.y); const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  const rungs = Array.from({ length: Math.floor(len / 34) }, (_, i) => 22 + i * 34);
  const shape = (color, width) => <g stroke={color} strokeWidth={width} strokeLinecap="round">
    {rungs.map((x) => <line key={x} x1={x} x2={x} y1="-23" y2="23" />)}
    <line x2={len} y1="-24" y2="-24" /><line x2={len} y1="24" y2="24" />
  </g>;
  return <g transform={`translate(${a.x} ${a.y})`}>
    <g transform={`translate(9 12) rotate(${angle})`} opacity=".25">{shape('#000', 11)}</g>
    <g transform={`rotate(${angle})`}>{shape('#6b3b10', 13)}{shape('#e3a345', 7)}</g>
  </g>;
}

function Pawn({ x, y, lift = 0, scale = 1, color, label, active }) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <ellipse cy="18" rx={26 - lift / 6} ry="10" fill="#000" opacity=".35" />
    {active && <ellipse cy="18" rx="34" ry="15" fill="none" stroke="#fff" strokeWidth="5" className="sl-ring" />}
    <g transform={`translate(0 ${-lift})`} stroke="#1a1020" strokeWidth="3">
      <path d="M-23 18Q-9 2-10-24H10Q9 2 23 18Q0 30-23 18Z" fill={color} />
      <circle cy="-34" r="17" fill={color} />
      <circle cx="-6" cy="-40" r="5" fill="#fff" opacity=".7" stroke="none" />
      <text y="14" textAnchor="middle" fontSize="20" fontWeight="800" fill="#fff" stroke="none">{label}</text>
    </g>
  </g>;
}

export default function SnakeLaddersBoard({ state, moving, activeId }) {
  return <div className="snake-board-frame">
    <div className="snake-board-canvas">
      <svg viewBox="0 0 1000 1000" role="img" aria-label="Snakes and Ladders board">
        {Array.from({ length: 100 }, (_, i) => {
          const n = i + 1; const { row, col } = squareToGrid(n);
          return <g key={n}>
            <rect x={col * 100} y={row * 100} width="100" height="100" fill={n === 100 ? '#ffd44d' : (row + col) % 2 ? '#f0b6b0' : '#fff3e4'} stroke="#b8655f" strokeWidth="2" />
            <text x={col * 100 + 8} y={row * 100 + 28} fontSize="24" fontWeight="800" fill="#4a1c24">{n}</text>
          </g>;
        })}
        {state.board.ladders.map((item) => <Ladder key={item.from} {...item} />)}
        {state.board.snakes.map((item, i) => <Snake key={item.from} index={i} {...item} bite={moving?.bite?.from === item.from ? moving.bite : null} />)}
        {state.players.map((p, i) => {
          const here = state.players.filter((q) => q.position === p.position);
          const slot = here.findIndex((q) => q.memberId === p.memberId);
          const spread = p.position && here.length > 1 ? { x: ((slot % 3) - 1) * 24, y: Math.floor(slot / 3) * 22 - 8 } : { x: 0, y: 0 };
          const base = rest(p.shown, i);
          const at = moving?.id === p.memberId ? moving : { x: base.x + spread.x, y: base.y + spread.y };
          return { key: p.memberId, at, color: TOKEN_COLORS[i % 8], label: p.seatNumber, active: p.memberId === activeId };
        }).sort((a, b) => a.at.y - b.at.y).map(({ key, at, ...rest_ }) => <Pawn key={key} x={at.x} y={at.y} lift={at.lift} scale={at.scale} {...rest_} />)}
        {moving?.bite?.lump && <circle cx={moving.bite.lump.x} cy={moving.bite.lump.y} r="27" fill={SKINS[moving.bite.skin][0]} stroke="#173018" strokeWidth="5" />}
        {moving?.bite?.open > 0 && <g transform={`translate(${Math.min(850, Math.max(150, point(moving.bite.from).x))} ${Math.max(70, point(moving.bite.from).y - 75)})`}>
          <text textAnchor="middle" fontSize="64" fontWeight="900" fill="#fff" stroke="#b3001e" strokeWidth="12" paintOrder="stroke">CHOMP!</text>
        </g>}
      </svg>
    </div>
  </div>;
}

/** Replays each server-confirmed roll in order: dice, square-by-square hops, then ladder or snake. */
export function useMoveReplay(state, rolledAt) {
  const positions = () => Object.fromEntries((state?.players ?? []).map((p) => [p.memberId, p.position]));
  const [view, setView] = useState(() => ({ positions: positions(), moving: null, entry: state?.actionHistory?.at(-1), rolling: false, busy: false }));
  const seen = useRef(Number(state?.actionCount ?? 0));
  const queue = useRef([]); const running = useRef(false); const alive = useRef(true); const latest = useRef(state);
  latest.current = state;
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (!state) return;
    const fresh = state.actionHistory.filter((e) => e.version > seen.current);
    const gap = Number(state.actionCount) - seen.current;
    seen.current = Number(state.actionCount);
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (still || gap !== fresh.length || gap > 8 || !gap) {
      if (!running.current) setView({ positions: positions(), moving: null, entry: state.actionHistory.at(-1), rolling: false, busy: false });
      return;
    }
    queue.current.push(...fresh);
    if (running.current) return;
    running.current = true;
    const wait = (ms) => new Promise((done) => setTimeout(done, ms));
    const tween = (id, ms, at) => new Promise((done) => {
      const start = performance.now();
      const frame = (now) => {
        const t = Math.min(1, (now - start) / ms);
        if (!alive.current) return done();
        setView((v) => ({ ...v, moving: { id, ...at(t) } }));
        return t < 1 ? requestAnimationFrame(frame) : done();
      };
      requestAnimationFrame(frame);
    });
    (async () => {
      while (queue.current.length && alive.current) {
        const e = queue.current.shift(); const id = e.memberId;
        const index = latest.current.players.findIndex((p) => p.memberId === id);
        setView((v) => ({ ...v, entry: e, rolling: true, busy: true, positions: { ...v.positions, [id]: e.from } }));
        // One fixed spin: time already spent waiting for the server counts towards it.
        const spent = rolledAt.current ? performance.now() - rolledAt.current : 0;
        rolledAt.current = 0;
        await wait(Math.max(0, DICE_MS - spent));
        setView((v) => ({ ...v, rolling: false }));
        if (!e.overshoot) {
          for (let square = e.from + 1; square <= e.landed; square += 1) {
            const a = rest(square - 1, index); const b = point(square);
            await tween(id, 210, (t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, lift: Math.sin(Math.PI * t) * 45 }));
          }
          if (e.connection) {
            await wait(250);
            const a = point(e.landed); const b = point(e.to);
            if (e.connection === 'snake') {
              const from = e.landed;
              const skin = latest.current.board.snakes.findIndex((s) => s.from === from) % SKINS.length;
              const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
              path.setAttribute('d', snakePath(e.landed, e.to));
              const length = path.getTotalLength();
              // strike: jaws open and the pawn shakes
              await tween(id, 700, (t) => ({ x: a.x + Math.sin(t * 40) * 9, y: a.y, bite: { from, open: Math.sin(Math.PI * Math.min(1, t * 1.1)) || 0.01 } }));
              // swallow
              await tween(id, 300, (t) => ({ ...a, scale: 1 - t, bite: { from, open: 1 - t } }));
              // a lump travels down the body
              await tween(id, 1000, (t) => { const p = path.getPointAtLength(length * t); return { x: p.x, y: p.y, scale: 0, bite: { from, open: 0, skin, lump: { x: p.x, y: p.y } } }; });
              // pop out at the tail
              await tween(id, 300, (t) => ({ ...b, scale: t, lift: Math.sin(Math.PI * t) * 40 }));
            } else {
              await tween(id, 900, (t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }));
            }
          }
        }
        setView((v) => ({ ...v, moving: null, positions: { ...v.positions, [id]: e.to } }));
        await wait(300);
      }
      running.current = false;
      if (alive.current) setView((v) => ({ ...v, busy: false, positions: Object.fromEntries(latest.current.players.map((p) => [p.memberId, p.position])) }));
    })();
  }, [state]);
  return view;
}
