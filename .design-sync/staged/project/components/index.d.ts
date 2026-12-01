import * as React from 'react';

type CSSProperties = React.CSSProperties;

/**
 * AiLine — from fl-manager-ui@0.1.0.
 */
export interface AiLineProps {
review: { verdict: "ok" | "check" | "wrong"; /** 0-1 */ confidence: number; reason: string; suggestion?: string; checkedValue: string; /** true when the value changed since the check */ stale: boolean }; onUse: (value: string) => void;
}

export declare const AiLine: React.ComponentType<AiLineProps>;

/**
 * Avatar — from fl-manager-ui@0.1.0.
 */
export interface AvatarProps {
  name: string;
  size?: number;
}

export declare const Avatar: React.ComponentType<AvatarProps>;

/**
 * Button — from fl-manager-ui@0.1.0.
 * @replaces button
 */
export interface ButtonProps {
  className?: string;
  id?: string;
  style?: CSSProperties;
  children?: React.ReactNode;
  variant?: "primary" | "secondary" | "quiet";
}

export declare const Button: React.ComponentType<ButtonProps>;

/**
 * Card — from fl-manager-ui@0.1.0.
 */
export interface CardProps {
  title: string;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

export declare const Card: React.ComponentType<CardProps>;

/**
 * CheckLine — from fl-manager-ui@0.1.0.
 */
export interface CheckLineProps {
check: { level: "warn" | "missing"; message: string };
}

export declare const CheckLine: React.ComponentType<CheckLineProps>;

/**
 * Chip — from fl-manager-ui@0.1.0.
 */
export interface ChipProps {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}

export declare const Chip: React.ComponentType<ChipProps>;

/**
 * ConfirmButton — from fl-manager-ui@0.1.0.
 */
export interface ConfirmButtonProps {
  label: React.ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  className?: string;
  disabled?: boolean;
}

export declare const ConfirmButton: React.ComponentType<ConfirmButtonProps>;

/**
 * Fact — from fl-manager-ui@0.1.0.
 */
export interface FactProps {
  label: string;
  value: string;
}

export declare const Fact: React.ComponentType<FactProps>;

/**
 * FieldRow — from fl-manager-ui@0.1.0.
 */
export interface FieldRowProps {
field: { id: string; label: string; value: string; /** where the value came from: badge color + label */ source: "detected" | "suggested" | "ai" | "edited" | "missing"; /** plain-words provenance shown next to the badge */ note: string; kind: "text" | "multiline" | "date" | "choice"; options?: string[]; check?: { level: "warn" | "missing"; message: string }; review?: { verdict: "ok" | "check" | "wrong"; confidence: number; reason: string; suggestion?: string; checkedValue: string; stale: boolean } }; /** undefined = reset to the generated value */ onChange: (value: string | undefined) => void; /** hide the label row padding (inside a titled Card) */ bare?: boolean;
}

export declare const FieldRow: React.ComponentType<FieldRowProps>;

/**
 * FileRow — from fl-manager-ui@0.1.0.
 */
export interface FileRowProps {
  icon: React.ReactNode;
  label: string;
  detail: string;
  onReveal?: () => void;
}

export declare const FileRow: React.ComponentType<FileRowProps>;

/**
 * HeroStat — from fl-manager-ui@0.1.0.
 */
export interface HeroStatProps {
  label: string;
  value: string | number;
}

export declare const HeroStat: React.ComponentType<HeroStatProps>;

/**
 * Input — from fl-manager-ui@0.1.0.
 * @replaces input
 */
export interface InputProps {
  className?: string;
  id?: string;
  style?: CSSProperties;
  children?: React.ReactNode;
}

export declare const Input: React.ComponentType<InputProps>;

/**
 * KitStatus — from fl-manager-ui@0.1.0.
 */
export interface KitStatusProps {
  missing: number;
  warnings: number;
  accepted: boolean;
  aiVerified: boolean;
  /** Go to the next field that needs you (the plate becomes a button). */
  onJump?: () => void;
}

export declare const KitStatus: React.ComponentType<KitStatusProps>;

/**
 * LogoMark — from fl-manager-ui@0.1.0.
 */
export interface LogoMarkProps {
  size?: number;
  tone?: "dark" | "light";
  full?: boolean;
}

export declare const LogoMark: React.ComponentType<LogoMarkProps>;

/**
 * Meter — from fl-manager-ui@0.1.0.
 */
export interface MeterProps {
  label: string;
  value: number;
  total: number;
}

export declare const Meter: React.ComponentType<MeterProps>;

/**
 * MixdownBadge — from fl-manager-ui@0.1.0.
 */
export interface MixdownBadgeProps {
/** Only these fields are read: the newest render vs the last save. */ project: { modifiedAtMs: number; renders: { path: string; sizeBytes: number; modifiedAtMs: number }[] };
  /** One word (Current / Outdated / None), for under a Mixdown column header. */
  short?: boolean;
  /** Just the LED; the word moves to the tooltip. */
  compact?: boolean;
}

export declare const MixdownBadge: React.ComponentType<MixdownBadgeProps>;

/**
 * Modal — from fl-manager-ui@0.1.0.
 * @replaces dialog
 */
export interface ModalProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  width?: string;
}

export declare const Modal: React.ComponentType<ModalProps>;

/**
 * ResizeHandle — from fl-manager-ui@0.1.0.
 */
export interface ResizeHandleProps {
  onPointerDown: (e: React.PointerEvent) => void;
  /** Keyboard nudge, in px: negative widens. */
  onNudge: (by: number) => void;
  onReset: () => void;
  width: number;
}

export declare const ResizeHandle: React.ComponentType<ResizeHandleProps>;

/**
 * Section — from fl-manager-ui@0.1.0.
 */
export interface SectionProps {
  label: string;
  children: React.ReactNode;
}

export declare const Section: React.ComponentType<SectionProps>;

/**
 * SongLines — from fl-manager-ui@0.1.0.
 */
export interface SongLinesProps {
  items: { id: string; title: string; sub?: string; right: string; }[];
  onOpen: (id: string) => void;
}

export declare const SongLines: React.ComponentType<SongLinesProps>;

/**
 * SourceBadge — from fl-manager-ui@0.1.0.
 */
export interface SourceBadgeProps {
  source: "detected" | "suggested" | "ai" | "edited" | "missing";
}

export declare const SourceBadge: React.ComponentType<SourceBadgeProps>;

/**
 * Stat — from fl-manager-ui@0.1.0.
 */
export interface StatProps {
  label: string;
  value: string;
}

export declare const Stat: React.ComponentType<StatProps>;

/**
 * StatTile — from fl-manager-ui@0.1.0.
 */
export interface StatTileProps {
  icon: React.ReactNode;
  label: string;
  value: string | number;
}

export declare const StatTile: React.ComponentType<StatTileProps>;

/**
 * StatusDot — from fl-manager-ui@0.1.0.
 */
export interface StatusDotProps {
  color: string;
  size?: number;
  glow?: boolean;
  /** What the LED means, when no word sits next to it (read out by screen readers; without it the dot is hidden from them). */
  label?: string;
}

export declare const StatusDot: React.ComponentType<StatusDotProps>;

/**
 * StatusSelect — from fl-manager-ui@0.1.0.
 */
export interface StatusSelectProps {
/** Song stage; undefined = Unsorted. */ value: "creation" | "production" | "prep" | "release" | "promotion" | undefined; onChange: (status: "creation" | "production" | "prep" | "release" | "promotion" | undefined) => void; /** Smaller pill for dense rows. */ compact?: boolean;
}

export declare const StatusSelect: React.ComponentType<StatusSelectProps>;

/**
 * TagEditor — from fl-manager-ui@0.1.0.
 */
export interface TagEditorProps {
  tags: string[];
  suggestions: string[];
  onChange: (tags: string[]) => void;
}

export declare const TagEditor: React.ComponentType<TagEditorProps>;

/**
 * Theme — from fl-manager-ui@0.1.0.
 */
export interface ThemeProps {
  children: React.ReactNode;
  className?: string;
  padded?: boolean;
}

export declare const Theme: React.ComponentType<ThemeProps>;

/**
 * Toggle — from fl-manager-ui@0.1.0.
 */
export interface ToggleProps {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}

export declare const Toggle: React.ComponentType<ToggleProps>;

/**
 * Wordmark — from fl-manager-ui@0.1.0.
 */
export interface WordmarkProps {
  size?: number;
  tone?: "dark" | "light";
}

export declare const Wordmark: React.ComponentType<WordmarkProps>;
