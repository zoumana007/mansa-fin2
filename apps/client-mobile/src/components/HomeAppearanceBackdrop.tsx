import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Svg, {
  Defs,
  FeColorMatrix,
  Filter,
  Image as SvgImage,
  LinearGradient,
  Rect,
  Stop,
} from "react-native-svg";
import {
  homeAppearancePresets,
  homePhotoFrame,
  type HomeAppearance,
} from "../theme/home-appearance";

export function HomeAppearanceBackdrop({ appearance }: { appearance: HomeAppearance }) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  if (appearance.kind === "obsidian") return null;
  const photo = appearance.kind === "photo" ? appearance : null;
  const tint =
    appearance.kind === "photo" ? "#322419" : homeAppearancePresets[appearance.kind].backdrop;
  const frame = photo === null ? null : homePhotoFrame(photo);
  const cinematic = photo?.treatment === "cinematic";
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={({ nativeEvent: { layout } }) => {
        setSize((current) =>
          current.width === layout.width && current.height === layout.height
            ? current
            : { width: layout.width, height: layout.height },
        );
      }}
      style={styles.frame}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <Filter id="homePhotoMonochrome">
            <FeColorMatrix type="saturate" values="0" />
          </Filter>
          <LinearGradient id="homePhotoFade" x1="0" y1="0" x2="0" y2="100%">
            <Stop
              offset="0"
              stopColor={photo === null || cinematic ? tint : "#08090B"}
              stopOpacity={photo === null ? 1 : 0.78}
            />
            <Stop offset="0.56" stopColor="#08090B" stopOpacity={photo === null ? 0.72 : 0.73} />
            <Stop offset="1" stopColor="#101216" stopOpacity={1} />
          </LinearGradient>
        </Defs>
        {photo === null || frame === null ? (
          <Rect width="100%" height="100%" fill={tint} />
        ) : (
          <SvgImage
            transform={[
              { translateX: (size.width * frame.x) / 100 },
              { translateY: (size.height * frame.y) / 100 },
            ]}
            width={`${String(frame.size)}%`}
            height={`${String(frame.size)}%`}
            href={{ uri: photo.uri }}
            preserveAspectRatio="xMidYMid slice"
            {...(photo.treatment === "monochrome" ? { filter: "url(#homePhotoMonochrome)" } : {})}
          />
        )}
        <Rect width="100%" height="100%" fill="url(#homePhotoFade)" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { position: "absolute", top: 0, bottom: 0, left: 0, right: 0, overflow: "hidden" },
});
