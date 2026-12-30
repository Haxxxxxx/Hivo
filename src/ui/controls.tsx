// Controls and feedback (V2): the pieces every screen answers with. Props
// only, like the rest of src/ui. What each one looks like at rest, on hover,
// with keyboard focus, pressed and unavailable is the "Controls and feedback"
// board of the design.
import { useRef, type ReactNode } from "react";
import { Check } from "lucide-react";
import { dict, tr } from "../i18n";
import { btnSm } from "./base";

const T = dict(
  { saving: "Saving…", saved: "Saved", failed: "Not saved.", retry: "Try again", undo: "Undo" },
  { saving: "Enregistrement…", saved: "Enregistré", failed: "Non enregistré.", retry: "Réessayer", undo: "Annuler" },
);

/** The title of a page, in the condensed caps, with a line under it and the
 * page's own actions on the right. One `h1` per page. */
export function PageHeader({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="font-display text-[52px] font-semibold uppercase leading-[54px] tracking-[0.01em] text-cream">{title}</h1>
        {sub && <div className="mt-1.5 text-sm text-body">{sub}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 pb-2">{actions}</div>}
    </header>
  );
}

/** Tabs of a page: condensed caps, the current one cream with a cream line
 * under it. Left and right arrows move between them. */
export function Tabs<K extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: { id: K; label: string; count?: number }[];
  value: K;
  onChange: (id: K) => void;
  label: string;
}) {
  const list = useRef<HTMLDivElement>(null);
  const move = (by: number) => {
    const i = tabs.findIndex((t) => t.id === value);
    const next = tabs[(i + by + tabs.length) % tabs.length];
    onChange(next.id);
    list.current?.querySelector<HTMLElement>(`[data-tab="${next.id}"]`)?.focus();
  };
  return (
    <div
      ref={list}
      role="tablist"
      aria-label={label}
      className="flex flex-wrap gap-6 border-b border-rule"
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") (e.preventDefault(), move(1));
        else if (e.key === "ArrowLeft") (e.preventDefault(), move(-1));
      }}
    >
      {tabs.map((t) => {
        const on = t.id === value;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            data-tab={t.id}
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(t.id)}
            className={`-mb-px flex min-h-10 items-center gap-2 border-b-2 font-display text-[19px] font-semibold uppercase leading-none tracking-[0.04em] ${
              on ? "border-cream text-cream" : "border-transparent text-engrave hover:text-body"
            }`}
          >
            {t.label}
            {t.count !== undefined && <span className="font-mono text-[11px] font-normal tracking-normal text-engrave">{t.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** A choice between a few views of the same thing (List, Board, Table). The
 * current one is cream on black: selection is never orange. */
export function ViewSwitch<K extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { id: K; label: string; icon?: ReactNode }[];
  value: K;
  onChange: (id: K) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex gap-0.5 rounded bg-well p-0.5 shadow-well">
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.id)}
            className={`flex min-h-9 items-center gap-2 rounded-[3px] px-3 text-[13px] font-semibold leading-5 ${
              on ? "bg-cream text-chassis" : "text-body hover:bg-raised hover:text-cream"
            }`}
          >
            {o.icon}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** A tick box. The box is 18px inside a 36px target; `label` names it when no
 * visible text does. `mixed` is "some of them" on a select-all box. */
export function Checkbox({
  checked,
  onChange,
  label,
  mixed = false,
  disabled = false,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  mixed?: boolean;
  disabled?: boolean;
  children?: ReactNode;
}) {
  const on = checked || mixed;
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={mixed ? "mixed" : checked}
      aria-label={children ? undefined : label}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!checked);
      }}
      className="group inline-flex min-h-9 min-w-9 items-center gap-2.5 text-left text-sm text-body disabled:cursor-not-allowed disabled:opacity-45"
    >
      <span
        aria-hidden
        className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[3px] border ${
          on ? "border-cream bg-cream text-chassis" : "border-rule-hover bg-raised group-hover:border-engrave"
        } ${children ? "" : "mx-auto"}`}
      >
        {mixed ? <span className="h-0.5 w-2.5 bg-chassis" /> : checked ? <Check size={13} strokeWidth={3} /> : null}
      </span>
      {children}
    </button>
  );
}

/** What happened to the field the person just changed: working, saved, or
 * failed with a way to try again. An LED and the word, never colour alone. */
export function SaveState({ state, onRetry }: { state: "saving" | "saved" | "failed"; onRetry?: () => void }) {
  const t = tr(T);
  if (state === "failed") {
    return (
      <span role="alert" className="inline-flex items-center gap-1.5 text-[13px] text-red-300">
        <span aria-hidden className="h-[7px] w-[7px] shrink-0 rounded-full bg-missing shadow-[0_0_6px_var(--color-missing)]" />
        {t.failed}
        {onRetry && (
          <button type="button" onClick={onRetry} className="underline underline-offset-2 hover:text-cream">
            {t.retry}
          </button>
        )}
      </span>
    );
  }
  const saved = state === "saved";
  return (
    <span role="status" className={`inline-flex items-center gap-1.5 text-[13px] ${saved ? "text-ok" : "text-body"}`}>
      <span aria-hidden className={`h-[7px] w-[7px] shrink-0 rounded-full ${saved ? "bg-ok" : "bg-body"}`} />
      {saved ? t.saved : t.saving}
    </span>
  );
}

/** What is wrong with a field, next to it. Give the field `aria-invalid` and
 * `aria-describedby={id}` so it turns red and is read out with its reason. */
export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <span id={id} role="alert" className="text-[13px] text-red-300">
      {children}
    </span>
  );
}

/** What just changed, with a way back. Sits bottom centre for 6 seconds
 * (`TOAST_MS`); the screen that shows it owns the timer. */
export function Toast({ children, onUndo, undoLabel }: { children: ReactNode; onUndo?: () => void; undoLabel?: string }) {
  return (
    <div role="status" className="flex items-center gap-4 rounded border border-rule-strong bg-panel py-2.5 pl-4 pr-2.5 text-sm text-cream shadow-plate">
      <span className="min-w-0">{children}</span>
      {onUndo && (
        <button type="button" onClick={onUndo} className={btnSm}>
          {undoLabel ?? tr(T).undo}
        </button>
      )}
    </div>
  );
}
/** How long a toast stays. */
export const TOAST_MS = 6000;
