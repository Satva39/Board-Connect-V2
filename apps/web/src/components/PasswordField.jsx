import { useState } from 'react';
import { Eye, EyeOff, LockKeyhole } from 'lucide-react';

export default function PasswordField({ label = 'Password', register, error, autoComplete = 'current-password', hint }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="field-wrap">
      <label className="field-label">{label}</label>
      <div className={`input-shell ${error ? 'input-error' : ''}`}>
        <LockKeyhole size={17} className="input-leading-icon" />
        <input type={visible ? 'text' : 'password'} placeholder="Enter your password" autoComplete={autoComplete} {...register} />
        <button type="button" className="icon-button password-toggle" onClick={() => setVisible((value) => !value)} aria-label={visible ? 'Hide password' : 'Show password'} title={visible ? 'Hide password' : 'Show password'}>
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      {error ? <span className="field-error">{error}</span> : hint ? <span className="field-hint">{hint}</span> : null}
    </div>
  );
}
