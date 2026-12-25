import { defineRelations } from 'drizzle-orm'
import * as schema from './schema'

export const relations = defineRelations(schema, r => ({
  users: {
    videos: r.many.videos({
      from: r.users.id,
      to: r.videos.userId,
    }),
    tweets: r.many.tweets(),
    subscriptionsAsSubscriber: r.many.subscriptions({
      from: r.users.id,
      to: r.subscriptions.subscriberId,
      alias: 'subscriptions_subscriber',
    }),
    subscriptionsAsChannel: r.many.subscriptions({
      from: r.users.id,
      to: r.subscriptions.channelId,
      alias: 'subscriptions_channel',
    }),
    playlists: r.many.playlists(),
    comments: r.many.comments(),
    likes: r.many.likes(),
    likedVideos: r.many.videos({
      from: r.users.id.through(r.likes.userId),
      to: r.videos.id.through(r.likes.videoId),
    }),
  },

  videos: {
    user: r.one.users({
      from: r.videos.userId,
      to: r.users.id,
      optional: false,
    }),
    comments: r.many.comments(),
    likes: r.many.likes(),
    playlistVideos: r.many.playlistVideos(),
    likedBy: r.many.users({
      from: r.videos.id.through(r.likes.videoId),
      to: r.users.id.through(r.likes.userId),
    }),
  },

  tweets: {
    user: r.one.users({
      from: r.tweets.userId,
      to: r.users.id,
      optional: false,
    }),
    likes: r.many.likes(),
  },

  subscriptions: {
    subscriber: r.one.users({
      from: r.subscriptions.subscriberId,
      to: r.users.id,
      alias: 'subscriptions_subscriber',
      optional: false,
    }),
    channel: r.one.users({
      from: r.subscriptions.channelId,
      to: r.users.id,
      alias: 'subscriptions_channel',
      optional: false,
    }),
  },

  playlists: {
    user: r.one.users({
      from: r.playlists.userId,
      to: r.users.id,
      optional: false,
    }),
    playlistVideos: r.many.playlistVideos(),
    videos: r.many.videos({
      from: r.playlists.id.through(r.playlistVideos.playlistId),
      to: r.videos.id.through(r.playlistVideos.videoId),
    }),
  },

  playlistVideos: {
    playlist: r.one.playlists({
      from: r.playlistVideos.playlistId,
      to: r.playlists.id,
      optional: false,
    }),
    video: r.one.videos({
      from: r.playlistVideos.videoId,
      to: r.videos.id,
      optional: false,
    }),
  },

  comments: {
    user: r.one.users({
      from: r.comments.userId,
      to: r.users.id,
      optional: false,
    }),
    video: r.one.videos({
      from: r.comments.videoId,
      to: r.videos.id,
      optional: false,
    }),
    likes: r.many.likes(),
  },

  likes: {
    user: r.one.users({
      from: r.likes.userId,
      to: r.users.id,
      optional: false,
    }),
    video: r.one.videos({
      from: r.likes.videoId,
      to: r.videos.id,
    }),
    tweet: r.one.tweets({
      from: r.likes.tweetId,
      to: r.tweets.id,
    }),
    comment: r.one.comments({
      from: r.likes.commentId,
      to: r.comments.id,
    }),
  },
}))
