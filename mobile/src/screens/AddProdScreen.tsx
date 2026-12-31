import * as Clipboard from "expo-clipboard";
import { useMemo, useState } from "react";
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { MiniPlayer } from "../components/MiniPlayer";
import { ScreenHeader } from "../components/ScreenHeader";
import { Button, Engrave, Led } from "../components/ui";
import { MAX_TITLE_CHARS } from "../lib/ideas";
import { linkState, shownLink, titleFromSubject, type SavedProd } from "../lib/prodLink";
import { p } from "../prodStrings";
import { addIdea, addProdLink, flushExtras, requestSync, useApp } from "../store";
import { C, RADIUS, S } from "../theme";

/** What was shared to Hivo, when it holds a YouTube link (null: opened from
 * the dock or the library, to paste one). */
export type SharedLink = { text: string; subject: string | null; /** The native share's cache folder (cleared when this screen is done). */ dir?: string | null };

/**
 * A prod from a YouTube link: shared from YouTube, or pasted here. The phone
 * keeps the link and a name and sends them to the computer at the next sync;
 * it never fetches anything about the video. `onDone(true)`: a link was kept.
 */
export function AddProdScreen({ shared, onDone, onOpenProd }: { shared: SharedLink | null; onDone: (kept: boolean) => void; onOpenProd: (id: string) => void }) {
  const paired = useApp((st) => st.pairing !== null);
  const items = useApp((st) => st.sync.items);
  const ideas = useApp((st) => st.ideas);
  const [text, setText] = useState(shared?.text ?? "");
  const [name, setName] = useState(() => titleFromSubject(shared?.subject));
  const [playing, setPlaying] = useState(false);
  const prods = useMemo<SavedProd[]>(() => items.filter((i) => i.kind === "prod").map((i) => ({ id: i.id, title: i.title, url: i.url })), [items]);
  const state = useMemo(() => linkState(text, prods, ideas), [text, prods, ideas]);
  const t = p();

  async function paste() {
    const pasted = (await Clipboard.getStringAsync().catch(() => "")).trim();
    if (pasted) {
      setPlaying(false);
      setText(pasted);
    }
  }

  async function save() {
    if (state.kind !== "ok") return;
    addProdLink({ url: state.url, title: name.trim() });
    await flushExtras();
    requestSync();
    onDone(true);
  }

  async function keepIdea() {
    if (!text.trim()) return;
    addIdea({ title: name.trim(), text: text.trim() });
    await flushExtras();
    requestSync();
    onDone(false);
  }

  const hasVideo = state.kind === "ok" || state.kind === "saved" || state.kind === "queued";
  return (
    // Android 15+ draws edge to edge: the window no longer shrinks for the keyboard, so pad on both.
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <ScreenHeader title={shared ? t.saveTitle : t.addLink} onBack={() => onDone(false)} titleLines={1}>
        {shared ? <Engrave style={{ marginTop: S.xs }}>{t.sharedFrom}</Engrave> : null}
      </ScreenHeader>
      <ScrollView contentContainerStyle={{ padding: S.lg, gap: 14, flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        {!shared ? (
          <View>
            <Engrave>{t.link}</Engrave>
            <View style={styles.linkRow}>
              <TextInput
                value={text}
                onChangeText={(v) => {
                  setPlaying(false);
                  setText(v);
                }}
                accessibilityLabel={t.link}
                autoCapitalize="none"
                autoCorrect={false}
                autoFocus
                keyboardType="url"
                maxLength={2000}
                placeholder={t.linkPlaceholder}
                placeholderTextColor={C.engrave}
                style={[styles.input, { flex: 1 }]}
              />
              <Button label={t.paste} onPress={() => void paste()} style={{ minHeight: 48 }} />
            </View>
          </View>
        ) : null}

        {state.kind === "bad" ? <Text style={styles.warn}>{t.bad}</Text> : null}

        {hasVideo ? (
          <View style={styles.box}>
            <View style={styles.found}>
              <Led color={state.kind === "ok" ? C.ok : C.warn} size={7} />
              <Text style={styles.foundText}>{state.kind === "saved" ? t.already : state.kind === "queued" ? t.queued : t.found}</Text>
            </View>
            <Text style={styles.url} numberOfLines={1}>{shownLink(state.url)}</Text>
            {state.kind === "saved" && state.prod.title ? <Text style={styles.note}>{t.savedAs(state.prod.title)}</Text> : null}
            {playing ? <MiniPlayer videoId={state.videoId} onClose={() => setPlaying(false)} /> : <Button label={t.play} onPress={() => setPlaying(true)} style={{ alignSelf: "flex-start", minHeight: 48 }} />}
          </View>
        ) : null}

        {state.kind === "ok" ? (
          <View>
            <Engrave>{t.name}</Engrave>
            <TextInput value={name} onChangeText={setName} accessibilityLabel={t.name} maxLength={MAX_TITLE_CHARS} placeholder={t.namePlaceholder} placeholderTextColor={C.engrave} style={[styles.input, { marginTop: 6 }]} />
            {!name.trim() ? <Text style={[styles.note, { marginTop: 6 }]}>{t.noTitle}</Text> : null}
          </View>
        ) : null}

        {state.kind === "ok" && !paired ? <Text style={styles.note}>{t.notPaired}</Text> : null}
        {state.kind === "ok" || state.kind === "empty" ? <Text style={styles.note}>{t.keeps}</Text> : null}

        {/* The main action at the bottom, under the thumb. */}
        <View style={{ flex: 1 }} />
        {state.kind === "saved" ? (
          <Button label={t.openSaved} variant="primary" onPress={() => onOpenProd(state.prod.id)} style={{ minHeight: 56 }} />
        ) : state.kind === "queued" ? null : (
          <Button label={t.save} variant="primary" disabled={state.kind !== "ok"} onPress={() => void save()} style={{ minHeight: 56 }} />
        )}
        {state.kind === "bad" || (shared && state.kind === "ok") ? <Button label={shared && state.kind === "ok" ? t.keepIdeaInstead : t.keepIdea} onPress={() => void keepIdea()} style={{ minHeight: 48 }} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  linkRow: { flexDirection: "row", alignItems: "stretch", gap: S.sm, marginTop: 6 },
  input: { borderWidth: 1, borderColor: C.rule, borderRadius: RADIUS, backgroundColor: C.well, color: C.cream, minHeight: 48, paddingHorizontal: 10, paddingVertical: 10, fontSize: 16 },
  box: { borderWidth: 1, borderColor: C.rule, borderRadius: RADIUS, backgroundColor: C.panel, padding: S.md, gap: S.sm },
  found: { flexDirection: "row", alignItems: "center", gap: S.sm },
  foundText: { color: C.cream, fontSize: 15, fontWeight: "700", flexShrink: 1 },
  url: { color: C.body, fontSize: 14 },
  note: { color: C.body, fontSize: 14, lineHeight: 20 },
  warn: { color: C.warn, fontSize: 14, lineHeight: 20 },
});
