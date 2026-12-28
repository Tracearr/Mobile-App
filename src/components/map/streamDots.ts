import { useEffect, useState } from 'react';
import { PixelRatio } from 'react-native';
import { Image, type ImageRef } from 'expo-image';
import { ImageFormat, Skia } from 'react-native-skia';

// Web's Now Playing marker (StreamCard's sessionMarkerElement): a dot in the server's color
// with a white ring, over a halo. The halo pulses on web; a native map marker is a still image.
const DOT_RADIUS = 8;
const RING = 2;
const HALO_RADIUS = 13;
const HALO_ALPHA = 0.31;
const SHADOW = '#00000080';

function drawDot(color: string): string | null {
  const scale = PixelRatio.get();
  const size = Math.ceil(HALO_RADIUS * 2 * scale);
  const surface = Skia.Surface.Make(size, size);
  if (!surface) return null;
  const canvas = surface.getCanvas();
  const circle = (radius: number, fill: string, alpha = 1, shadow = false) => {
    const paint = Skia.Paint();
    paint.setAntiAlias(true);
    paint.setColor(Skia.Color(fill));
    paint.setAlphaf(alpha);
    if (shadow) {
      paint.setImageFilter(
        Skia.ImageFilter.MakeDropShadow(0, scale, scale, scale, Skia.Color(SHADOW), null)
      );
    }
    canvas.drawCircle(size / 2, size / 2, radius * scale, paint);
  };
  circle(HALO_RADIUS, color, HALO_ALPHA);
  circle(DOT_RADIUS, '#FFFFFF', 1, true);
  circle(DOT_RADIUS - RING, color);
  surface.flush();
  return `data:image/png;base64,${surface.makeImageSnapshot().encodeToBase64(ImageFormat.PNG)}`;
}

const images = new Map<string, Promise<ImageRef | null>>();

function dotImage(color: string): Promise<ImageRef | null> {
  let image = images.get(color);
  if (!image) {
    const uri = drawDot(color);
    image = uri ? Image.loadAsync({ uri }).catch(() => null) : Promise.resolve(null);
    images.set(color, image);
  }
  return image;
}

/** The marker image for each color. Null until they have all been drawn. */
export function useStreamDots(colors: readonly string[]): Map<string, ImageRef> | null {
  const [drawn, setDrawn] = useState<{ id: string; images: Map<string, ImageRef> } | null>(null);
  const id = [...new Set(colors)].sort().join();

  useEffect(() => {
    let stale = false;
    const wanted = id.split(',');
    void Promise.all(wanted.map(dotImage)).then((loaded) => {
      if (stale) return;
      const next = new Map<string, ImageRef>();
      wanted.forEach((color, i) => {
        const image = loaded[i];
        if (image) next.set(color, image);
      });
      setDrawn({ id, images: next });
    });
    return () => {
      stale = true;
    };
  }, [id]);

  return drawn?.id === id ? drawn.images : null;
}
