import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, VolumeX, Dices, Trophy, Wifi, WifiOff, Clock3, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../../../lib/api.js';
import Button from '../../../components/Button.jsx';
import SnakeLaddersBoard from './SnakeLaddersBoard.jsx';

const TOKEN_COLORS = ['#6d5bea', '#f07852', '#20a88b', '#e2a52f', '#297bd1', '#d64e8b', '#7b8d3c', '#8b61be'];
const DIFFICULTY_NOTE = 'Bot difficulty changes response pacing only. Every bot rolls the same fair server-generated die; difficulty never changes dice odds, movement, or board connections.';

function describeEntry(entry) {
  if (entry.won) return `${entry.displayName} reached 100 and won the match.`;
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
  const latestLog = useMemo(() => [...(publicState?.actionHistory || [])].reverse(), [publicState?.actionHistory]);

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
  const currentPlayer = publicState.players.find((candidate) => candidate.memberId === publicState.currentTurnMemberId);
  const winner = publicState.players.find((candidate) => candidate.memberId === publicState.winnerMemberId);

  return <div className="snake-game-layout" data-testid="snake-ladders-game">
    <section className="snake-game-main">
      <div className="snake-game-turnbar">
        <div className="snake-turn-label">
          <span className="snake-turn-dot" />
          <div><small>{publicState.status === 'completed' ? 'MATCH COMPLETE' : 'CURRENT TURN'}</small><strong>{winner ? `${winner.displayName} wins!` : currentPlayer?.displayName || 'Waiting for turn'}</strong></div>
        </div>
        <div className="snake-turn-actions">
          {lastAction ? <span className={`snake-last-roll ${rollAnimation ? 'roll-accepted' : ''}`}><Dices size={16} /> Last roll <b>{lastAction.roll}</b></span> : <span className="snake-last-roll">No roll yet</span>}
          <button className="snake-sound-button" type="button" onClick={() => setSoundEnabled((value) => !value)} aria-label={soundEnabled ? 'Mute sound' : 'Enable sound'} title={soundEnabled ? 'Mute sound' : 'Enable sound'}>{soundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}</button>
        </div>
      </div>
      <SnakeLaddersBoard state={publicState} animateVersion={animatedVersion} reducedMotion={typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true} />
      <div className="snake-game-actionbar">
        <div><strong>{isMyTurn ? 'Your turn to roll' : publicState.status === 'completed' ? 'The match has ended' : `Waiting for ${currentPlayer?.displayName || 'the next player'}`}</strong><small>{player ? `Your token: ${player.position === 0 ? 'Not on the board' : `Square ${player.position}`}` : 'You are viewing this saved match.'}</small></div>
        <Button size="lg" onClick={rollDice} disabled={!isMyTurn || pending || !connected || publicState.status !== 'in_progress'} loading={pending}><Dices size={19} /> Roll dice</Button>
      </div>
      {!connected ? <p className="snake-connection-warning"><WifiOff size={15} /> Reconnecting to the room. Rolling is paused until the server connection returns.</p> : <p className="snake-connection-ok"><Wifi size={15} /> Connected · Accepted moves are saved by the server</p>}
      {problem ? <div role="alert" className="snake-error-message">{problem}</div> : null}
      {winner ? <div className="snake-winner-banner"><Trophy size={22} /><div><strong>{winner.displayName} won Snake & Ladders!</strong><small>The match is saved. All players can review the final board.</small></div></div> : null}
    </section>

    <aside className="snake-game-sidebar">
      <section className="snake-side-card">
        <div className="snake-side-heading"><div><small>THE TABLE</small><h2>Turn order</h2></div><span>{publicState.players.length}/8</span></div>
        <div className="snake-player-list">{publicState.players.map((entry, index) => <div className={`snake-player-row ${entry.memberId === publicState.currentTurnMemberId ? 'active' : ''}`} key={entry.memberId}>
          <span className="snake-player-token" style={{ background: TOKEN_COLORS[index % TOKEN_COLORS.length] }}>{entry.seatNumber}</span>
          <span className="snake-player-name"><strong>{entry.displayName}{entry.userId === user?.id ? ' (you)' : ''}</strong><small>{entry.isBot ? `${entry.botDifficulty || 'medium'} bot` : 'Player'}{entry.memberId === publicState.currentTurnMemberId ? ' · playing' : ''}</small></span>
          <b className="snake-player-position">{entry.position === 0 ? '—' : entry.position}</b>
        </div>)}</div>
      </section>

      <section className="snake-side-card">
        <div className="snake-side-heading"><div><small>GAME ACTIVITY</small><h2>Move log</h2></div><Clock3 size={17} /></div>
        <div className="snake-move-log">{latestLog.length ? latestLog.slice(0, 10).map((entry, index) => <div className="snake-move-entry" key={`${entry.timestamp}-${index}`}><span className={`snake-move-icon ${entry.connection || ''}`}>{entry.connection === 'ladder' ? <ArrowUpRight size={15} /> : entry.connection === 'snake' ? <ArrowDownRight size={15} /> : <Dices size={14} />}</span><p>{describeEntry(entry)}</p></div>) : <p className="snake-log-empty">The first roll will appear here.</p>}</div>
      </section>

      <section className="snake-side-card snake-legend-card">
        <div className="snake-side-heading"><div><small>BOARD GUIDE</small><h2>Legend</h2></div></div>
        <div className="snake-legend-row"><span className="snake-legend-ladder" /> Ladder · climb up</div>
        <div className="snake-legend-row"><span className="snake-legend-snake" /> Snake · slide down</div>
        <div className="snake-legend-row"><span className="snake-legend-start" /> Start · square 1</div>
        <div className="snake-legend-row"><span className="snake-legend-finish" /> Finish · square 100</div>
      </section>

      {room.mode !== 'real_players' ? <section className="snake-side-card snake-bot-note"><strong>Bot settings</strong><p>{DIFFICULTY_NOTE}</p></section> : null}
      <div className="snake-rules-summary"><strong>BoardConnect v1.0</strong><p>Exact 100 to win · No extra turn on six by default · One connection per roll.</p>{publicState.rules.extraTurnOnSix ? <small>Host enabled extra turn on six (up to {publicState.rules.turnLimitPerSeat} rolls per turn).</small> : null}</div>
    </aside>
  </div>;
}
