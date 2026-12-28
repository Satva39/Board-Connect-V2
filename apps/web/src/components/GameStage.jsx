import { useEffect, useRef } from 'react';
import { Gamepad2 } from 'lucide-react';

export default function GameStage({ gameName }) {
  const mountRef = useRef(null);
  useEffect(() => {
    let game;
    let cancelled = false;

    async function mountGame() {
      const { default: Phaser } = await import('phaser');
      if (cancelled || !mountRef.current) return;

      class WaitingScene extends Phaser.Scene {
        constructor() { super('WaitingScene'); }
        create() {
          this.cameras.main.setBackgroundColor('#172236');
          this.add.text(this.scale.width / 2, this.scale.height / 2 - 10, 'GAME MODULE NOT INSTALLED', {
            fontFamily: 'Arial, sans-serif', fontSize: '18px', color: '#e6efff', fontStyle: 'bold',
          }).setOrigin(0.5);
          this.add.text(this.scale.width / 2, this.scale.height / 2 + 24, 'The board and rules will be added in the dedicated game phase.', {
            fontFamily: 'Arial, sans-serif', fontSize: '12px', color: '#91a2bd', align: 'center',
          }).setOrigin(0.5);
        }
      }

      game = new Phaser.Game({ type: Phaser.AUTO, parent: mountRef.current, width: 900, height: 520, backgroundColor: '#172236', scene: WaitingScene, scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH } });
    }

    void mountGame();
    return () => {
      cancelled = true;
      game?.destroy(true);
    };
  }, [gameName]);
  return <div className="game-stage-wrap"><div className="game-stage-title"><span><Gamepad2 size={17} /> {gameName} board</span><span>Preview area</span></div><div className="game-stage" ref={mountRef} /></div>;
}
