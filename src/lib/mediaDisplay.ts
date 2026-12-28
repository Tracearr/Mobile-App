import { formatEpisodeLabel, namesShow, type Session } from '@tracearr/shared';

type MediaFields = Pick<
  Session,
  | 'mediaType'
  | 'mediaTitle'
  | 'grandparentTitle'
  | 'seasonNumber'
  | 'episodeNumber'
  | 'year'
  | 'artistName'
  | 'albumName'
  | 'channelTitle'
>;

const joined = (parts: (string | null | undefined)[]) => parts.filter(Boolean).join(' · ') || null;

/** The two lines that name what is playing, matching web's getMediaDisplay. */
export function getMediaDisplay(media: MediaFields): { title: string; subtitle: string | null } {
  // Jellyfin and Emby name the channel as the title when no program is known.
  const channel =
    media.mediaType === 'live' && media.channelTitle !== media.mediaTitle
      ? media.channelTitle
      : null;
  if (namesShow(media)) {
    const episode = formatEpisodeLabel(media.seasonNumber, media.episodeNumber, { spaced: true });
    return {
      title: media.grandparentTitle,
      subtitle: joined([episode, media.mediaTitle, channel]),
    };
  }
  if (media.mediaType === 'live') return { title: media.mediaTitle, subtitle: channel };
  if (media.mediaType === 'track') {
    return { title: media.mediaTitle, subtitle: joined([media.artistName, media.albumName]) };
  }
  return { title: media.mediaTitle, subtitle: media.year ? String(media.year) : null };
}
