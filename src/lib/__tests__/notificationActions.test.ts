import * as Notifications from 'expo-notifications';
import { api } from '../api';
import { acknowledgeFromNotification } from '../notificationActions';

jest.mock('expo-notifications', () => ({
  dismissNotificationAsync: jest.fn(async () => undefined),
}));
jest.mock('../api', () => ({ api: { violations: { acknowledge: jest.fn() } } }));
jest.mock('../crypto', () => ({ isEncryptionAvailable: () => false }));

const acknowledge = jest.mocked(api.violations.acknowledge);
const data = { type: 'violation_detected', violationId: 'v1' };

beforeEach(() => jest.clearAllMocks());

test('a press that reaches both the task and the listener is sent once', async () => {
  await Promise.all([
    acknowledgeFromNotification('n1', data),
    acknowledgeFromNotification('n1', data),
  ]);
  expect(acknowledge).toHaveBeenCalledTimes(1);
  expect(acknowledge).toHaveBeenCalledWith('v1');
  expect(Notifications.dismissNotificationAsync).toHaveBeenCalledWith('n1');
});

test('a failed press leaves the notification up and can be pressed again', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  acknowledge.mockRejectedValueOnce(new Error('offline'));
  await acknowledgeFromNotification('n2', data);
  expect(Notifications.dismissNotificationAsync).not.toHaveBeenCalled();

  await acknowledgeFromNotification('n2', data);
  expect(acknowledge).toHaveBeenCalledTimes(2);
  expect(Notifications.dismissNotificationAsync).toHaveBeenCalledWith('n2');
});
