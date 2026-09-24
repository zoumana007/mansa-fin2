import { StyleSheet, View, type NativeSyntheticEvent } from "react-native";
import { Camera, Map, Marker } from "@maplibre/maplibre-react-native";
import type { PressEvent } from "@maplibre/maplibre-react-native";

/**
 * Map rendering is deliberately separated from provider configuration.
 * Mansa Control supplies an approved MapLibre style URL; the mobile client must
 * never silently fall back to a public tile endpoint for personal addresses.
 */
export function ControlledMap({
  latitude,
  longitude,
  markers = [],
  onSelect,
  styleUrl,
  zoom = 15,
}: {
  latitude: number;
  longitude: number;
  markers?: { id: string; latitude: number; longitude: number }[];
  onSelect?: (point: { latitude: number; longitude: number }) => void;
  styleUrl: string;
  zoom?: number;
}) {
  return (
    <Map
      attribution
      attributionPosition={{ bottom: 8, right: 8 }}
      compass
      logo
      mapStyle={styleUrl}
      onPress={(event: NativeSyntheticEvent<PressEvent>) => {
        onSelect?.({ latitude: event.nativeEvent.lngLat[1], longitude: event.nativeEvent.lngLat[0] });
      }}
      preferredFramesPerSecond={30}
      style={styles.map}
    >
      <Camera initialViewState={{ center: [longitude, latitude], zoom }} />
      {markers.map((marker) => (
        <Marker anchor="bottom" id={marker.id} key={marker.id} lngLat={[marker.longitude, marker.latitude]}>
          <View style={styles.marker} />
        </Marker>
      ))}
    </Map>
  );
}

const styles = StyleSheet.create({
  map: { height: 260, width: "100%" },
  marker: { backgroundColor: "#e0ac55", borderColor: "#071610", borderRadius: 9, borderWidth: 2, height: 18, width: 18 },
});
