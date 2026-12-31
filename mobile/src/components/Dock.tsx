import { Pressable, StyleSheet, Text, View } from "react-native";
import { s } from "../inboxStrings";
import { p } from "../prodStrings";
import { C, FONT, RADIUS, S } from "../theme";

/** The Capture dock: Record (the main action, orange), Idea, File, Link (a prod from a YouTube link). */
export function Dock({ onRecord, onIdea, onFile, onLink }: { onRecord: () => void; onIdea: () => void; onFile: () => void; onLink: () => void }) {
  return (
    <View style={styles.dock}>
      <Pressable onPress={onRecord} accessibilityRole="button" style={({ pressed }) => [styles.key, styles.record, pressed && { backgroundColor: C.hotHover }]}>
        <Text style={[styles.label, { color: C.chassis }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{s().record}</Text>
      </Pressable>
      <Pressable onPress={onIdea} accessibilityRole="button" accessibilityLabel={s().newIdea} style={({ pressed }) => [styles.key, pressed && { backgroundColor: C.raised }]}>
        <Text style={styles.label} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{s().dockIdea}</Text>
      </Pressable>
      <Pressable onPress={onFile} accessibilityRole="button" accessibilityLabel={s().addFile} style={({ pressed }) => [styles.key, pressed && { backgroundColor: C.raised }]}>
        <Text style={styles.label} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{s().dockFile}</Text>
      </Pressable>
      <Pressable onPress={onLink} accessibilityRole="button" accessibilityLabel={p().addLink} style={({ pressed }) => [styles.key, pressed && { backgroundColor: C.raised }]}>
        <Text style={styles.label} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{p().dockLink}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  dock: { flexDirection: "row", gap: S.sm, paddingHorizontal: S.md, paddingTop: S.sm, paddingBottom: S.sm, borderTopWidth: 1, borderTopColor: C.rule, backgroundColor: C.panel },
  key: { flex: 1, minHeight: 56, alignItems: "center", justifyContent: "center", paddingHorizontal: 6, borderRadius: RADIUS, borderWidth: 1, borderColor: C.ruleStrong, backgroundColor: C.chassis },
  record: { flex: 2, backgroundColor: C.hot, borderColor: C.hot },
  label: { fontFamily: FONT.display, fontSize: 17, letterSpacing: 0.6, textTransform: "uppercase", color: C.cream },
});
