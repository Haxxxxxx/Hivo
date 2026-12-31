import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { dict, tr } from "../lib/i18n";
import { C, RADIUS, S, T, TAP } from "../theme";

const L = dict({ back: "Back" }, { back: "Retour" });

type Props = {
  title: string;
  /** Omit for a screen with no way back (the header is then just the title). */
  onBack?: () => void;
  /** Defaults to "Back" / "Retour". */
  backLabel?: string;
  /** One control on the right of the Back row (a compact Button, an icon). */
  right?: ReactNode;
  /** Lines under the title (subtitle, facts, actions). */
  children?: ReactNode;
  titleLines?: number;
};

/** A screen's top: a square Back key (its label is read out, not shown)
 * beside the title in condensed caps, the screen's own lines under them,
 * then the section rule. */
export function ScreenHeader({ title, onBack, backLabel, right, children, titleLines = 2 }: Props) {
  const back = backLabel ?? tr(L).back;
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        {onBack ? (
          <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={back} hitSlop={{ top: S.xs, bottom: S.xs, left: S.sm, right: S.xs }} style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
            <Text style={styles.backText}>‹</Text>
          </Pressable>
        ) : null}
        <View style={styles.titles}>
          <Text style={T.title} numberOfLines={titleLines} accessibilityRole="header">
            {title}
          </Text>
          {children}
        </View>
        {right}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: S.lg, paddingTop: S.sm, paddingBottom: S.md, borderBottomWidth: 1, borderBottomColor: C.rule },
  row: { flexDirection: "row", alignItems: "flex-start", gap: S.md, minHeight: TAP },
  back: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: RADIUS, borderWidth: 1, borderColor: C.ruleStrong, backgroundColor: C.panel },
  pressed: { backgroundColor: C.raised },
  backText: { color: C.cream, fontSize: 26, lineHeight: 30, marginTop: -3 },
  titles: { flex: 1, minHeight: 44, justifyContent: "center" },
});
