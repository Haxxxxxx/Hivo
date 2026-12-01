The grab edge between a side panel and the page: drag it, nudge it with the arrow keys, double-click to reset.

ResizeHandle from fl-manager-ui. Use via `window.FLManagerUI.ResizeHandle` (bundle loaded from `components/bundle.js`). Wrap the tree in `<Theme>` (full provider chain in README.md — components read theme/i18n from that context).

It is a real `role="separator"` with `aria-orientation="vertical"`, `tabIndex={0}` and live `aria-valuenow` / `valuemin` / `valuemax`, so the panel can be resized from the keyboard as well as the pointer. Pair it with `useResizablePanel`, which owns the width, the pointer maths and the persisted value.

Left widens and right narrows: the key matches the direction the panel's left edge travels, not the direction the panel grows.

## Props

```ts
interface ResizeHandleProps {
  onPointerDown: (e: React.PointerEvent) => void;
  onNudge: (by: number) => void;
  onReset: () => void;
  width: number;
}
```

## Examples

### Beside a panel

```jsx
() => {
  const [width, setWidth] = React.useState(320);
  return (
    <div style={{ display: "flex", height: 220 }}>
      <div style={{ flex: 1 }} />
      <ResizeHandle
        width={width}
        onPointerDown={() => {}}
        onNudge={(by) => setWidth((w) => Math.min(520, Math.max(240, w - by)))}
        onReset={() => setWidth(320)}
      />
      <div className="bg-panel border-l border-rule" style={{ width }}>
        <div className="p-4 font-mono text-[10.5px] uppercase tracking-[0.14em] text-engrave">
          Panel · {width}px
        </div>
      </div>
    </div>
  );
}
```
