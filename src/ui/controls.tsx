// Controls and feedback (V2): the pieces every screen answers with. Props
// only, like the rest of src/ui. What each one looks like at rest, on hover,
// with keyboard focus, pressed and unavailable is the "Controls and feedback"
// board of the design.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import { dict, tr } from "../i18n";
import { btn, btnSm } from "./base";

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
  small = false,
}: {
  tabs: { id: K; label: string; count?: number }[];
  value: K;
  onChange: (id: K) => void;
  label: string;
  /** Inside a panel: plain 14px labels instead of the page's caps. */
  small?: boolean;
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
      className={`flex flex-wrap border-b border-rule ${small ? "gap-5" : "gap-6"}`}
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
            className={`-mb-px flex min-h-10 items-center gap-2 border-b-2 ${small ? "px-0.5 text-sm font-semibold" : "font-display text-[19px] font-semibold uppercase leading-none tracking-[0.04em]"} ${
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

const MENU_ITEM_PX = 36;
const MENU_MIN_PX = 200;
const MENU_MAX_ITEMS = 9;

/** A key that opens a menu of choices (a filter, an action on a selection),
 * not a native drop-down. With `value` the menu is a single choice and the
 * key says what is picked; without it, each item is an action. Arrow keys
 * move, Escape closes and gives the key its focus back. */
export function MenuButton<V extends string>({
  label,
  options,
  value,
  onPick,
  small = false,
  icon,
  chevron = true,
  disabled = false,
  empty,
}: {
  label: string;
  options: { value: V; label: string; detail?: ReactNode }[];
  /** The current choice; `null` = none picked. Leave out for a menu of actions. */
  value?: V | null;
  onPick: (value: V) => void;
  small?: boolean;
  icon?: ReactNode;
  chevron?: boolean;
  disabled?: boolean;
  /** Said in the menu when there is nothing to choose. */
  empty?: string;
}) {
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const choice = value !== undefined;
  const picked = choice ? options.find((o) => o.value === value) : undefined;

  const open = () => {
    const r = button.current?.getBoundingClientRect();
    if (!r) return;
    // Below the key, or above it when there is no room; never off-screen.
    const height = Math.min(Math.max(options.length, 1), MENU_MAX_ITEMS) * MENU_ITEM_PX + 10;
    const below = r.bottom + 4;
    const top = below + height > window.innerHeight - 8 ? Math.max(8, r.top - 4 - height) : below;
    setAt({ left: Math.max(8, Math.min(r.left, window.innerWidth - MENU_MIN_PX - 8)), top });
  };
  const close = (refocus: boolean) => {
    setAt(null);
    if (refocus) button.current?.focus();
  };

  const isOpen = at !== null;
  useEffect(() => {
    if (!isOpen) return;
    (menu.current?.querySelector<HTMLElement>('[aria-checked="true"]') ?? menu.current?.querySelector<HTMLElement>("button"))?.focus();
    const away = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!menu.current?.contains(t) && !button.current?.contains(t)) setAt(null);
    };
    // Placed once, from where the key was: anything that moves it closes it.
    const moved = (e: Event) => {
      if (e.type === "scroll" && menu.current?.contains(e.target as Node)) return;
      setAt(null);
    };
    document.addEventListener("mousedown", away);
    window.addEventListener("scroll", moved, true);
    window.addEventListener("resize", moved);
    return () => {
      document.removeEventListener("mousedown", away);
      window.removeEventListener("scroll", moved, true);
      window.removeEventListener("resize", moved);
    };
  }, [isOpen]);

  const onMenuKey = (e: React.KeyboardEvent) => {
    const items = Array.from(menu.current?.querySelectorAll<HTMLElement>("button") ?? []);
    const i = items.indexOf(document.activeElement as HTMLElement);
    const go = (n: number) => (e.preventDefault(), items[(n + items.length) % items.length]?.focus());
    if (e.key === "ArrowDown") go(i + 1);
    else if (e.key === "ArrowUp") go(i - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(items.length - 1);
    else if (e.key === "Escape") (e.preventDefault(), e.stopPropagation(), close(true));
    else if (e.key === "Tab") close(false);
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={() => (isOpen ? close(false) : open())}
        onKeyDown={(e) => {
          if (!isOpen && (e.key === "ArrowDown" || e.key === "ArrowUp")) (e.preventDefault(), open());
        }}
        className={`${small ? btnSm : btn} ${picked ? "!border-cream" : ""}`}
      >
        {icon}
        <span className="max-w-[220px] truncate">{picked ? `${label}: ${picked.label}` : label}</span>
        {chevron && <ChevronDown size={15} className="shrink-0" aria-hidden />}
      </button>
      {at &&
        createPortal(
          <div
            ref={menu}
            role="menu"
            aria-label={label}
            onKeyDown={onMenuKey}
            className="fixed z-[60] flex flex-col overflow-y-auto rounded border border-rule-strong bg-panel p-1 shadow-plate"
            style={{ left: at.left, top: at.top, minWidth: MENU_MIN_PX, maxWidth: 320, maxHeight: MENU_MAX_ITEMS * MENU_ITEM_PX + 10 }}
          >
            {options.length === 0 && <div className="px-2.5 py-2 text-[13px] text-engrave">{empty}</div>}
            {options.map((o) => {
              const checked = choice && o.value === value;
              return (
                <button
                  key={o.value}
                  type="button"
                  role={choice ? "menuitemradio" : "menuitem"}
                  aria-checked={choice ? checked : undefined}
                  onClick={() => {
                    close(true);
                    onPick(o.value);
                  }}
                  className={`flex shrink-0 items-center gap-2 rounded-[3px] px-2.5 text-left text-sm ${
                    checked ? "bg-raised text-cream" : "text-body hover:bg-row-hover hover:text-cream"
                  }`}
                  style={{ height: MENU_ITEM_PX }}
                >
                  <span className="min-w-0 flex-1 truncate">{o.label}</span>
                  {o.detail !== undefined && <span className="shrink-0 font-mono text-xs text-engrave">{o.detail}</span>}
                </button>
              );
            })}
          </div>,
          document.body,
        )}
    </>
  );
}
