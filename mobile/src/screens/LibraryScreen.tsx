import { useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { p } from "../prodStrings";
import { FlatList, Keyboard, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { PairingUnreadable } from "../components/PairingUnreadable";
import { Button, Facts, Led } from "../components/ui";
import { tr } from "../lib/i18n";
import { allItems, filterItems, isGone, itemKey, KINDS, type Item, type Kind } from "../lib/sync";
import { requestSync, useApp } from "../store";
import { T } from "../strings";
import { C, FONT, RADIUS, STAGE_COLOR, UNSORTED_COLOR } from "../theme";

type Props = {
  kind: Kind;
  onKind: (k: Kind) => void;
  onOpen: (item: Item) => void;
  onPair: () => void;
  /** Opens "Add a YouTube link" (Saved prods only). */
  onAddLink: () => void;
};

/** Saved prods | Beats | Songs from the computer. Stays mounted under the
 * note screen (App.tsx), so the search and the scroll survive a note. */
export function LibraryScreen({ kind, onKind, onOpen, onPair, onAddLink }: Props) {
  const sync = useApp((st) => st.sync);
  const unreadable = useApp((st) => st.pairingUnreadable);
  const paired = useApp((st) => st.pairing !== null);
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
  const [query, setQuery] = useState("");
  const search = useRef<ComponentRef<typeof TextInput>>(null);
  // The keyboard closed (Back): let go of the field too, or it keeps taking the hardware Back.
  useEffect(() => {
    const sub = Keyboard.addListener("keyboardDidHide", () => search.current?.blur());
    return () => sub.remove();
  }, []);
  const t = tr(T);
  const label: Record<Kind, string> = { prod: t.tabProd, beat: t.tabBeat, song: t.tabSong };
  const all = useMemo(() => allItems(sync), [sync]);
  const items = useMemo(() => filterItems(all, kind, query, sync), [all, sync, kind, query]);
  const total = useMemo(() => all.filter((i) => i.kind === kind).length, [all, kind]);

  if (!paired && unreadable) return <PairingUnreadable />;
  if (!paired) {
    return (
      <ScrollView contentContainerStyle={styles.unpaired}>
        <Text style={styles.unpairedText}>{t.libUnpaired}</Text>
        <PairSteps />
        {/* The main action sits at the bottom, under the thumb. */}
        <View style={{ flex: 1, minHeight: 20 }} />
        <Button label={t.scan} variant="primary" onPress={onPair} />
      </ScrollView>
    );
  }

  // "Loading" only before the first sync: after it, an empty tab is empty, syncing or not.
  const empty = total > 0 ? t.noMatch : sync.lastSyncAt === null ? t.loadingLibrary : t.libEmpty;

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.tabs} accessibilityRole="tablist">
        {KINDS.map((k) => (
          <Pressable key={k} onPress={() => onKind(k)} style={[styles.tab, kind === k && styles.tabOn]} accessibilityRole="tab" accessibilityState={{ selected: kind === k }}>
            <Text style={[styles.tabText, kind === k && { color: C.chassis }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}>
              {label[k]}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.searchBox}>
        <TextInput
          ref={search}
          value={query}
          onChangeText={setQuery}
          placeholder={t.search}
          placeholderTextColor={C.engrave}
          accessibilityLabel={t.searchLabel}
          style={styles.search}
          autoCorrect={false}
          returnKeyType="search"
        />
        {query ? (
          // Android has no clear button of its own (clearButtonMode is iOS-only).
          <Pressable onPress={() => setQuery("")} accessibilityRole="button" accessibilityLabel={t.clearSearch} style={styles.clear}>
            <Text style={styles.clearText}>×</Text>
          </Pressable>
        ) : null}
      </View>
      <FlatList
        data={items}
        keyExtractor={(i) => itemKey(i.kind, i.id)}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ItemSeparatorComponent={() => <View style={{ height: 1, marginHorizontal: 12, backgroundColor: C.rule }} />}
        ListHeaderComponent={items.length > 0 ? <View style={styles.listEdge} /> : undefined}
        ListFooterComponent={items.length > 0 ? <View style={styles.listEdge} /> : undefined}
        ListEmptyComponent={<Text style={styles.empty}>{empty}</Text>}
        refreshControl={<RefreshControl refreshing={pulled && syncing} onRefresh={pull} colors={[C.cream]} progressBackgroundColor={C.ruleStrong} tintColor={C.cream} />}
        renderItem={({ item }) => {
          const key = itemKey(item.kind, item.id);
          return (
            <Row
              item={item}
              hasNote={(sync.pending[key]?.text ?? sync.gone[key]?.note ?? item.note).trim().length > 0}
              pending={!!sync.pending[key]}
              conflict={key in sync.conflicts}
              gone={isGone(sync, item.kind, item.id)}
              onPress={() => onOpen(item)}
            />
          );
        }}
      />
      {/* A prod can be added from here: a YouTube link, sent to the computer at the next sync. */}
      {kind === "prod" ? (
        <View style={styles.addBar}>
          <Button label={p().addLink} onPress={onAddLink} style={{ minHeight: 48 }} />
        </View>
      ) : null}
    </View>
  );
}

/** The three steps to pair, on the computer then here. */
export function PairSteps() {
  const t = tr(T);
  return (
    <View style={{ marginTop: 6 }}>
      {[t.pairStep1, t.pairStep2, t.pairStep3].map((step, i) => (
        <View key={i} style={styles.step}>
          <Text style={styles.stepNum}>{i + 1}</Text>
          <Text style={styles.stepText}>{step}</Text>
        </View>
      ))}
    </View>
  );
}

function Row({ item, hasNote, pending, conflict, gone, onPress }: { item: Item; hasNote: boolean; pending: boolean; conflict: boolean; gone: boolean; onPress: () => void }) {
  const t = tr(T);
  const facts = (item.bpm !== null && item.bpm > 0) || !!item.key?.trim();
  const sub = gone ? t.gone : item.kind === "song" && item.stage ? t.stage[item.stage] ?? item.subtitle : item.subtitle;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && { backgroundColor: C.raised }]}>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle} numberOfLines={1}>{item.title}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", marginTop: 3 }}>
          {gone ? (
            <View style={{ marginRight: 6 }}>
              <Led color={C.missing} size={7} />
            </View>
          ) : item.kind === "song" ? (
            <View style={{ marginRight: 6 }}>
              <Led color={item.stage ? STAGE_COLOR[item.stage] ?? UNSORTED_COLOR : UNSORTED_COLOR} size={7} />
            </View>
          ) : null}
          <Text style={styles.rowSub} numberOfLines={1}>{sub}</Text>
        </View>
      </View>
      <View style={styles.right}>
        {/* Wraps under itself at a large font size instead of being cut (smoke polish). */}
        {facts ? <Facts bpm={item.bpm} musicalKey={item.key} style={{ textAlign: "right" }} numberOfLines={2} /> : null}
        {conflict || hasNote || pending ? (
          // The LED with its word: the state is never colour alone.
          <View style={styles.noteState} accessible accessibilityLabel={conflict ? t.conflictLed : pending ? t.noteWaiting : t.hasNote}>
            <Led color={conflict ? C.hot : pending ? C.warn : C.ok} size={7} />
            <Text style={[styles.noteWord, { color: conflict ? C.hot : pending ? C.warn : C.ok }]} numberOfLines={1}>
              {conflict ? t.noteWordConflict : pending ? t.noteWordWaiting : t.noteWord}
            </Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: "row", gap: 3, padding: 3, marginHorizontal: 12, marginTop: 12, borderWidth: 1, borderColor: C.rule, borderRadius: RADIUS, backgroundColor: C.well },
  // 48 dp with the frame: the smallest comfortable tap target.
  tab: { flex: 1, minHeight: 42, paddingVertical: 6, paddingHorizontal: 4, alignItems: "center", justifyContent: "center", borderRadius: RADIUS - 1 },
  tabOn: { backgroundColor: C.cream },
  tabText: { fontFamily: FONT.display, fontSize: 15, color: C.body, textTransform: "uppercase", letterSpacing: 0.5, textAlign: "center" },
  searchBox: { marginHorizontal: 12, marginVertical: 10, flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: C.rule, borderRadius: RADIUS, backgroundColor: C.chassis },
  search: { flex: 1, minHeight: 48, paddingHorizontal: 10, paddingVertical: 8, color: C.cream, fontSize: 15 },
  clear: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  clearText: { color: C.body, fontSize: 24, lineHeight: 26 },
  row: { flexDirection: "row", alignItems: "center", marginHorizontal: 12, paddingHorizontal: 12, paddingVertical: 12, backgroundColor: C.panel, borderLeftWidth: 1, borderRightWidth: 1, borderColor: C.rule },
  listEdge: { height: 1, marginHorizontal: 12, backgroundColor: C.rule },
  addBar: { paddingHorizontal: 12, paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.rule, backgroundColor: C.panel },
  noteState: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 5 },
  noteWord: { fontSize: 12 },
  step: { flexDirection: "row", gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.rule },
  rowTitle: { color: C.cream, fontSize: 16, fontWeight: "600" },
  rowSub: { color: C.body, fontSize: 13, flexShrink: 1 },
  // BPM · key keeps its words: the title (one line, cut) gives way; a very long key wraps within half the row.
  right: { alignItems: "flex-end", marginLeft: 12, maxWidth: "50%", flexShrink: 0 },
  // Starts below where Android's pull spinner rests (it sat on the text: device pass, 2026-11-04).
  empty: { color: C.engrave, textAlign: "center", padding: 32, paddingTop: 88, fontSize: 14, lineHeight: 20 },
  unpaired: { padding: 16, flexGrow: 1 },
  unpairedText: { color: C.body, fontSize: 15, lineHeight: 21 },
  stepNum: { fontFamily: FONT.display, fontSize: 26, lineHeight: 28, color: C.cream, width: 20 },
  stepText: { color: C.body, fontSize: 15, lineHeight: 21, flex: 1 },
});
