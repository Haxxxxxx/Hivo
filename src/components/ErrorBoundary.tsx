import { Component, type ErrorInfo, type ReactNode } from "react";
import { LogoMark, btn, btnPrimary, engrave } from "../ui";
import { dict, tr } from "../i18n";

// Nothing caught a render-time throw: the window went white, with no title
// bar content and no way back. `pipeline/shared.tsx` throws on purpose when a
// provider is missing, and that has already happened once in development.
//
// This is deliberately dependency-free — no store, no Tauri call — because it
// has to survive whatever broke the tree below it. The message is kept in
// English for the report and shown verbatim, since a stack is the one thing
// worth copying out of here.

const T = dict(
  {
    title: "Hivo hit a problem",
    body: "The screen couldn't be drawn. Nothing on disk was touched: your songs, settings and notes are where they were.",
    reload: "Reload Hivo",
    copy: "Copy the details",
    copied: "Copied",
    details: "What happened",
  },
  {
    title: "Hivo a rencontré un problème",
    body: "L'écran n'a pas pu être affiché. Rien n'a été touché sur le disque : tes sons, tes réglages et tes notes sont là où ils étaient.",
    reload: "Recharger Hivo",
    copy: "Copier les détails",
    copied: "Copié",
    details: "Ce qui s'est passé",
  },
);

interface State {
  error: Error | null;
  copied: boolean;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null, copied: false };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // The console is the only sink that is certainly still working here.
    console.error("[Hivo] render failed", error, info.componentStack);
  }

  render() {
    const { error, copied } = this.state;
    if (!error) {
      return this.props.children;
    }
    const t = tr(T);
    const details = `${error.name}: ${error.message}\n\n${error.stack ?? ""}`.trim();
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-5 bg-chassis px-8 text-center">
        <LogoMark size={40} />
        <div>
          <h1 className="font-display text-3xl uppercase leading-none tracking-tight text-cream">{t.title}</h1>
          <p className="mx-auto mt-3 max-w-md text-sm text-body">{t.body}</p>
        </div>
        <div className="flex items-center gap-2">
          <button className={btnPrimary} onClick={() => window.location.reload()}>
            {t.reload}
          </button>
          <button
            className={btn}
            onClick={() => {
              void navigator.clipboard
                .writeText(details)
                .then(() => this.setState({ copied: true }))
                .catch(() => {});
            }}
          >
            {copied ? t.copied : t.copy}
          </button>
        </div>
        <details className="w-full max-w-xl text-left">
          <summary className={`${engrave} cursor-pointer`}>{t.details}</summary>
          <pre className="mt-2 max-h-56 overflow-auto rounded border border-rule bg-panel p-3 font-mono text-[11px] leading-5 text-engrave">
            {details}
          </pre>
        </details>
      </div>
    );
  }
}
