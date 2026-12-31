import { useEffect, useState } from "react";
import { useAppStore } from "../../store/useAppStore";
import * as api from "../../lib/tauri";
import { errorText } from "../../lib/errors";
import { previousKitFolder } from "../../lib/kitState";
import type { PhoneSyncStatus, SongMeta } from "../../types";
import { StatusDot, btn, btnSm } from "../../ui";
import { dict, plural, tr } from "../../i18n";

const T = dict(
  {
    title: "Send the shorts and captions to your phone",
    sub: "Over your Wi-Fi pairing, so you can post from the phone. Nothing goes through a server.",
    send: "Send to phone",
    sending: "Sending…",
    again: "Send again",
    sample: "Not on sample data.",
    off: "Phone sync is off. Turn it on in Settings, then pair your phone.",
    noPhone: "No phone is paired with this computer yet.",
    openSettings: "Phone settings",
    sent: (shorts: number, captions: number, phones: number): string =>
      `Queued for ${phones} ${plural(phones, "phone", "phones")}: ${shorts} ${plural(shorts, "short", "shorts")}, ${captions} ${plural(captions, "caption", "captions")}. It arrives at the phone's next sync on the same Wi-Fi, and waits a week.`,
  },
  {
    title: "Envoyer les shorts et les textes sur ton téléphone",
    sub: "Par ton association Wi-Fi, pour publier depuis le téléphone. Rien ne passe par un serveur.",
    send: "Envoyer sur le téléphone",
    sending: "Envoi…",
    again: "Renvoyer",
    sample: "Pas sur les données d'exemple.",
    off: "La sync téléphone est désactivée. Active-la dans les Réglages, puis associe ton téléphone.",
    noPhone: "Aucun téléphone n'est encore associé à cet ordinateur.",
    openSettings: "Réglages du téléphone",
    sent: (shorts: number, captions: number, phones: number) =>
      `En attente pour ${phones} ${plural(phones, "téléphone", "téléphones")} : ${shorts} ${plural(shorts, "short", "shorts")}, ${captions} ${plural(captions, "texte", "textes")}. Il arrive à la prochaine sync du téléphone sur le même Wi-Fi, et attend une semaine.`,
  },
);

/** The Export step's "Send to phone": queues this kit's shorts and caption
 * texts for the paired phones (Rust: `phone_send_kit`). The phone fetches
 * them at its next sync, so nothing here ever says "delivered". */
export function SendToPhone({ path, meta, title, captions }: { path: string; meta: SongMeta; title: string; captions: { announce: string; teaser: string; releaseDay: string } }) {
  const t = tr(T);
  const demoMode = useAppStore((s) => s.demoMode);
  const setView = useAppStore((s) => s.setView);
  const [status, setStatus] = useState<PhoneSyncStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<{ phones: number; shorts: number; captions: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (demoMode) return;
    let live = true;
    api
      .phoneSyncStatus()
      .then((s) => live && setStatus(s))
      .catch(() => live && setStatus(null));
    return () => {
      live = false;
    };
  }, [demoMode]);

  const blocked = demoMode ? t.sample : !status ? null : !status.on ? t.off : status.devices.length === 0 ? t.noPhone : null;

  async function send() {
    setBusy(true);
    setError(null);
    try {
      setSent(await api.phoneSendKit({ song: path, previousFolder: previousKitFolder(meta), folderName: title, captions }));
    } catch (e) {
      setSent(null);
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded border border-rule bg-panel px-4 py-3.5">
      <div className="flex flex-wrap items-center gap-4">
        <div className="min-w-[220px] flex-1">
          <div className="font-semibold text-cream">{t.title}</div>
          <div className="text-[13px] leading-[18px] text-engrave">{t.sub}</div>
        </div>
        {blocked && !demoMode && (
          <button onClick={() => setView("settings", "phone-sync")} className={btnSm}>
            {t.openSettings}
          </button>
        )}
        <button onClick={send} disabled={busy || !!blocked || (!demoMode && !status)} className={btn}>
          {busy ? t.sending : sent ? t.again : t.send}
        </button>
      </div>
      {blocked && (
        <p className="flex items-center gap-2 text-[13px] leading-[18px] text-body">
          <StatusDot color="var(--color-warn)" size={7} glow={false} />
          {blocked}
        </p>
      )}
      {sent && !error && (
        <p className="flex items-start gap-2 text-[13px] leading-[18px] text-body" role="status">
          <span className="mt-[5px]">
            <StatusDot color="var(--color-ok)" size={7} glow={false} />
          </span>
          {t.sent(sent.shorts, sent.captions, sent.phones)}
        </p>
      )}
      {error && (
        <p role="alert" className="text-[13px] leading-[18px] text-missing">
          {error}
        </p>
      )}
    </div>
  );
}
