/* eslint-env jest */
import type { ReactNode } from 'react';
import { act, render, screen } from '@testing-library/react-native';
import type { ViolationWithDetails } from '@tracearr/shared';

import { ViolationCard } from '../../../app/alerts';

jest.mock('../../lib/api', () => ({ getServerUrl: () => null, api: {} }));
jest.mock('../../lib/authStateStore', () => ({ useAuthStateStore: () => null }));
jest.mock('../../hooks', () => ({}));
jest.mock('expo-notifications', () => ({}));
let mockSwipe: { enabled: boolean; onSwipeableWillOpen: () => void };
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => ({
  __esModule: true,
  default: (props: typeof mockSwipe & { children: ReactNode }) => {
    mockSwipe = props;
    return props.children;
  },
}));
jest.mock('../ViolationDetail', () => ({ ViolationDetail: () => null }));

const violation = {
  id: 'v-1',
  severity: 'warning',
  createdAt: new Date().toISOString(),
  acknowledgedAt: null,
  data: {},
  rule: { id: 'r-1', type: 'concurrent_streams', name: 'Two streams' },
  user: {
    id: 'su-1',
    serverId: 's-1',
    username: 'alice_plex',
    identityName: 'alice',
    thumbUrl: null,
  },
  server: { id: 's-1', name: 'Home', type: 'plex' },
} as unknown as ViolationWithDetails;

test('names the person without their account username', async () => {
  await render(
    <ViolationCard
      violation={violation}
      onAcknowledge={() => {}}
      isAcknowledging={false}
      onPress={() => {}}
      unitSystem="metric"
    />
  );
  expect(screen.getByText('alice')).toBeTruthy();
  expect(screen.queryByText(/alice_plex/)).toBeNull();
  expect(screen.queryByText(/@/)).toBeNull();
});

test('a full swipe acknowledges a pending alert, and an acknowledged one does not swipe', async () => {
  const onAcknowledge = jest.fn();
  const card = (acknowledgedAt: Date | null) => (
    <ViolationCard
      violation={{ ...violation, acknowledgedAt }}
      onAcknowledge={onAcknowledge}
      isAcknowledging={false}
      onPress={() => {}}
      unitSystem="metric"
    />
  );
  const { rerender } = await render(card(null));
  expect(mockSwipe.enabled).toBe(true);
  await act(async () => mockSwipe.onSwipeableWillOpen());
  expect(onAcknowledge).toHaveBeenCalledTimes(1);

  await rerender(card(new Date()));
  expect(mockSwipe.enabled).toBe(false);
});
