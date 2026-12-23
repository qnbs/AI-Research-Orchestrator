import React from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

const variantClass: Record<ButtonVariant, string> = {
  primary: 'border-transparent bg-brand-accent text-brand-text-on-accent hover:bg-brand-accent/90',
  secondary: 'border-border bg-surface text-text-primary hover:bg-surface-hover',
  ghost:
    'border-transparent bg-transparent text-text-secondary hover:bg-surface-hover hover:text-text-primary',
  danger: 'border-transparent bg-danger text-background hover:bg-danger/90',
};

const sizeClass: Record<ButtonSize, string> = {
  sm: 'min-h-9 px-3 py-1.5 text-xs font-medium',
  md: 'min-h-11 px-4 py-2 text-sm font-medium',
  lg: 'min-h-12 px-4 py-3 text-base font-bold',
};

/** An unavailable button stays legible: it loses its color, not its contrast. */
const BASE_CLASS =
  'inline-flex items-center justify-center gap-2 rounded-md border transition-colors focus-ring-aa disabled:cursor-not-allowed disabled:border-border disabled:bg-surface-hover disabled:text-text-secondary';

const Spinner: React.FC = () => (
  <svg className="h-5 w-5 animate-spin" fill="none" viewBox="0 0 24 24" aria-hidden="true">
    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
    <path
      className="opacity-75"
      fill="currentColor"
      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
    />
  </svg>
);

export type UiButtonProps = React.ComponentPropsWithRef<'button'> & {
  /** One primary button per area; `danger` only for the step that destroys something. */
  variant?: ButtonVariant;
  /** `sm` is for banners and dense lists, `lg` for the one main action of a page. */
  size?: ButtonSize;
  /** The action runs: shows a spinner and blocks a second click. */
  isBusy?: boolean;
};

/** The button for every action with a text label. */
export const UiButton: React.FC<UiButtonProps> = ({
  variant = 'primary',
  size = 'md',
  isBusy = false,
  className = '',
  type = 'button',
  disabled,
  children,
  ...props
}) => (
  <button
    type={type}
    disabled={disabled || isBusy}
    aria-busy={isBusy || undefined}
    className={`${BASE_CLASS} ${variantClass[variant]} ${sizeClass[size]} ${className}`}
    {...props}
  >
    {isBusy && <Spinner />}
    {children}
  </button>
);

export type UiIconButtonProps = Omit<
  React.ComponentPropsWithRef<'button'>,
  'aria-label' | 'title'
> & {
  /** Says what the button does; also shown as a tooltip. */
  label: string;
  /** `danger` colors a button that deletes something. */
  tone?: 'default' | 'danger';
};

const iconToneClass: Record<NonNullable<UiIconButtonProps['tone']>, string> = {
  default: variantClass.ghost,
  danger: 'border-transparent bg-transparent text-danger hover:bg-danger/10',
};

/** A toggle (`aria-pressed`) is filled while it is on. */
const PRESSED_CLASS =
  'aria-pressed:bg-brand-accent aria-pressed:text-brand-text-on-accent aria-pressed:hover:bg-brand-accent/90 aria-pressed:hover:text-brand-text-on-accent';

/** A button that shows only an icon, 44 px in both directions. */
export const UiIconButton: React.FC<UiIconButtonProps> = ({
  label,
  tone = 'default',
  className = '',
  type = 'button',
  ...props
}) => (
  <button
    type={type}
    aria-label={label}
    title={label}
    className={`${BASE_CLASS} ${iconToneClass[tone]} ${PRESSED_CLASS} h-11 w-11 shrink-0 ${className}`}
    {...props}
  />
);

export type UiBadgeProps = {
  children: React.ReactNode;
  tone?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info';
  className?: string;
};

const toneClass: Record<NonNullable<UiBadgeProps['tone']>, string> = {
  neutral: 'border-border bg-surface text-text-secondary',
  accent: 'border-brand-accent/35 bg-brand-accent/10 text-brand-accent',
  success: 'border-success/35 bg-success/10 text-success',
  warning: 'border-warning/35 bg-warning/10 text-warning',
  danger: 'border-danger/35 bg-danger/10 text-danger',
  info: 'border-info/35 bg-info/10 text-info',
};

export const UiBadge: React.FC<UiBadgeProps> = ({ children, tone = 'neutral', className = '' }) => (
  <span
    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium tracking-wide ${toneClass[tone]} ${className}`}
  >
    {children}
  </span>
);
