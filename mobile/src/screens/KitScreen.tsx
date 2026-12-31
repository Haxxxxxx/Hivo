import * as Clipboard from "expo-clipboard";
import * as Sharing from "expo-sharing";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { ScreenHeader } from "../components/ScreenHeader";
import { showToast } from "../components/Toast";
import { Button, Dialog, Engrave } from "../components/ui";
import { fileExists } from "../files";
import { k } from "../kitStrings";
import { kitCaptionList, kitDuration, type PhoneKitFile } from "../lib/kits";
import { removeKit, useApp } from "../store";
import { C, FONT, RADIUS, S } from "../theme";

/**
 * A kit sent from the computer: its shorts, each with Share (the phone's own
 * share sheet, on the user's tap), and its captions, each with Copy. Hivo
 * posts nothing and sends these nowhere itself.
 */
export function KitScreen({ id, onBack }: { id: string; onBack: () => void }) {
  const kit = useApp((st) => st.kits.find((x) => x.id === id));
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const t = k();

  if (!kit) {
    return (
      <View style={{ flex: 1 }}>
        <ScreenHeader title={t.screenTitle} onBack={onBack} titleLines={1} />
        <Text style={[styles.note, { padding: S.lg }]}>{t.gone}</Text>
      </View>
    );
  }

  async function share(file: PhoneKitFile) {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      if (!(await fileExists(file.uri))) {
        setProblem(t.missing);
        return;
      }
      await Sharing.shareAsync(file.uri, { mimeType: "video/mp4", dialogTitle: file.name });
    } catch (e) {
      console.warn("Hivo: the share sheet failed", e);
      setProblem(t.shareFailed);
    } finally {
      setBusy(false);
    }
  }

  async function copy(text: string) {
    await Clipboard.setStringAsync(text).catch(() => {});
    showToast(t.copied);
  }

  const captions = kitCaptionList(kit.captions);
  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title={t.screenTitle} onBack={onBack} titleLines={1} />
      <ScrollView contentContainerStyle={{ padding: S.lg, gap: 14, flexGrow: 1 }}>
        <View>
          <Text style={styles.title} accessibilityRole="header">{t.kitTitle(kit.title)}</Text>
          {kit.from ? <Text style={styles.from}>{t.from(kit.from)}</Text> : null}
        </View>

        <View>
          <Engrave>{t.shorts}</Engrave>
          {kit.files.length === 0 ? (
            <Text style={[styles.note, { marginTop: 6 }]}>{t.noShorts}</Text>
          ) : (
            <View style={styles.card}>
              {kit.files.map((f, i) => (
                <View key={f.index} style={[styles.shortRow, i > 0 && styles.divider]}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name} numberOfLines={2}>{f.name || `${t.shorts} ${f.index + 1}`}</Text>
                    <Text style={styles.meta}>{[kitDuration(f.durationMs), t.format].filter(Boolean).join(", ")}</Text>
                  </View>
                  <Button label={t.share} accessibilityLabel={t.shareLabel(f.name)} disabled={busy} onPress={() => void share(f)} style={{ minHeight: 48, minWidth: 88 }} />
                </View>
              ))}
            </View>
          )}
          {problem ? <Text style={[styles.warn, { marginTop: 8 }]} accessibilityLiveRegion="polite">{problem}</Text> : null}
        </View>

        <View>
          <Engrave>{t.captions}</Engrave>
          {captions.length === 0 ? (
            <Text style={[styles.note, { marginTop: 6 }]}>{t.noCaptions}</Text>
          ) : (
            <View style={styles.card}>
              {captions.map((c, i) => (
                <View key={c.id} style={[styles.captionRow, i > 0 && styles.divider]}>
                  <View style={styles.captionHead}>
                    <Text style={styles.name}>{t[c.id]}</Text>
                    <Button label={t.copy} accessibilityLabel={t.copyLabel(t[c.id])} onPress={() => void copy(c.text)} style={{ minHeight: 48, minWidth: 88 }} />
                  </View>
                  <Text style={styles.caption} selectable>{c.text}</Text>
                </View>
              ))}
            </View>
          )}
        </View>

        <Text style={styles.note}>{t.footer}</Text>
        <View style={{ flex: 1 }} />
        <Button label={t.delete} variant="danger" onPress={() => setAsking(true)} style={{ minHeight: 48 }} />
      </ScrollView>

      <Dialog visible={asking} title={t.deleteTitle} body={t.deleteBody} onClose={() => setAsking(false)}>
        <Button label={t.cancel} variant="quiet" onPress={() => setAsking(false)} style={{ flex: 1, minHeight: 48 }} />
        <Button
          label={t.confirmDelete}
          variant="danger"
          onPress={() => {
            setAsking(false);
            onBack();
            void removeKit(kit.id);
          }}
          style={{ flex: 1, minHeight: 48 }}
        />
      </Dialog>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: FONT.display, fontSize: 26, color: C.cream, textTransform: "uppercase", letterSpacing: 0.5 },
  from: { color: C.body, fontSize: 14, marginTop: 2 },
  card: { marginTop: 6, borderWidth: 1, borderColor: C.rule, borderRadius: RADIUS, backgroundColor: C.panel },
  divider: { borderTopWidth: 1, borderTopColor: C.rule },
  shortRow: { flexDirection: "row", alignItems: "center", gap: S.md, paddingHorizontal: S.md, paddingVertical: S.sm },
  captionRow: { paddingHorizontal: S.md, paddingVertical: S.sm, gap: 4 },
  captionHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: S.md },
  name: { color: C.cream, fontSize: 16, fontWeight: "600", flexShrink: 1 },
  meta: { color: C.engrave, fontSize: 13, marginTop: 2 },
  caption: { color: C.body, fontSize: 15, lineHeight: 21 },
  note: { color: C.body, fontSize: 14, lineHeight: 20 },
  warn: { color: C.warn, fontSize: 14, lineHeight: 20 },
});
