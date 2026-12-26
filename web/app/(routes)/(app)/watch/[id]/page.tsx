"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card, CardContent } from "@/components/ui/card";
import {
  Heart,
  ThumbsUp,
  Bell,
  Trash2,
  Edit3,
  Check,
  X,
  Plus,
  ListVideo,
} from "lucide-react";
import {
  videoAPI,
  commentAPI,
  likeAPI,
  subscriptionAPI,
  playlistAPI,
  type Video,
  type Comment,
  type Playlist,
} from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import Link from "next/link";
import {
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogAction,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";

const loadVideo = async (videoId: string) => {
  const response = await videoAPI.getById(videoId).catch((error) => {
    console.error("Error fetching video:", error);
    return null;
  });
  return response?.data.success && response.data.data
    ? response.data.data.video
    : null;
};

const loadComments = async (videoId: string) => {
  const response = await commentAPI.getByVideo(videoId).catch((error) => {
    console.error("Error fetching comments:", error);
    return null;
  });
  return response?.data.success && response.data.data
    ? response.data.data.comments
    : null;
};

const formatViewCount = (count: number) => {
  if (count >= 1000000) return `${(count / 1000000).toFixed(1)}M`;
  if (count >= 1000) return `${(count / 1000).toFixed(1)}K`;
  return count.toLocaleString();
};

export default function WatchPage() {
  const params = useParams();
  const { user } = useAuth();
  const [video, setVideo] = useState<Video | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [isLiked, setIsLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(0);
  const [commentCount, setCommentCount] = useState(0);
  const [viewCount, setViewCount] = useState(0);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editCommentContent, setEditCommentContent] = useState("");
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(
    null,
  );
  const [commentLikes, setCommentLikes] = useState<Record<string, boolean>>({});
  const [commentLikeCounts, setCommentLikeCounts] = useState<
    Record<string, number>
  >({});
  const [showAddToPlaylist, setShowAddToPlaylist] = useState(false);
  const [userPlaylists, setUserPlaylists] = useState<Playlist[]>([]);
  const [playlistFeedback, setPlaylistFeedback] = useState<string | null>(null);

  const videoId = params.id as string;

  const refreshComments = useCallback(async () => {
    const items = await loadComments(videoId);
    if (items) {
      setComments(items);
      setCommentCount(items.length);
    }
  }, [videoId]);

  useEffect(() => {
    if (!videoId) return;
    loadVideo(videoId).then((videoData) => {
      if (videoData) {
        setVideo(videoData);
        setViewCount(videoData.viewCount);
      }
      setIsLoading(false);
    });
    loadComments(videoId).then((items) => {
      if (items) {
        setComments(items);
        setCommentCount(items.length);
      }
    });
  }, [videoId]);

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;

    try {
      const response = await commentAPI.create({
        videoId,
        content: newComment,
      });

      if (response.data.success) {
        setNewComment("");
        refreshComments();
      }
    } catch (error) {
      console.error("Error adding comment:", error);
    }
  };

  const handleLike = async () => {
    try {
      const response = await likeAPI.toggleVideo(videoId);
      if (response.data.success) {
        const liked = response.data.data?.liked ?? !isLiked;
        setIsLiked(liked);
        setLikeCount((prev) => Math.max(0, prev + (liked ? 1 : -1)));
      }
    } catch (error) {
      console.error("Error toggling like:", error);
    }
  };

  const handleSubscribe = async () => {
    try {
      if (!video?.userId) return;
      const response = await subscriptionAPI.toggle(video.userId);
      if (response.data.success) {
        setIsSubscribed(response.data.data?.subscribed ?? !isSubscribed);
      }
    } catch (error) {
      console.error("Error toggling subscription:", error);
    }
  };

  const handleUpdateComment = async (commentId: string) => {
    if (!editCommentContent.trim()) return;
    try {
      const response = await commentAPI.update!(commentId, {
        content: editCommentContent,
      });
      if (response.data.success) {
        setEditingCommentId(null);
        setEditCommentContent("");
        refreshComments();
      }
    } catch (error) {
      console.error("Error updating comment:", error);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      const response = await commentAPI.delete!(commentId);
      if (response.data.success) {
        refreshComments();
      }
    } catch (error) {
      console.error("Error deleting comment:", error);
    } finally {
      setDeletingCommentId(null);
    }
  };

  const handleCommentLike = async (commentId: string) => {
    try {
      const response = await likeAPI.toggleComment!(commentId);
      if (response.data.success) {
        const liked = response.data.data?.liked ?? !commentLikes[commentId];
        setCommentLikes((prev) => ({ ...prev, [commentId]: liked }));
        setCommentLikeCounts((prev) => ({
          ...prev,
          [commentId]: Math.max(0, (prev[commentId] || 0) + (liked ? 1 : -1)),
        }));
      }
    } catch (error) {
      console.error("Error liking comment:", error);
    }
  };

  const handleAddToPlaylist = async (
    playlistId: string,
    targetVideoId: string,
    playlistName: string,
  ) => {
    try {
      const res = await playlistAPI.addVideo!(playlistId, targetVideoId);
      if (res.data.success) {
        setShowAddToPlaylist(false);
        setPlaylistFeedback(`Added to "${playlistName}"`);
        setTimeout(() => setPlaylistFeedback(null), 2500);
      }
    } catch (error) {
      console.error("Error adding to playlist:", error);
    }
  };

  const fetchPlaylists = async () => {
    if (!user?.id) return;
    try {
      const response = await playlistAPI.getByUser(user.id);
      if (response.data.success && response.data.data) {
        setUserPlaylists(response.data.data.playlists);
      }
    } catch (error) {
      console.error("Error fetching playlists:", error);
    }
  };

  if (isLoading || !video) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading video...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <div className="mb-4">
            <div className="relative aspect-video bg-black rounded-xl overflow-hidden">
              <video
                src={video.videoFile}
                controls
                className="w-full h-full"
                poster={video.thumbnail}
                autoPlay
              />
            </div>
          </div>

          <div className="mb-6">
            <h1 className="text-xl sm:text-2xl font-bold text-foreground mb-3">
              {video.title}
            </h1>

            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                {video.owner?.username ? (
                  <Link href={`/${video.owner.username}`}>
                    <Avatar className="h-10 w-10">
                      <AvatarImage
                        src={video.owner?.avatar}
                        alt={video.owner?.username}
                      />
                      <AvatarFallback className="bg-primary text-primary-foreground">
                        {video.owner?.username?.charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                  </Link>
                ) : (
                  <Avatar className="h-10 w-10">
                    <AvatarFallback className="bg-primary text-primary-foreground">
                      ?
                    </AvatarFallback>
                  </Avatar>
                )}
                <div>
                  {video.owner?.username ? (
                    <Link
                      href={`/${video.owner.username}`}
                      className="font-semibold text-foreground hover:text-primary transition-colors"
                    >
                      {video.owner?.fullname}
                    </Link>
                  ) : (
                    <span className="font-semibold text-foreground">
                      {video.owner?.fullname || "Unknown"}
                    </span>
                  )}
                  <p className="text-sm text-muted-foreground">
                    {formatViewCount(viewCount)} views ·{" "}
                    {new Date(video.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <Button
                  onClick={handleSubscribe}
                  variant={isSubscribed ? "secondary" : "default"}
                  className={isSubscribed ? "" : "bg-red-600 hover:bg-red-700"}
                >
                  <Bell className="h-4 w-4 mr-2" />
                  {isSubscribed ? "Subscribed" : "Subscribe"}
                </Button>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <Button
                  onClick={handleLike}
                  variant="secondary"
                  className={isLiked ? "bg-primary/10 text-primary" : ""}
                >
                  <ThumbsUp
                    className={`h-4 w-4 mr-2 ${isLiked ? "fill-current" : ""}`}
                  />
                  {formatViewCount(likeCount)}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setShowAddToPlaylist(true);
                    fetchPlaylists();
                  }}
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Save
                </Button>
              </div>
            </div>

            <Card className="mt-4 bg-muted">
              <CardContent>
                <p className="text-foreground whitespace-pre-wrap">
                  {video.description || "No description"}
                </p>
              </CardContent>
            </Card>
          </div>

          <div>
            <h2 className="text-lg font-semibold text-foreground mb-4">
              {commentCount} Comments
            </h2>

            {user && (
              <form onSubmit={handleCommentSubmit} className="mb-6">
                <div className="flex gap-3">
                  <Avatar className="h-10 w-10">
                    <AvatarImage src={user.avatar || ""} alt={user.username} />
                    <AvatarFallback className="bg-primary text-primary-foreground">
                      {user.username?.charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1">
                    <Input
                      type="text"
                      placeholder="Add a comment..."
                      value={newComment}
                      onChange={(e) => setNewComment(e.target.value)}
                      className="mb-2 bg-muted"
                    />
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => setNewComment("")}
                      >
                        Cancel
                      </Button>
                      <Button type="submit" disabled={!newComment.trim()}>
                        Comment
                      </Button>
                    </div>
                  </div>
                </div>
              </form>
            )}

            <div className="space-y-4">
              {comments.map((comment) => (
                <div key={comment.id} className="flex gap-3">
                  <Avatar className="h-10 w-10">
                    <AvatarImage
                      src={comment.user?.avatar}
                      alt={comment.user?.username}
                    />
                    <AvatarFallback className="bg-muted text-muted-foreground">
                      {comment.user?.username?.charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-semibold text-foreground text-sm">
                        {comment.user?.fullname || comment.user?.username}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {new Date(comment.createdAt).toLocaleDateString()}
                      </span>
                    </div>

                    {editingCommentId === comment.id ? (
                      <div className="space-y-2 mb-2">
                        <Input
                          value={editCommentContent}
                          onChange={(e) =>
                            setEditCommentContent(e.target.value)
                          }
                          className="bg-muted"
                        />
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            onClick={() => handleUpdateComment(comment.id)}
                          >
                            <Check className="h-4 w-4 mr-1" /> Save
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setEditingCommentId(null)}
                          >
                            <X className="h-4 w-4 mr-1" /> Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-foreground mb-2">{comment.content}</p>
                    )}

                    <div className="flex items-center gap-4 text-sm text-muted-foreground">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleCommentLike(comment.id)}
                        className={
                          commentLikes[comment.id] ? "text-primary" : ""
                        }
                      >
                        <Heart
                          className={`h-4 w-4 mr-1 ${commentLikes[comment.id] ? "fill-current" : ""}`}
                        />
                        {commentLikeCounts[comment.id] || 0}
                      </Button>

                      {comment.userId === user?.id &&
                        editingCommentId !== comment.id && (
                          <>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setEditingCommentId(comment.id);
                                setEditCommentContent(comment.content);
                              }}
                            >
                              <Edit3 className="h-4 w-4" />
                            </Button>
                            <AlertDialog
                              open={deletingCommentId === comment.id}
                              onOpenChange={(open) =>
                                setDeletingCommentId(open ? comment.id : null)
                              }
                            >
                              <AlertDialogTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="hover:text-red-500"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent size="sm">
                                <AlertDialogHeader>
                                  <AlertDialogTitle>
                                    Delete comment?
                                  </AlertDialogTitle>
                                  <AlertDialogDescription>
                                    This action cannot be undone.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                                  <AlertDialogAction
                                    variant="destructive"
                                    onClick={() =>
                                      handleDeleteComment(comment.id)
                                    }
                                  >
                                    Delete
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </>
                        )}
                    </div>

                    {comment.replies && comment.replies.length > 0 && (
                      <div className="mt-4 ml-4 space-y-3 border-l-2 border-border pl-4">
                        {comment.replies.map((reply: Comment) => (
                          <div key={reply.id} className="flex gap-3">
                            <Avatar className="h-8 w-8">
                              <AvatarImage
                                src={reply.user?.avatar}
                                alt={reply.user?.username}
                              />
                              <AvatarFallback className="bg-muted text-muted-foreground text-xs">
                                {reply.user?.username?.charAt(0).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-1">
                                <span className="font-semibold text-foreground text-sm">
                                  {reply.user?.fullname}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                  {new Date(
                                    reply.createdAt,
                                  ).toLocaleDateString()}
                                </span>
                              </div>
                              <p className="text-foreground text-sm">
                                {reply.content}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {comments.length === 0 && (
                <p className="text-muted-foreground text-center py-8">
                  No comments yet. Be the first to comment!
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="lg:col-span-1">
          <Card>
            <CardContent className="pt-6">
              <h3 className="font-semibold text-foreground mb-4">
                Related Videos
              </h3>
              <p className="text-muted-foreground text-sm">
                Related videos will appear here.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      {playlistFeedback && (
        <div className="fixed bottom-6 right-6 z-50 bg-foreground text-background px-4 py-2 rounded-lg shadow-lg text-sm font-medium animate-in fade-in slide-in-from-bottom-2">
          {playlistFeedback}
        </div>
      )}

      {showAddToPlaylist && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <Card className="w-full max-w-md shadow-lg">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold">Save to Playlist</h2>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowAddToPlaylist(false)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              {userPlaylists.length === 0 ? (
                <p className="text-muted-foreground text-center py-8">
                  No playlists yet
                </p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {userPlaylists.map((playlist) => (
                    <button
                      key={playlist.id}
                      onClick={() =>
                        handleAddToPlaylist(playlist.id, videoId, playlist.name)
                      }
                      className="w-full flex items-center gap-3 p-3 rounded-lg hover:bg-muted transition-colors text-left"
                    >
                      <ListVideo className="h-5 w-5 text-muted-foreground shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="font-medium truncate">{playlist.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {playlist.videos?.length || 0} videos
                        </p>
                      </div>
                      <Plus className="h-4 w-4 text-muted-foreground shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
