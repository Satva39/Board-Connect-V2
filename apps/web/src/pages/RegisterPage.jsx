import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { registerSchema } from '@boardconnect/shared';
import { Gamepad2, Mail, UserRound } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.js';
import PasswordField from '../components/PasswordField.jsx';
import Button from '../components/Button.jsx';

export default function RegisterPage() {
  const { register: registerUser } = useAuth();
  const navigate = useNavigate();
  const form = useForm({ resolver: zodResolver(registerSchema), defaultValues: { username: '', email: '', password: '' } });
  const onSubmit = async (values) => {
    try { await registerUser.mutateAsync(values); navigate('/dashboard', { replace: true }); }
    catch (error) { form.setError('root', { message: error.message }); }
  };

  return <section className="auth-page"><div className="auth-card auth-card-tall"><div className="auth-brand"><span className="brand-mark"><Gamepad2 /></span><span>board<span className="brand-accent">connect</span></span></div><div className="auth-heading"><span className="eyebrow">COME ON IN</span><h1>Let’s get you playing.</h1><p>Create an account and bring your crew together.</p></div>
    <form onSubmit={form.handleSubmit(onSubmit)} className="auth-form" noValidate>
      <div className="field-wrap"><label className="field-label" htmlFor="username">Username</label><div className={`input-shell ${form.formState.errors.username ? 'input-error' : ''}`}><UserRound size={17} className="input-leading-icon" /><input id="username" type="text" placeholder="Choose a player name" autoComplete="username" {...form.register('username')} /></div>{form.formState.errors.username ? <span className="field-error">{form.formState.errors.username.message}</span> : <span className="field-hint">3–24 characters. Letters, numbers and underscores.</span>}</div>
      <div className="field-wrap"><label className="field-label" htmlFor="email">Email address</label><div className={`input-shell ${form.formState.errors.email ? 'input-error' : ''}`}><Mail size={17} className="input-leading-icon" /><input id="email" type="email" placeholder="you@example.com" autoComplete="email" {...form.register('email')} /></div>{form.formState.errors.email ? <span className="field-error">{form.formState.errors.email.message}</span> : null}</div>
      <PasswordField label="Create password" autoComplete="new-password" register={form.register('password')} error={form.formState.errors.password?.message} hint="Use at least 10 characters." />
      {form.formState.errors.root ? <div className="form-alert">{form.formState.errors.root.message}</div> : null}
      <Button type="submit" size="lg" block loading={registerUser.isPending}>Create account <span aria-hidden="true">→</span></Button>
    </form><p className="auth-switch">Already have an account? <Link to="/login">Sign in</Link></p><p className="auth-footnote">Be kind, play fair, and enjoy the game.</p>
  </div><div className="auth-side"><div className="auth-side-content"><span className="auth-side-mark">🎲</span><p className="auth-side-quote">Your next favourite memory might just be one game away.</p><span className="auth-side-caption">MAKE TIME FOR PLAY</span></div></div></section>;
}
