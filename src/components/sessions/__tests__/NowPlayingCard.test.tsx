/* eslint-env jest */
import { ActionSheetIOS } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ActiveSession } from '@tracearr/shared';

import { NowPlayingCard } from '../NowPlayingCard';

let mockCanStopStreams = true;
jest.mock('../../../lib/api', () => ({ getServerUrl: () => null, api: {} }));
jest.mock('../../../lib/haptics', () => ({ haptics: { selection: () => {} } }));
jest.mock('../../../lib/authStateStore', () => ({
  useAuthStateStore: (select: (state: object) => unknown) =>
    select({ connectionState: 'connected', server: null }),
}));
jest.mock('../../../providers/MediaServerProvider', () => ({
  useMediaServer: () => ({ servers: [{ id: 's-1', canStopStreams: mockCanStopStreams }] }),
}));
jest.mock('../TerminateSessionDialog', () => ({ TerminateSessionDialog: () => null }));

const session = {
  id: 'a-1',
  serverId: 's-1',
  state: 'paused',
  mediaType: 'movie',
  mediaTitle: 'Arrival',
  year: 2016,
  canTerminate: true,
  user: { id: 'su-1', username: 'alice', thumbUrl: null },
  server: { id: 's-1', name: 'Home', type: 'plex' },
} as unknown as ActiveSession;

const longPress = async (onViewUser: () => void) => {
  const showSheet = jest
    .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
    .mockImplementation(() => {});
  showSheet.mockClear();
  await render(<NowPlayingCard session={session} onViewUser={onViewUser} />);
  await fireEvent(screen.getByText('Arrival'), 'longPress', { nativeEvent: {} });
  const [sheet, choose] = showSheet.mock.calls[0]!;
  return { sheet, choose };
};

test('a long press offers the profile and the stop action', async () => {
  const onViewUser = jest.fn();
  const { sheet, choose } = await longPress(onViewUser);
  expect(sheet.options).toHaveLength(3);
  expect(sheet.destructiveButtonIndex).toBe(1);
  choose(0);
  expect(onViewUser).toHaveBeenCalledTimes(1);
});

test('a server that refuses to stop streams leaves only the profile', async () => {
  mockCanStopStreams = false;
  const { sheet } = await longPress(() => {});
  expect(sheet.options).toHaveLength(2);
  expect(sheet.destructiveButtonIndex).toBeUndefined();
});
