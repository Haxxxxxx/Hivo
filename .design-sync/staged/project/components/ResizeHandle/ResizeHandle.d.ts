import * as React from 'react';

/**
 * ResizeHandle — from fl-manager-ui@0.1.0.
 */
export interface ResizeHandleProps {
  onPointerDown: (e: React.PointerEvent) => void;
  /** Keyboard nudge, in px: negative widens (the handle sits on the panel's left edge). */
  onNudge: (by: number) => void;
  /** Double-click: back to the default width. */
  onReset: () => void;
  /** Current panel width, reported as aria-valuenow. */
  width: number;
}

export declare const ResizeHandle: React.ComponentType<ResizeHandleProps>;
