import { View } from 'react-native';

/**
 * Web's ServerColorAccent: a bar in the server's color down a card's left edge, for
 * views that mix servers. The card has to clip its children for the corners to round.
 */
export function ServerEdge({ color }: { color?: string | null }) {
  if (!color) return null;
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: 0,
        bottom: 0,
        left: 0,
        width: 3,
        backgroundColor: color,
      }}
    />
  );
}
