/**
 * Interactive map showing active stream locations.
 * expo-maps (alpha): Apple Maps on iOS, Google Maps on Android, both
 * forced to their native dark styles. Platform prop shapes differ, so
 * each platform gets its own correctly-typed view instead of one
 * conditional-spread component.
 */
import React, { Component, useState, type ReactNode } from 'react';
import { View, Platform } from 'react-native';
import { AppleMaps, GoogleMaps } from 'expo-maps';
import { Map as MapIcon } from 'lucide-react-native';
import type { ActiveSession } from '@tracearr/shared';
import { ACCENT_COLOR, colors } from '@/lib/theme';
import { appleZoom, fitCamera, googleZoom } from '@/lib/mapCamera';
import { getMediaDisplay } from '@/lib/mediaDisplay';
import { countryName } from '@/lib/regionNames';
import { Text } from '@/components/ui/text';
import { useProfileLabels } from '@/hooks/useProfileLabels';
import { useTranslation } from '@tracearr/translations/mobile';
import { useStreamDots } from './streamDots';

class MapErrorBoundary extends Component<
  { children: ReactNode; height: number; fallbackText: string },
  { hasError: boolean; error: Error | null }
> {
  constructor(props: { children: ReactNode; height: number; fallbackText: string }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('StreamMap crashed:', error.message);
    console.error('Component stack:', errorInfo.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <View
          className="bg-card items-center justify-center gap-2 overflow-hidden rounded-xl"
          style={{ height: this.props.height }}
        >
          <MapIcon size={32} color={colors.icon.default} />
          <Text className="text-muted-foreground text-sm">{this.props.fallbackText}</Text>
          {__DEV__ && this.state.error && (
            <Text className="text-danger px-4 text-center text-xs">{this.state.error.message}</Text>
          )}
        </View>
      );
    }
    return this.props.children;
  }
}

interface StreamMapProps {
  sessions: ActiveSession[];
  height?: number;
  serverColor?: (serverId: string) => string | null;
}

type SessionWithLocation = ActiveSession & {
  geoLat: number;
  geoLon: number;
};

function hasLocation(session: ActiveSession): session is SessionWithLocation {
  return session.geoLat != null && session.geoLon != null;
}

interface Place {
  key: string;
  latitude: number;
  longitude: number;
  color: string;
  streams: number;
  title: string;
  snippet: string;
}

const MAX_NAMES = 2;

/** Streams at one spot share a dot, so their names do not print over each other. */
function groupByPlace(
  sessions: SessionWithLocation[],
  personLabel: (session: SessionWithLocation) => string,
  serverColor?: (serverId: string) => string | null
): Place[] {
  const groups = new Map<string, SessionWithLocation[]>();
  for (const session of sessions) {
    const key = `${session.geoLat.toFixed(2)},${session.geoLon.toFixed(2)},${session.server.id}`;
    const group = groups.get(key);
    if (group) group.push(session);
    else groups.set(key, [session]);
  }

  return [...groups].flatMap(([key, group]) => {
    const [first] = group;
    if (!first) return [];
    const people = [...new Set(group.map(personLabel))];
    const more = people.length - MAX_NAMES;
    const location = [first.geoCity, first.geoCountry && countryName(first.geoCountry)]
      .filter(Boolean)
      .join(', ');
    return {
      key,
      latitude: first.geoLat,
      longitude: first.geoLon,
      color: serverColor?.(first.server.id) ?? ACCENT_COLOR,
      streams: group.length,
      title: people.slice(0, MAX_NAMES).join(', ') + (more > 0 ? ` +${more}` : ''),
      snippet: [...group.map((s) => getMediaDisplay(s).title), location].filter(Boolean).join('\n'),
    };
  });
}

export function StreamMap({ sessions, height = 300, serverColor }: StreamMapProps) {
  const { t } = useTranslation(['mobile', 'common']);
  const { profileLabel } = useProfileLabels();
  const [width, setWidth] = useState(0);

  const personLabel = (session: ActiveSession) => {
    const name = session.user?.identityName ?? session.user?.username ?? t('common:labels.unknown');
    return session.nonMainProfile ? `${name} · ${profileLabel(session.nonMainProfile)}` : name;
  };
  const places = groupByPlace(sessions.filter(hasLocation), personLabel, serverColor);
  const dots = useStreamDots(places.map((place) => place.color));

  if (places.length === 0) {
    return (
      <View
        className="bg-card items-center justify-center overflow-hidden rounded-xl"
        style={{ height }}
      >
        <Text className="text-muted-foreground text-sm">{t('mobile:map.noData')}</Text>
      </View>
    );
  }

  const camera = fitCamera(
    places.map((place) => ({
      lat: place.latitude,
      lon: place.longitude,
      weight: place.streams,
    })),
    { width, height }
  );
  const coordinates = { latitude: camera.latitude, longitude: camera.longitude };
  const markers = places.map((place) => ({
    id: place.key,
    coordinates: { latitude: place.latitude, longitude: place.longitude },
    title: place.title,
    icon: dots?.get(place.color),
    anchor: { x: 0.5, y: 0.5 },
  }));

  return (
    <MapErrorBoundary height={height} fallbackText={t('mobile:map.unavailable')}>
      <View
        accessible
        accessibilityLabel={places.map((place) => `${place.title}, ${place.snippet}`).join('. ')}
        className="bg-card overflow-hidden rounded-xl"
        style={{ height }}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      >
        {width === 0 || !dots ? null : Platform.OS === 'ios' ? (
          <AppleMaps.View
            style={{ flex: 1 }}
            cameraPosition={{
              coordinates,
              zoom: appleZoom(camera.world, camera.latitude, { width, height }),
            }}
            colorScheme={AppleMaps.MapColorScheme.DARK}
            annotations={markers}
            properties={{
              pointsOfInterest: { including: [] },
            }}
            uiSettings={{
              compassEnabled: false,
              scaleBarEnabled: false,
              togglePitchEnabled: false,
              myLocationButtonEnabled: false,
            }}
          />
        ) : (
          <GoogleMaps.View
            style={{ flex: 1 }}
            cameraPosition={{ coordinates, zoom: googleZoom(camera.world) }}
            colorScheme={GoogleMaps.MapColorScheme.DARK}
            markers={markers.map((marker, i) => ({ ...marker, snippet: places[i]?.snippet }))}
            uiSettings={{
              compassEnabled: false,
              scaleBarEnabled: false,
              rotationGesturesEnabled: false,
              tiltGesturesEnabled: false,
              zoomControlsEnabled: false,
              mapToolbarEnabled: false,
              myLocationButtonEnabled: false,
            }}
          />
        )}
        {width > 0 && camera.outside > 0 ? (
          <View
            pointerEvents="none"
            className="bg-card/90 border-border absolute top-2 right-2 rounded-full border px-2.5 py-1"
          >
            <Text className="text-xs font-medium">
              {t('mobile:map.outside', {
                count: camera.outside,
                defaultValue: '{{count}} more off the map',
              })}
            </Text>
          </View>
        ) : null}
      </View>
    </MapErrorBoundary>
  );
}
