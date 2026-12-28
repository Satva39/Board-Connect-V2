import { forwardRef } from 'react';
import clsx from 'clsx';
import { LoaderCircle } from 'lucide-react';

const styles = {
  primary: 'btn-primary',
  secondary: 'btn-secondary',
  ghost: 'btn-ghost',
  danger: 'btn-danger',
  dark: 'btn-dark',
};

const Button = forwardRef(function Button({ variant = 'primary', size = 'md', loading = false, block = false, className, children, disabled, ...props }, ref) {
  return (
    <button ref={ref} className={clsx('btn', styles[variant] || styles.primary, `btn-${size}`, block && 'btn-block', className)} disabled={disabled || loading} {...props}>
      {loading ? <LoaderCircle className="spin" size={17} /> : null}
      {children}
    </button>
  );
});

export default Button;
