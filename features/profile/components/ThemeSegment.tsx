import { useCallback, useEffect, useRef, useState } from "react";
import {
    Animated,
    Easing,
    Pressable,
    StyleSheet,
    Text,
    View,
    type LayoutChangeEvent,
} from "react-native";
import { useReducedMotion } from "react-native-reanimated";

export type ThemeMode = "light" | "dark" | "system";

interface ThemeSegmentProps {
  value: ThemeMode;
  onChange: (theme: ThemeMode) => void;
}

const OPTIONS: ThemeMode[] = ["light", "dark", "system"];

const LABELS: Record<ThemeMode, string> = {
  light: "Light",
  dark: "Dark",
  system: "System",
};

const ThemeSegment = ({ value, onChange }: ThemeSegmentProps) => {
  const reduceMotion = useReducedMotion();

  const [barWidth, setBarWidth] = useState(0);
  const [translateX] = useState(() => new Animated.Value(0));

  const positionRef = useRef(0);
  const initializedRef = useRef(false);

  const activeIndex = OPTIONS.indexOf(value);
  const segmentWidth = (barWidth - 8) / 3;

  const handleLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const width = event.nativeEvent.layout.width;

      if (!initializedRef.current) {
        const initialPosition = activeIndex * ((width - 8) / 3);

        translateX.setValue(initialPosition);
        positionRef.current = initialPosition;
        initializedRef.current = true;
      }

      setBarWidth(width);
    },
    [activeIndex, translateX],
  );

  useEffect(() => {
    if (segmentWidth <= 0 || activeIndex < 0) return;

    const target = activeIndex * segmentWidth;

    if (!initializedRef.current) {
      translateX.setValue(target);
      positionRef.current = target;
      initializedRef.current = true;
      return;
    }

    if (positionRef.current === target) return;

    positionRef.current = target;

    if (reduceMotion) {
      translateX.setValue(target);
      return;
    }

    const animation = Animated.timing(translateX, {
      toValue: target,
      duration: 350,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    });

    animation.start();

    return () => animation.stop();
  }, [activeIndex, segmentWidth, reduceMotion, translateX]);

  return (
    <View style={styles.container}>
      <View style={styles.tabContainer} onLayout={handleLayout}>
        {segmentWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.slider,
              { width: segmentWidth },
              { transform: [{ translateX }] },
            ]}
          />
        )}

        {OPTIONS.map((option) => {
          const isActive = value === option;

          return (
            <Pressable
              key={option}
              style={styles.tab}
              onPress={() => onChange(option)}
              accessibilityRole="radio"
              accessibilityState={{ selected: isActive }}
            >
              <Text style={[styles.tabText, isActive && styles.activeTabText]}>
                {LABELS[option]}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

export default ThemeSegment;

const styles = StyleSheet.create({
  container: {
    width: "100%",
    marginBottom: 20,
  },
  tabContainer: {
    flexDirection: "row",
    backgroundColor: "#E5E5EA",
    borderRadius: 999,
    padding: 4,
    position: "relative",
  },
  slider: {
    position: "absolute",
    top: 4,
    left: 4,
    bottom: 4,
    backgroundColor: "#FFFFFF",
    borderRadius: 999,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    borderRadius: 999,
    zIndex: 1,
  },
  tabText: {
    color: "#777777",
    fontSize: 13,
    fontWeight: "500",
  },
  activeTabText: {
    color: "#222222",
    fontWeight: "700",
  },
});
