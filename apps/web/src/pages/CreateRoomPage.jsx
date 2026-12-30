import { useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { createRoomSchema, GAME_CATALOG } from '@boardconnect/shared';
import { ArrowLeft, Bot, LockKeyhole, Users } from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { useMutation } from '@tanstack/react-query';
import Button from '../components/Button.jsx';

export default function CreateRoomPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const initialGame = GAME_CATALOG.find((game) => game.id === params.get('gameId')) || GAME_CATALOG[0];
  const form = useForm({ resolver: zodResolver(createRoomSchema), defaultValues: { gameId: initialGame.id, name: `${initialGame.name} room`, mode: 'real_players', maxPlayers: initialGame.players.max, botCount: 0, botDifficulty: 'medium', isPrivate: true, settings: initialGame.id === 'business' ? { roundLimit: 60 } : {} } });
  const gameId = form.watch('gameId');
  const mode = form.watch('mode');
  const maxPlayers = form.watch('maxPlayers');
  const selectedGame = GAME_CATALOG.find((game) => game.id === gameId) || initialGame;
  const { setValue, getValues } = form;
  useEffect(() => {
    setValue('maxPlayers', selectedGame.players.max);
    setValue('name', `${selectedGame.name} room`);
    if (selectedGame.id === 'business' && !getValues('settings.roundLimit')) setValue('settings.roundLimit', 60);
  }, [gameId, selectedGame.name, selectedGame.players.max, setValue, getValues]);
  const create = useMutation({ mutationFn: (values) => apiRequest('/rooms', { method: 'POST', body: JSON.stringify(values) }), onSuccess: ({ room }) => navigate(`/rooms/${room.id}`) });
  const onSubmit = async (values) => {
    try { await create.mutateAsync(values); }
    catch (error) { form.setError('root', { message: error.message }); }
  };

  return <div className="page-container page-section narrow-page"><Link to="/games" className="back-link"><ArrowLeft size={16} /> Back to games</Link><div className="page-heading"><span className="eyebrow">SET UP YOUR TABLE</span><h1>Create a room.</h1><p>Choose your game and how you want to play. You can share the room code once it’s ready.</p></div>
    <form className="form-card room-create-form" onSubmit={form.handleSubmit(onSubmit)}>
      <div className="form-section-title"><span>01</span><div><h2>Choose a game</h2><p>Pick the game everyone will play.</p></div></div>
      <div className="game-select-grid">{GAME_CATALOG.map((game) => <button type="button" key={game.id} onClick={() => form.setValue('gameId', game.id, { shouldValidate: true })} className={`game-select-option ${gameId === game.id ? 'chosen' : ''}`}><span className={`game-select-icon art-${game.accent}`}>{game.icon}</span><span><strong>{game.name}</strong><small>{game.players.min}–{game.players.max} players</small></span><span className="select-check">{gameId === game.id ? '✓' : ''}</span></button>)}</div>
      <div className="form-divider" />
      <div className="form-section-title"><span>02</span><div><h2>Room details</h2><p>Give your room a name and set its player limit.</p></div></div>
      <div className="field-wrap"><label className="field-label" htmlFor="roomName">Room name</label><input className="text-input" id="roomName" {...form.register('name')} maxLength={48} />{form.formState.errors.name ? <span className="field-error">{form.formState.errors.name.message}</span> : null}</div>
      <div className="form-two-col"><div className="field-wrap"><label className="field-label" htmlFor="maxPlayers">Maximum players</label><select className="text-input" id="maxPlayers" {...form.register('maxPlayers', { valueAsNumber: true })}>{Array.from({ length: selectedGame.players.max - selectedGame.players.min + 1 }, (_, index) => selectedGame.players.min + index).map((count) => <option key={count} value={count}>{count} players</option>)}</select>{form.formState.errors.maxPlayers ? <span className="field-error">{form.formState.errors.maxPlayers.message}</span> : null}</div><div className="field-wrap"><label className="field-label">Room visibility</label><label className="toggle-row"><input type="checkbox" {...form.register('isPrivate')} /><span className="toggle-ui" /><span><LockKeyhole size={15} /> Private room</span></label></div></div>
      {selectedGame.id === 'business' ? <div className="business-room-rule-setting"><div className="field-wrap"><label className="field-label" htmlFor="businessRoundLimit">Match length · full rounds</label><select className="text-input" id="businessRoundLimit" value={form.watch('settings.roundLimit') ?? 60} onChange={(event) => form.setValue('settings.roundLimit', Number(event.target.value))}><option value={30}>30 rounds · quick</option><option value={60}>60 rounds · standard</option><option value={90}>90 rounds · extended</option><option value={120}>120 rounds · long</option><option value={200}>200 rounds · marathon</option></select><small>Default is 60. At the limit, active players are ranked by net worth, cash, asset count and seat order.</small></div></div> : null}
      <div className="form-divider" />
      <div className="form-section-title"><span>03</span><div><h2>Who’s playing?</h2><p>Mix friends and bots, or choose one kind of opponent.</p></div></div>
      <div className="mode-grid">{[{ id: 'real_players', name: 'Real players', desc: 'Invite friends or other players', icon: <Users /> }, { id: 'mixed', name: 'Mix it up', desc: 'Real players plus optional bots', icon: <Users /> }, { id: 'bots', name: 'Play with bots', desc: 'Practice with computer opponents', icon: <Bot /> }].map((item) => <button type="button" key={item.id} onClick={() => { form.setValue('mode', item.id, { shouldValidate: true }); if (item.id === 'bots' && form.getValues('botCount') < 1) form.setValue('botCount', 1, { shouldValidate: true }); if (item.id === 'real_players') form.setValue('botCount', 0, { shouldValidate: true }); }} className={`mode-option ${mode === item.id ? 'chosen' : ''}`}><span>{item.icon}</span><strong>{item.name}</strong><small>{item.desc}</small></button>)}</div>
      {mode !== 'real_players' ? <div className="form-two-col bot-settings"><div className="field-wrap"><label className="field-label" htmlFor="botCount">Number of bots</label><select className="text-input" id="botCount" {...form.register('botCount', { valueAsNumber: true })}>{(mode === 'mixed' ? Array.from({ length: maxPlayers }, (_, index) => index) : Array.from({ length: Math.max(1, maxPlayers - 1) }, (_, index) => index + 1)).map((count) => <option key={count} value={count}>{count} {count === 1 ? 'bot' : 'bots'}</option>)}</select>{form.formState.errors.botCount ? <span className="field-error">{form.formState.errors.botCount.message}</span> : null}</div><div className="field-wrap"><label className="field-label" htmlFor="botDifficulty">Bot difficulty</label><select className="text-input" id="botDifficulty" {...form.register('botDifficulty')}><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option><option value="impossible">Impossible</option></select></div></div> : null}
      {selectedGame.id === 'snake_ladders' && mode !== 'real_players' ? <p className="snake-bot-setup-note">For Snake &amp; Ladders, the level changes the dice odds: easier levels give you fewer snake bites and more ladders, and bots get the opposite.</p> : null}
      {form.formState.errors.root || create.error ? <div className="form-alert">{form.formState.errors.root?.message || create.error?.message}</div> : null}
      <div className="form-actions"><Link to="/games" className="btn btn-ghost">Cancel</Link><Button type="submit" size="lg" loading={create.isPending}>Create room <span aria-hidden="true">→</span></Button></div>
    </form>
  </div>;
}
