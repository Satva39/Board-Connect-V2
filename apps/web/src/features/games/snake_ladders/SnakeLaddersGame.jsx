import { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, Trophy, ArrowLeft } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../../../lib/api.js';
import { Link } from 'react-router-dom';
import SnakeLaddersBoard, { TOKEN_COLORS, useMoveReplay } from './SnakeLaddersBoard.jsx';

const PLACE = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

function describeEntry(entry) {
  if (entry.won) return `${entry.displayName} reached 100 and finished ${PLACE[(entry.rank ?? 1) - 1]}.`;
  if (entry.overshoot) return `${entry.displayName} rolled ${entry.roll}; needed an exact roll to finish, so stayed on ${entry.from}.`;
  if (entry.connection === 'ladder') return `${entry.displayName} rolled ${entry.roll}: climbed ${entry.connectionFrom} → ${entry.connectionTo}.`;
  if (entry.connection === 'snake') return `${entry.displayName} rolled ${entry.roll}: slid ${entry.connectionFrom} → ${entry.connectionTo}.`;
  return `${entry.displayName} rolled ${entry.roll}: ${entry.from} → ${entry.to}.`;
}

export default function SnakeLaddersGame({ room, initialMatch, user, socket, connected }) {
  const queryClient = useQueryClient();
  const [match, setMatch] = useState(initialMatch);
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState('');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const latestAcceptedVersionRef = useRef(Number(initialMatch?.state_version ?? 0));
  const [animatedVersion, setAnimatedVersion] = useState(null);
  const [rollAnimation, setRollAnimation] = useState(false);
  const audioContextRef = useRef(null);
  const rollTimerRef = useRef(null);
  const publicState = match?.public_state;
  const player = publicState?.players?.find((candidate) => candidate.userId === user?.id);
  const isMyTurn = Boolean(player && publicState?.currentTurnMemberId === player.memberId && publicState?.status === 'in_progress');
  const lastAction = publicState?.actionHistory?.at(-1);
  const rolledAtRef = useRef(0);
  const view = useMoveReplay(publicState, rolledAtRef);

  const refreshSavedState = useCallback(async () => {
    const result = await apiRequest(`/games/${room.id}/state`);
    const version = Number(result.match.state_version);
    if (version > latestAcceptedVersionRef.current) {
      latestAcceptedVersionRef.current = version;
      setMatch(result.match);
      setAnimatedVersion(null);
    }
    return result.match;
  }, [room.id]);


  useEffect(() => {
    if (!socket) return undefined;
    const receive = (nextMatch) => {
      if (nextMatch?.game_id !== 'snake_ladders') return;
      const version = Number(nextMatch.state_version);
      if (version > latestAcceptedVersionRef.current) {
        latestAcceptedVersionRef.current = version;
        setMatch(nextMatch);
        setAnimatedVersion(version);
        setProblem('');
      }
    };
    socket.on('game:state-updated', receive);
    return () => socket.off('game:state-updated', receive);
  }, [socket]);

  useEffect(() => {
    if (socket && connected) void refreshSavedState().catch(() => {});
  }, [socket, connected, refreshSavedState]);

  useEffect(() => () => {
    if (rollTimerRef.current) window.clearTimeout(rollTimerRef.current);
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') void audioContextRef.current.close().catch(() => {});
  }, []);

  const rollDice = async () => {
    if (!isMyTurn || pending || !publicState) return;
    setPending(true);
    rolledAtRef.current = performance.now();
    setProblem('');
    if (soundEnabled && typeof window !== 'undefined') {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) {
        audioContextRef.current ||= new AudioContextClass();
        void audioContextRef.current.resume().catch(() => {});
      }
    }
    const payload = {
      roomId: room.id,
      clientActionId: crypto.randomUUID(),
      expectedVersion: Number(match.state_version),
      action: { type: 'ROLL_DICE' },
    };
    try {
      let result;
      if (socket?.connected) {
        result = await new Promise((resolve, reject) => {
          socket.timeout(12000).emit('game:action', payload, (error, response) => {
            if (error) return reject(new Error('The server did not confirm the roll. Please refresh the saved match.'));
            if (!response?.ok) {
              const rejected = new Error(response?.message || 'The roll was rejected.');
              rejected.code = response?.error;
              rejected.latestVersion = response?.latestVersion;
              rejected.publicState = response?.publicState;
              return reject(rejected);
            }
            resolve(response.result);
          });
        });
      } else {
        result = await apiRequest(`/games/${room.id}/actions`, { method: 'POST', body: JSON.stringify(payload) });
      }
      const acceptedVersion = Number(result.stateVersion);
      if (acceptedVersion > latestAcceptedVersionRef.current) {
        latestAcceptedVersionRef.current = acceptedVersion;
        setMatch({ game_id: 'snake_ladders', public_state: result.publicState, state_version: acceptedVersion, updated_at: new Date().toISOString() });
        setAnimatedVersion(acceptedVersion);
      }
      setRollAnimation(true);
      if (soundEnabled && audioContextRef.current) {
        try {
          const context = audioContextRef.current;
          const oscillator = context.createOscillator();
          const gain = context.createGain();
          oscillator.type = 'sine';
          oscillator.frequency.setValueAtTime(480 + (result.publicState?.actionHistory?.at(-1)?.roll || 1) * 42, context.currentTime);
          gain.gain.setValueAtTime(0.08, context.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.16);
          oscillator.connect(gain); gain.connect(context.destination);
          oscillator.start(); oscillator.stop(context.currentTime + 0.16);
        } catch { /* Sound is optional; gameplay remains available if audio is blocked. */ }
      }
      if (rollTimerRef.current) window.clearTimeout(rollTimerRef.current);
      rollTimerRef.current = window.setTimeout(() => setRollAnimation(false), 520);
      if (result.publicState?.status === 'completed') queryClient.invalidateQueries({ queryKey: ['room', room.id] });
    } catch (error) {
      if (error.code === 'STATE_VERSION_CONFLICT') {
        if (error.publicState) {
          const version = Number(error.latestVersion);
          if (version >= latestAcceptedVersionRef.current) {
            latestAcceptedVersionRef.current = version;
            setAnimatedVersion(null);
            setMatch((current) => ({ ...current, public_state: error.publicState, state_version: version }));
          }
        } else {
          await refreshSavedState();
        }
        setProblem('The match changed on another device. The latest saved board has been restored.');
      } else {
        setProblem(error.message || 'Could not submit the roll.');
      }
    } finally {
      setPending(false);
    }
  };

  if (!publicState) return <div className="snake-game-loading">Restoring the saved Snake & Ladders match…</div>;
  const finishOrder = publicState.finishOrder ?? [];
  const over = publicState.status === 'completed';
  const place = (id) => (view.positions[id] === 100 ? finishOrder.indexOf(id) : -1);
  const standings = [...finishOrder.map((id) => publicState.players.find((p) => p.memberId === id)), ...publicState.players.filter((p) => !finishOrder.includes(p.memberId))];
  const activeId = view.busy ? view.entry?.memberId : publicState.currentTurnMemberId;
  const canRoll = isMyTurn && !view.busy && !pending && connected;
  const players = publicState.players.map((p) => ({ ...p, shown: view.positions[p.memberId] ?? p.position }));
  const message = !connected ? 'Reconnecting… rolling is paused.' : problem || (view.entry ? (view.rolling ? `${view.entry.displayName} is rolling…` : describeEntry(view.entry)) : 'Roll the dice to start.');

  const card = (p) => {
    const index = publicState.players.findIndex((q) => q.memberId === p.memberId);
    const mine = p.userId === user?.id; const active = p.memberId === activeId;
    const value = view.entry?.memberId === p.memberId ? view.entry.roll : (p.lastRoll ?? 1);
    return <div key={p.memberId} className={`sl-card ${active ? 'active' : ''}`} style={{ '--token': TOKEN_COLORS[index % 8] }}>
      <span className="sl-badge">{p.seatNumber}</span>
      <span className="sl-name"><strong>{mine ? 'You' : p.displayName}</strong><small>{place(p.memberId) >= 0 ? `Winner ${place(p.memberId) + 1}` : p.shown ? `Square ${p.shown}` : 'At start'}</small></span>
      {place(p.memberId) < 0 && (mine || active) && <button type="button" className={`sl-die ${mine && canRoll ? 'ready' : ''}`} onClick={mine ? rollDice : undefined} disabled={!mine || !canRoll} aria-label={mine ? 'Roll dice' : `${p.displayName} rolled ${value}`}>
        <span className={`sl-cube face-${value} ${active && (view.rolling || pending) ? 'spin' : ''}`}>
          {[1, 2, 3, 4, 5, 6].map((face) => <span key={face} className={`sl-face f${face}`}>{Array.from({ length: face }, (_, i) => <i key={i} />)}</span>)}
        </span>
      </button>}
    </div>;
  };

  return <div className="sl-table" data-testid="snake-ladders-game">
    <header className="sl-top">
      <Link to="/dashboard" className="sl-icon" aria-label="Back to dashboard"><ArrowLeft size={22} /></Link>
      <p role="status">{message}</p>
      <button className="sl-icon" type="button" onClick={() => setSoundEnabled((value) => !value)} aria-label={soundEnabled ? 'Mute sound' : 'Enable sound'}>{soundEnabled ? <Volume2 size={20} /> : <VolumeX size={20} />}</button>
    </header>
    <aside className="sl-side left">{players.filter((_, i) => i % 2 === 0).map(card)}</aside>
    <main className="sl-stage"><SnakeLaddersBoard state={{ ...publicState, players }} moving={view.moving} activeId={activeId} /></main>
    <aside className="sl-side right">{players.filter((_, i) => i % 2 === 1).map(card)}</aside>
    {over && !view.busy ? <div className="sl-winner"><Trophy size={40} /><h2>Final standings</h2>
      <ol>{standings.map((p, i) => <li key={p.memberId}><span>{i === standings.length - 1 ? 'Loser' : `Winner ${i + 1}`}</span><strong>{p.displayName}</strong></li>)}</ol>
      <Link to="/dashboard">Back to dashboard</Link></div> : null}
  </div>;
}
