import { useState } from "react";
import { Image, StyleSheet, View } from "react-native";
import type { MansaPlusDestination } from "../api/mansa-plus";
import type { ImageSourcePropType } from "react-native";

const editorialAtlas = require("../../assets/mansaplus-editorial-v1.jpg") as ImageSourcePropType;

const tiles: Partial<Record<MansaPlusDestination, number>> = {
  LOUNGES: 0, FLIGHTS: 1, TRAVEL: 2, ESIM: 3, GIFT_CARDS: 4, FAST_TRACK: 5,
  EVENTS: 6, EXPERIENCES: 7, TRAVEL_INSURANCE: 8, PARTNERS: 7, POINTS: 4,
  DONATIONS: 6, POINTS_POCKET: 4,
};

export function PlusEditorialImage({ destination, imageUrl, compact = false }: { destination?: MansaPlusDestination | undefined; imageUrl?: string | undefined; compact?: boolean }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const tile = destination === undefined ? undefined : tiles[destination];
  if (!imageUrl && tile === undefined) return null;
  return <View style={[styles.cover, compact && styles.compact]} accessible={false} onLayout={({ nativeEvent: { layout } }) => {
    setSize(current => current.width === layout.width && current.height === layout.height ? current : { width: layout.width, height: layout.height });
  }}>
    {imageUrl && failedUrl !== imageUrl
      ? <Image source={{ uri: imageUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" onError={() => setFailedUrl(imageUrl)} />
      : tile !== undefined && size.width > 0 && size.height > 0 ? <EditorialTile tile={tile} width={size.width} height={size.height} /> : null}
  </View>;
}

function EditorialTile({ tile, width, height }: { tile: number; width: number; height: number }) {
  const tileWidth = Math.max(width, height * 1.5);
  const tileHeight = tileWidth / 1.5;
  return <Image source={editorialAtlas} resizeMode="stretch" style={{
    position: "absolute", width: tileWidth * 3, height: tileHeight * 3,
    left: -tileWidth * (tile % 3) + (width - tileWidth) / 2,
    top: -tileHeight * Math.floor(tile / 3) + (height - tileHeight) / 2,
  }} />;
}

const styles = StyleSheet.create({
  cover: { height: 154, borderRadius: 16, overflow: "hidden", backgroundColor: "#252331" },
  compact: { height: 84, borderRadius: 10 },
});
