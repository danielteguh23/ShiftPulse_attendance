import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MapView, { Circle, Marker } from 'react-native-maps';
import { useLanguageStore } from '@/stores/languageStore';
import { useThemeStore } from '@/stores/themeStore';
import { RADII } from '@/theme/palette';

export interface BranchMapCanvasProps {
  branchName: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  onSelectCoordinate: (lat: number, lng: number) => void;
}

export function BranchMapCanvas({
  branchName,
  latitude,
  longitude,
  radiusMeters,
  onSelectCoordinate,
}: BranchMapCanvasProps) {
  const palette = useThemeStore((state) => state.palette);
  const isEn = useLanguageStore((state) => state.language) === 'en';

  return (
    <View style={[styles.container, { borderColor: palette.border }]}>
      <MapView
        style={styles.map}
        region={{
          latitude,
          longitude,
          latitudeDelta: 0.006,
          longitudeDelta: 0.006,
        }}
        onPress={(e) => {
          const coord = e.nativeEvent.coordinate;
          onSelectCoordinate(coord.latitude, coord.longitude);
        }}
      >
        <Marker
          draggable
          coordinate={{ latitude, longitude }}
          title={branchName}
          description={
            isEn ? `Geofence radius ${radiusMeters}m` : `Radius geofence ${radiusMeters}m`
          }
          onDragEnd={(e) => {
            const coord = e.nativeEvent.coordinate;
            onSelectCoordinate(coord.latitude, coord.longitude);
          }}
        />
        <Circle
          center={{ latitude, longitude }}
          radius={radiusMeters}
          strokeWidth={2}
          strokeColor={palette.accent}
          fillColor={
            palette.mode === 'dark'
              ? 'rgba(245, 158, 11, 0.22)'
              : 'rgba(180, 83, 9, 0.18)'
          }
        />
      </MapView>
      <View style={[styles.captionBar, { backgroundColor: palette.surfaceElevated }]}>
        <Text style={[styles.captionText, { color: palette.textSecondary }]}>
          {isEn
            ? 'Tap the map or drag the pin to move the branch geofence center.'
            : 'Ketuk peta atau geser pin untuk memindahkan titik pusat geofence cabang.'}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: RADII.card,
    borderWidth: 1,
    overflow: 'hidden',
  },
  map: {
    width: '100%',
    height: 230,
  },
  captionBar: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  captionText: {
    fontSize: 12,
  },
});
