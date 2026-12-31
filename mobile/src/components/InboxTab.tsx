import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { p } from "../prodStrings";
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { Alert, Pressable, RefreshControl, SectionList, StyleSheet, Text, View } from "react-native";
import { c } from "../captureStrings";
import { k } from "../kitStrings";
import { kitCaptionList } from "../lib/kits";
import { s } from "../inboxStrings";
import { captureRows, duration, when, type CaptureRow, type CaptureStatus, type Group } from "../lib/captures";
import { filedTitle } from "../lib/filedTo";
import { lang } from "../lib/i18n";
import { findItem, type Item, type Kind } from "../lib/sync";
import { progress, type OutItem } from "../lib/outbox";
import { removeOut, requestSync, retryOut, useApp } from "../store";
import { C, FONT, RADIUS } from "../theme";
import { Button, Engrave, Led } from "./ui";

type Props = {
  onIdea: (id: string) => void;
  /** A take not kept yet: RecordScreen reopens it to keep or discard. */
  onDraft: (id: string) => void;
  /** A kit sent from the computer: its screen. */
  onKit: (id: string) => void;
  /** The tab is on screen (not under Library or a pushed screen): a memo stops playing once it isn't. */
  active: boolean;
};

export type CaptureHandle = { scrollToTop: () => void; stopPlayback: () => void };

type Find = (kind: Kind, id: string) => Item | undefined;

const GROUP_TITLE: Record<Group, () => string> = { needs: () => s().groupNeeds, waiting: () => s().groupWaiting, done: () => s().groupDone };

/** The row's status in plain words, and its LED. Never orange (orange is for the main action). */
function statusLine(st: CaptureStatus, row: CaptureRow, find: Find): { text: string; color: string } {
  switch (st.kind) {
    case "failed": {
      const why = row.kind === "out" && row.out.error ? s().outErrors[row.out.error] : null;
      return { text: why ? s().notSentWhy(why) : s().failed, color: C.missing };
    }
    case "draft":
      return { text: c().draftState, color: C.warn };
    case "sending":
      return { text: s().sending(st.pct), color: C.body };
    case "waiting": {
      const text = { unpaired: s().waitUnpaired, away: s().waitAway, blocked: s().waitBlocked, held: s().waitHeld, "next-sync": s().waitNext }[st.reason];
      return { text, color: st.reason === "held" || st.reason === "blocked" ? C.warn : C.engrave };
    }
    case "filed": {
      const where = filedTitle(st.filedTo, find);
      return { text: where ? s().addedTo(where) : s().addedOnComputer, color: C.ok };
    }
    case "dismissed":
      return { text: s().skippedOnComputer, color: C.engrave };
    case "received":
      return st.old ? { text: s().receivedOld, color: C.engrave } : { text: row.kind === "idea" ? s().receivedIdea : s().receivedSketch, color: C.ok };
  }
}

/** The Capture home: every capture grouped by what it needs. Record, Idea
 * and File are the dock under it (App.tsx). */
export const InboxTab = forwardRef<CaptureHandle, Props>(function InboxTab({ onIdea, onDraft, onKit, active }, ref) {
  // Select the stored arrays (stable) and derive here: a selector that builds
  // a new array on every read makes useSyncExternalStore loop forever.
  const ideas = useApp((st) => st.ideas);
  const outbox = useApp((st) => st.outbox);
  const sending = useApp((st) => st.sending);
  const kits = useApp((st) => st.kits);
  const kitProgress = useApp((st) => st.kitProgress);
  const paired = useApp((st) => st.pairing !== null);
  const error = useApp((st) => st.error);
  const extrasError = useApp((st) => st.extrasError);
  const syncing = useApp((st) => st.syncing);
  // The pull spinner only for a sync the user asked for (automatic ones show in the header).
  const [pulled, setPulled] = useState(false);
  useEffect(() => {
    if (!syncing) setPulled(false);
  }, [syncing]);
  const pull = () => {
    setPulled(true);
    requestSync();
  };
  const library = useApp((st) => st.sync);
  const find: Find = (kind, id) => findItem(library, kind, id);
  const sendingItem = sending ? outbox.find((o) => o.id === sending) : undefined;
  const groups = useMemo(
    () => captureRows(ideas, outbox, { paired, error, held: extrasError, sending: sendingItem ? { id: sendingItem.id, progress: progress(sendingItem) } : null }),
    [ideas, outbox, paired, error, extrasError, sendingItem],
  );
  const list = useRef<SectionList<CaptureRow>>(null);
  useImperativeHandle(ref, () => ({
    stopPlayback: () => {
      player.pause();
      setPlayingId(null);
    },
    scrollToTop: () => {
      try {
        list.current?.scrollToLocation({ sectionIndex: 0, itemIndex: 0, viewPosition: 0, animated: true });
      } catch {
        // Empty list: nothing to scroll.
      }
    },
  }));
  const now = Date.now();
  const lg = lang();

  // One player for the kept memos (only one plays at a time).
  const player = useAudioPlayer(null);
  const playerStatus = useAudioPlayerStatus(player);
  const [playingId, setPlayingId] = useState<string | null>(null);
  useEffect(() => {
    if (playingId && playerStatus.didJustFinish) setPlayingId(null);
  }, [playerStatus.didJustFinish, playingId]);
  // Library, a pushed screen or Back over it: the memo stops (it kept playing under the Library).
  useEffect(() => {
    if (active || !playingId) return;
    player.pause();
    setPlayingId(null);
  }, [active, playingId]);
  function togglePlay(o: OutItem) {
    if (playingId === o.id) {
      player.pause();
      setPlayingId(null);
      return;
    }
    player.replace({ uri: o.files[0].uri });
    player.play();
    setPlayingId(o.id);
  }

  function confirmRemove(o: OutItem) {
    if (sending === o.id) return;
    Alert.alert(s().removeConfirmTitle, s().removeConfirmBody, [
      { text: s().cancel, style: "cancel" },
      {
        text: s().remove,
        style: "destructive",
        onPress: () => {
          if (playingId === o.id) {
            player.pause();
            setPlayingId(null);
          }
          removeOut(o.id);
        },
      },
    ]);
  }

  const sections = groups.map((g) => ({ key: g.group, title: GROUP_TITLE[g.group](), data: g.rows }));
  const hasMemoDone = groups.some((g) => g.group === "done" && g.rows.some((r) => r.kind === "out" && r.out.type === "memo"));

  return (
    <View style={{ flex: 1 }}>
      <SectionList
        ref={list}
        sections={sections}
        keyExtractor={(row) => `${row.kind}:${row.id}`}
        renderSectionHeader={({ section }) => <Text style={styles.section} accessibilityRole="header">{section.title}</Text>}
        renderSectionFooter={({ section }) => (section.key === "done" && hasMemoDone ? <Text style={styles.footnote}>{s().keptDays}</Text> : null)}
        ItemSeparatorComponent={() => <View style={{ height: 6 }} />}
        ListHeaderComponent={
          kits.length > 0 || kitProgress ? (
            <View>
              <Text style={styles.section} accessibilityRole="header">{k().section}</Text>
              {kitProgress ? <Text style={[styles.footnote, { marginTop: 0, marginBottom: 6 }]}>{k().arriving(kitProgress.total > 0 ? Math.floor((kitProgress.done / kitProgress.total) * 100) : 0)}</Text> : null}
              <View style={{ gap: 6 }}>
                {kits.map((kit) => (
                  <Pressable key={kit.id} onPress={() => onKit(kit.id)} accessibilityRole="button" style={({ pressed }) => [styles.row, styles.kitRow, pressed && { backgroundColor: C.raised }]}>
                    <Text style={styles.rowTitle} numberOfLines={1}>{k().kitTitle(kit.title)}</Text>
                    <Engrave style={styles.meta}>{[k().rowMeta(kit.files.length, kitCaptionList(kit.captions).length), kit.from, when(kit.receivedAt, now, lg)].filter(Boolean).join(" · ")}</Engrave>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          kits.length > 0 || kitProgress ? undefined :
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle} accessibilityRole="header">{s().emptyCaptureTitle}</Text>
            <Text style={styles.empty}>{s().emptyCapture}</Text>
          </View>
        }
        ListFooterComponent={!paired && sections.length > 0 ? <Text style={styles.footnote}>{s().captureUnpairedNote}</Text> : undefined}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ paddingBottom: 24, flexGrow: 1 }}
        refreshControl={paired ? <RefreshControl refreshing={pulled && syncing} onRefresh={pull} colors={[C.cream]} progressBackgroundColor={C.raised} tintColor={C.cream} /> : undefined}
        renderItem={({ item: row }) => {
          const st = statusLine(row.status, row, find);
          const status = (
            <View style={styles.sub}>
              <View style={{ marginTop: 6 }}>
                <Led color={st.color} size={7} />
              </View>
              <Text style={[styles.rowStatus, row.status.kind === "failed" && { color: C.cream }]} numberOfLines={3}>{st.text}</Text>
            </View>
          );
          if (row.kind === "idea") {
            const label = row.idea.title.trim() || (row.idea.link ? p().untitled : row.idea.text.trim().split("\n")[0]) || "…";
            return (
              <Pressable onPress={() => onIdea(row.idea.id)} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && { backgroundColor: C.raised }]}>
                <Text style={styles.rowTitle} numberOfLines={1}>{label}</Text>
                {status}
                <Engrave style={styles.meta}>{[row.idea.link ? p().prodLabel : s().ideaLabel, row.idea.target?.title, when(row.idea.updatedAt, now, lg)].filter(Boolean).join(" · ")}</Engrave>
              </Pressable>
            );
          }
          const o = row.out;
          const playable = o.type === "memo" && !o.purged && o.files.length > 0;
          const kindLabel = o.type === "memo" ? s().memoLabel : s().sketchLabel;
          const meta = [kindLabel, o.target?.title, when(o.createdAt, now, lg), o.durationMs ? duration(o.durationMs) : null].filter(Boolean).join(" · ");
          const title = o.title.trim() || (o.type === "memo" ? meta : o.files[0]?.name || kindLabel);
          return (
            <Pressable
              onPress={o.state === "draft" ? () => onDraft(o.id) : undefined}
              onLongPress={() => confirmRemove(o)}
              delayLongPress={400}
              accessibilityHint={sending !== o.id ? s().rowActionsHint : undefined}
              accessibilityActions={sending !== o.id ? [{ name: "remove", label: s().remove }] : undefined}
              onAccessibilityAction={(e) => e.nativeEvent.actionName === "remove" && confirmRemove(o)}
              style={({ pressed }) => [styles.row, pressed && { backgroundColor: C.raised }]}
            >
              <Text style={styles.rowTitle} numberOfLines={1}>{title}</Text>
              {status}
              {o.title.trim() || o.type !== "memo" ? <Engrave style={styles.meta}>{meta}</Engrave> : null}
              {row.status.kind === "sending" ? (
                <View style={styles.bar}>
                  <View style={[styles.fill, { width: `${row.status.pct}%` }]} />
                </View>
              ) : null}
              {playable || o.state === "failed" ? (
                <View style={styles.buttons}>
                  {playable ? <Button label={playingId === o.id ? s().stopMemo : s().playMemo} onPress={() => togglePlay(o)} size="compact" /> : null}
                  {o.state === "failed" ? (
                    <Button
                      label={s().retry}
                      onPress={() => {
                        retryOut(o.id);
                        requestSync();
                      }}
                      size="compact"
                    />
                  ) : null}
                </View>
              ) : null}
            </Pressable>
          );
        }}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  section: { marginHorizontal: 12, marginTop: 16, marginBottom: 6, color: C.cream, fontSize: 13, fontWeight: "700" },
  footnote: { color: C.engrave, fontSize: 13, lineHeight: 18, marginHorizontal: 12, marginTop: 8 },
  // One card per capture.
  row: { marginHorizontal: 12, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: C.panel, borderWidth: 1, borderColor: C.rule, borderRadius: RADIUS },
  rowTitle: { color: C.cream, fontSize: 16, fontWeight: "600" },
  kitRow: { minHeight: 56, justifyContent: "center" },
  meta: { marginTop: 4 },
  sub: { flexDirection: "row", gap: 6, marginTop: 3 },
  rowStatus: { color: C.body, fontSize: 13, lineHeight: 18, flexShrink: 1 },
  // Room above and below so the compact buttons' 48 dp touch area fits (Android clips hitSlop to the parent).
  buttons: { flexDirection: "row", gap: 12, marginTop: 4, paddingVertical: 8 },
  bar: { height: 4, backgroundColor: C.rule, borderRadius: 2, marginTop: 8, overflow: "hidden" },
  fill: { height: 4, backgroundColor: C.body },
  emptyBox: { flex: 1, justifyContent: "center", paddingHorizontal: 20, paddingVertical: 32, gap: 8 },
  emptyTitle: { fontFamily: FONT.display, fontSize: 28, color: C.cream, textTransform: "uppercase", letterSpacing: 0.5 },
  empty: { color: C.body, fontSize: 14, lineHeight: 20 },
});
