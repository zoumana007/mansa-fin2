import { StyleSheet, Text, TurboModuleRegistry, View } from "react-native";
import type { ComponentType } from "react";

interface MapLibreComponents {
  Camera: ComponentType<Record<string, unknown>>;
  Map: ComponentType<Record<string, unknown>>;
  Marker: ComponentType<Record<string, unknown>>;
}

let mapLibreComponents: MapLibreComponents | null | undefined;

function resolveMapLibre(): MapLibreComponents | null {
  // Expo Go has no MapLibre native binary. Do not even resolve its JS bridge
  // there: the module registry would throw before the fallback can render.
  if (!TurboModuleRegistry.get("MLRNCameraModule")) return null;

  if (mapLibreComponents !== undefined) return mapLibreComponents;

  try {
    // Expo Go does not ship MapLibre's native module. Loading it lazily keeps the
    // authenticated client usable while a development build is not installed.
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- guarded lazy native bridge resolution.
    mapLibreComponents = require("@maplibre/maplibre-react-native") as MapLibreComponents;
  } catch {
    mapLibreComponents = null;
  }

  return mapLibreComponents;
}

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
  const nativeMap = resolveMapLibre();
  if (!nativeMap) {
    return (
      <View accessibilityRole="alert" style={styles.unavailable}>
        <Text style={styles.unavailableTitle}>Carte disponible dans la version native Mansa</Text>
        <Text style={styles.unavailableCopy}>
          Aucune carte publique ni localisation simulée n’est affichée.
        </Text>
      </View>
    );
  }

  const { Camera, Map, Marker } = nativeMap;

  return (
    <Map
      attribution
      attributionPosition={{ bottom: 8, right: 8 }}
      compass
      logo
      mapStyle={styleUrl}
      onPress={(event: { nativeEvent: { lngLat: [number, number] } }) => {
        onSelect?.({
          latitude: event.nativeEvent.lngLat[1],
          longitude: event.nativeEvent.lngLat[0],
        });
      }}
      preferredFramesPerSecond={30}
      style={styles.map}
    >
      <Camera initialViewState={{ center: [longitude, latitude], zoom }} />
      {markers.map((marker) => (
        <Marker
          anchor="bottom"
          id={marker.id}
          key={marker.id}
          lngLat={[marker.longitude, marker.latitude]}
        >
          <View style={styles.marker} />
        </Marker>
      ))}
    </Map>
  );
}

const styles = StyleSheet.create({
  map: { height: 260, width: "100%" },
  marker: {
    backgroundColor: "#e0ac55",
    borderColor: "#071610",
    borderRadius: 9,
    borderWidth: 2,
    height: 18,
    width: 18,
  },
  unavailable: {
    alignItems: "center",
    backgroundColor: "#111915",
    borderColor: "#294036",
    borderRadius: 16,
    borderWidth: 1,
    gap: 6,
    height: 180,
    justifyContent: "center",
    padding: 20,
  },
  unavailableCopy: { color: "#98a69e", fontSize: 13, lineHeight: 19, textAlign: "center" },
  unavailableTitle: { color: "#f3f6f4", fontSize: 15, fontWeight: "700", textAlign: "center" },
});
