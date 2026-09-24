import { StyleSheet, type NativeSyntheticEvent } from "react-native";
import { Camera, Map } from "@maplibre/maplibre-react-native";
import type { PressEvent } from "@maplibre/maplibre-react-native";

/**
 * Map rendering is deliberately separated from provider configuration.
 * Mansa Control supplies an approved MapLibre style URL; the mobile client must
 * never silently fall back to a public tile endpoint for personal addresses.
 */
export function ControlledMap({
  latitude,
  longitude,
  onSelect,
  styleUrl,
}: {
  latitude: number;
  longitude: number;
  onSelect: (point: { latitude: number; longitude: number }) => void;
  styleUrl: string;
}) {
  return (
    <Map
      attribution
      attributionPosition={{ bottom: 8, right: 8 }}
      compass
      logo
      mapStyle={styleUrl}
      onPress={(event: NativeSyntheticEvent<PressEvent>) => {
        onSelect({ latitude: event.nativeEvent.lngLat[1], longitude: event.nativeEvent.lngLat[0] });
      }}
      preferredFramesPerSecond={30}
      style={styles.map}
    >
      <Camera initialViewState={{ center: [longitude, latitude], zoom: 15 }} />
    </Map>
  );
}

const styles = StyleSheet.create({
  map: { height: 260, width: "100%" },
});
