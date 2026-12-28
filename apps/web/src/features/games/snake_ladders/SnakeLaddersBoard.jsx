import { useEffect, useRef } from 'react';
import { squareToGrid } from './boardView.js';

const TOKEN_COLORS = ['#6d5bea', '#f07852', '#20a88b', '#e2a52f', '#297bd1', '#d64e8b', '#7b8d3c', '#8b61be'];

function drawBoard(scene, state, width, height, previousState = null, reducedMotion = false) {
  scene.children.removeAll(true);
  const padding = Math.max(12, width * 0.025);
  const tokenLane = Math.max(22, Math.min(38, height * 0.055));
  const boardSize = Math.min(width - padding * 2, height - padding * 2 - tokenLane);
  const x0 = (width - boardSize) / 2;
  const y0 = Math.max(padding, (height - boardSize - tokenLane) / 2);
  const cell = boardSize / 10;
  const addText = (text, x, y, style = {}) => scene.add.text(x, y, text, {
    fontFamily: 'Inter, Arial, sans-serif', fontSize: `${Math.max(9, Math.min(15, cell * 0.22))}px`,
    color: '#526078', fontStyle: '700', ...style,
  });

  for (let square = 1; square <= 100; square += 1) {
    const { row, col } = squareToGrid(square);
    const x = x0 + col * cell;
    const y = y0 + row * cell;
    const fill = square === 100 ? 0xd9f4e9 : square === 1 ? 0xe7e3ff : (row + col) % 2 === 0 ? 0xffffff : 0xf0f4fa;
    scene.add.rectangle(x + cell / 2, y + cell / 2, cell - 1.5, cell - 1.5, fill).setStrokeStyle(1, 0xdce3ee, 0.9);
    addText(String(square), x + 4, y + 3, { fontSize: `${Math.max(8, Math.min(12, cell * 0.18))}px`, color: square === 100 ? '#187558' : square === 1 ? '#5544bd' : '#8792a5' });
  }

  const center = (square) => {
    const { row, col } = squareToGrid(square);
    return { x: x0 + (col + 0.5) * cell, y: y0 + (row + 0.5) * cell };
  };
  // Draw the connection art as original Phaser primitives, offset from square centers.
  state.board.ladders.forEach(({ from, to }) => {
    const a = center(from); const b = center(to);
    const dx = b.x - a.x; const dy = b.y - a.y; const length = Math.hypot(dx, dy) || 1;
    const ox = (-dy / length) * Math.max(3, cell * 0.1); const oy = (dx / length) * Math.max(3, cell * 0.1);
    scene.add.line(0, 0, a.x + ox, a.y + oy, b.x + ox, b.y + oy, 0x21a77f, 0.95).setLineWidth(Math.max(2, cell * 0.055));
    scene.add.line(0, 0, a.x - ox, a.y - oy, b.x - ox, b.y - oy, 0x21a77f, 0.95).setLineWidth(Math.max(2, cell * 0.055));
    for (let step = 1; step <= 4; step += 1) {
      const ratio = step / 5;
      const cx = a.x + dx * ratio; const cy = a.y + dy * ratio;
      scene.add.line(0, 0, cx - ox, cy - oy, cx + ox, cy + oy, 0x21a77f, 0.95).setLineWidth(Math.max(1.5, cell * 0.04));
    }
  });
  state.board.snakes.forEach(({ from, to }, index) => {
    const a = center(from); const b = center(to);
    const midX = (a.x + b.x) / 2 + (index % 2 ? cell * 0.18 : -cell * 0.18);
    const midY = (a.y + b.y) / 2;
    const curve = scene.add.graphics();
    curve.lineStyle(Math.max(3, cell * 0.09), 0xd85b63, 0.95);
    curve.beginPath(); curve.moveTo(a.x, a.y); curve.lineTo(midX, midY); curve.lineTo(b.x, b.y); curve.strokePath();
    scene.add.circle(a.x, a.y, Math.max(4, cell * 0.12), 0xd85b63).setStrokeStyle(1, 0xffffff);
  });

  const latestAction = state.actionHistory?.at(-1);
  state.players.forEach((player, playerIndex) => {
    const group = state.players.filter((candidate) => candidate.position === player.position);
    const offsetIndex = group.findIndex((candidate) => candidate.memberId === player.memberId);
    const angle = (Math.PI * 2 * offsetIndex) / Math.max(1, group.length);
    const radius = Math.min(cell * 0.18, 7);
    const finalPoint = player.position > 0 ? center(player.position) : {
      x: x0 + (playerIndex + 0.5) * (boardSize / 8), y: y0 + boardSize + tokenLane * 0.55,
    };
    const finalX = finalPoint.x + (player.position > 0 ? Math.cos(angle) * radius : 0);
    const finalY = finalPoint.y + (player.position > 0 ? Math.sin(angle) * radius : 0);
    const previousPlayer = previousState?.players?.find((candidate) => candidate.memberId === player.memberId);
    const animateThisMove = Boolean(previousPlayer && latestAction?.memberId === player.memberId
      && Number(previousState.actionCount ?? 0) < Number(state.actionCount ?? 0)
      && latestAction.from === previousPlayer.position && latestAction.to === player.position
      && !latestAction.overshoot && !reducedMotion);
    const startPoint = animateThisMove && latestAction.from > 0 ? center(latestAction.from) : finalPoint;
    const startX = animateThisMove && latestAction.from > 0 ? startPoint.x + Math.cos(angle) * radius : finalPoint.x;
    const startY = animateThisMove && latestAction.from > 0 ? startPoint.y + Math.sin(angle) * radius : finalPoint.y;
    const token = scene.add.container(animateThisMove ? startX : finalX, animateThisMove ? startY : finalY).setDepth(30 + playerIndex);
    const tokenCircle = scene.add.circle(0, 0, Math.max(4, cell * 0.19), TOKEN_COLORS[playerIndex % TOKEN_COLORS.length]).setStrokeStyle(2, 0xffffff);
    const tokenLabel = scene.add.text(0, 0, String(player.seatNumber), {
      fontFamily: 'Inter, Arial, sans-serif', color: '#ffffff', fontSize: `${Math.max(7, cell * 0.13)}px`, fontStyle: '900',
    }).setOrigin(0.5);
    token.add([tokenCircle, tokenLabel]);
    if (animateThisMove) {
      const landed = center(latestAction.landed);
      const landedX = landed.x + Math.cos(angle) * radius;
      const landedY = landed.y + Math.sin(angle) * radius;
      const moveToken = () => scene.tweens.add({
        targets: token, x: landedX, y: landedY, duration: 340, ease: 'Sine.easeOut',
        onComplete: () => {
          if (latestAction.connection && latestAction.connectionTo) {
            scene.tweens.add({ targets: token, x: finalX, y: finalY, duration: latestAction.connection === 'ladder' ? 520 : 650, ease: latestAction.connection === 'ladder' ? 'Cubic.easeOut' : 'Sine.easeIn' });
          }
        },
      });
      if (latestAction.from === 0) {
        const offBoardY = y0 + boardSize + tokenLane * 0.55;
        token.setPosition(finalPoint.x, offBoardY);
      }
      moveToken();
      if (latestAction.won) scene.tweens.add({ targets: tokenCircle, scale: 1.5, yoyo: true, repeat: 2, duration: 220 });
    }
  });

  scene.add.rectangle(x0, y0, boardSize, boardSize).setOrigin(0).setFillStyle(0xffffff, 0).setStrokeStyle(2, 0xcbd5e3);
}

export default function SnakeLaddersBoard({ state, animateVersion = null, reducedMotion = false }) {
  const mountRef = useRef(null);
  const stateRef = useRef(state);
  const settingsRef = useRef({ reducedMotion });
  const resizeObserverRef = useRef(null);
  const sceneReadyRef = useRef(null);
  stateRef.current = state;
  settingsRef.current = { reducedMotion };

  useEffect(() => {
    let cancelled = false;
    let game;
    const mount = mountRef.current;
    if (!mount) return undefined;
    import('phaser').then(({ default: Phaser }) => {
      if (cancelled || !mount) return;
      class BoardScene extends Phaser.Scene {
        constructor() { super('SnakeLaddersBoard'); }
        create() {
          this.cameras.main.setBackgroundColor('#e8edf5');
          this.lastDrawState = stateRef.current;
          this.draw = (animate = false) => {
            const currentState = stateRef.current;
            drawBoard(this, currentState, this.scale.width, this.scale.height, animate ? this.lastDrawState : null, settingsRef.current.reducedMotion);
            this.lastDrawState = currentState;
          };
          sceneReadyRef.current = (animate = false) => this.draw(animate);
          this.draw(false);
          this.scale.on('resize', () => this.draw(false));
        }
      }
      game = new Phaser.Game({
        type: Phaser.AUTO, parent: mount, width: 720, height: 720, backgroundColor: '#e8edf5',
        scene: [BoardScene],
        scale: { mode: Phaser.Scale.RESIZE, width: 720, height: 720, autoCenter: Phaser.Scale.CENTER_BOTH },
        render: { antialias: true, pixelArt: false, transparent: false },
        audio: { noAudio: true },
      });
      resizeObserverRef.current = new ResizeObserver(() => {
        if (!game || !mount) return;
        const { width, height } = mount.getBoundingClientRect();
        if (width && height) game.scale.resize(width, height);
      });
      resizeObserverRef.current.observe(mount);
    }).catch((error) => console.error('Could not load the Snake & Ladders board:', error));
    return () => {
      cancelled = true;
      resizeObserverRef.current?.disconnect();
      resizeObserverRef.current = null;
      game?.destroy(true);
      sceneReadyRef.current = null;
    };
  }, []);

  useEffect(() => {
    const shouldAnimate = animateVersion !== null && Number(animateVersion) === Number(state.actionCount);
    sceneReadyRef.current?.(shouldAnimate);
  }, [state, animateVersion]);

  useEffect(() => {
    sceneReadyRef.current?.(false);
  }, [reducedMotion]);

  return <div className="snake-board-frame" aria-label="Snake and Ladders board with squares 1 to 100">
    <div ref={mountRef} className="snake-board-canvas" />
    <div className="snake-board-overlay" aria-hidden="true"><span>START</span><span>FINISH</span></div>
  </div>;
}
