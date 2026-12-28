import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getMediaDisplay } from './mediaDisplay.ts';

const media = (over) => ({
  mediaType: 'movie',
  mediaTitle: 'Arrival',
  grandparentTitle: null,
  seasonNumber: null,
  episodeNumber: null,
  year: 2016,
  artistName: null,
  albumName: null,
  channelTitle: null,
  ...over,
});

test('music names the artist and album, not the year', () => {
  const track = media({ mediaType: 'track', artistName: 'Radiohead', albumName: 'Kid A' });
  assert.equal(getMediaDisplay(track).subtitle, 'Radiohead · Kid A');
});

test('live TV names the channel, once', () => {
  const live = { mediaType: 'live', mediaTitle: 'Evening News', year: null };
  assert.equal(
    getMediaDisplay(media({ ...live, channelTitle: 'Channel 4' })).subtitle,
    'Channel 4'
  );
  assert.equal(getMediaDisplay(media({ ...live, channelTitle: 'Evening News' })).subtitle, null);
});
