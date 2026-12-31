import { Pressable, StyleSheet, Text, View } from "react-native";
import { tr } from "../lib/i18n";
import type { Tab } from "../lib/nav";
import { T } from "../strings";
import { C, FONT, RADIUS, S, TAP } from "../theme";

/** Capture | Library at the top, Settings beside them. The badge counts only
 * what needs the user. Selection is cream on black (never orange). */
export function TabBar({ tab, onTab, badge, onSettings }: { tab: Tab; onTab: (t: Tab) => void; badge: number; onSettings: () => void }) {
  const t = tr(T);
  const tabs: { id: Tab; label: string }[] = [
    { id: "capture", label: t.tabCapture },
    { id: "library", label: t.tabLibrary },
  ];
  return (
    <View style={styles.bar}>
      <View style={styles.switch} accessibilityRole="tablist">
        {tabs.map(({ id, label }) => {
          const on = tab === id;
          return (
            <Pressable
              key={id}
              onPress={() => onTab(id)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={id === "capture" && badge > 0 ? `${label}, ${badge}` : label}
              style={({ pressed }) => [styles.tab, on && styles.tabOn, pressed && !on && { backgroundColor: C.raised }]}
            >
              <Text style={[styles.label, on && { color: C.chassis }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                {label}
              </Text>
              {id === "capture" && badge > 0 ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{badge}</Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      <Pressable onPress={onSettings} accessibilityRole="button" accessibilityLabel={t.settings} style={({ pressed }) => [styles.gear, pressed && { backgroundColor: C.raised }]}>
        <Text style={styles.gearIcon}>{"⚙︎"}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", gap: S.sm, paddingHorizontal: S.md, paddingTop: S.sm, paddingBottom: S.xs, backgroundColor: C.chassis },
  switch: { flex: 1, flexDirection: "row", padding: 3, gap: 3, borderWidth: 1, borderColor: C.rule, borderRadius: RADIUS, backgroundColor: C.well },
  tab: { flex: 1, minHeight: TAP - 8, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 6, borderRadius: RADIUS - 1 },
  tabOn: { backgroundColor: C.cream },
  label: { fontFamily: FONT.display, fontSize: 17, letterSpacing: 0.6, textTransform: "uppercase", color: C.body, flexShrink: 1 },
  badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: C.warn, alignItems: "center", justifyContent: "center" },
  badgeText: { color: C.chassis, fontSize: 12, fontWeight: "700" },
  gear: { width: TAP, height: TAP, alignItems: "center", justifyContent: "center", borderRadius: RADIUS, borderWidth: 1, borderColor: C.ruleStrong, backgroundColor: C.panel },
  gearIcon: { color: C.cream, fontSize: 22 },
});
