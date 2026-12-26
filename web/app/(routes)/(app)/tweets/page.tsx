"use client";

import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/context/AuthContext";
import { tweetAPI, likeAPI, type Tweet } from "@/lib/api";
import Link from "next/link";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Spinner } from "@/components/ui/spinner";
import { Card, CardContent } from "@/components/ui/card";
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
import { MessageSquare, Heart, Trash2, Edit3, Check, X } from "lucide-react";

const loadTweets = async () => {
  const response = await tweetAPI.getFeed().catch((error) => {
    console.error("Error fetching tweets:", error);
    return null;
  });
  return response?.data.success && response.data.data
    ? response.data.data.tweets
    : null;
};

export default function TweetsPage() {
  const { user, isLoading: authLoading } = useAuth();
  const [tweets, setTweets] = useState<Tweet[]>([]);
  const [newTweet, setNewTweet] = useState("");
  const [tweetsLoaded, setTweetsLoaded] = useState(false);
  const loading = authLoading || (Boolean(user?.id) && !tweetsLoaded);
  const [posting, setPosting] = useState(false);
  const [deletingTweetId, setDeletingTweetId] = useState<string | null>(null);
  const [editingTweetId, setEditingTweetId] = useState<string | null>(null);
  const [editTweetContent, setEditTweetContent] = useState("");
  const [tweetLikes, setTweetLikes] = useState<Record<string, boolean>>({});
  const [tweetLikeCounts, setTweetLikeCounts] = useState<
    Record<string, number>
  >({});

  const refreshTweets = useCallback(async () => {
    const feed = await loadTweets();
    if (feed) setTweets(feed);
  }, []);

  useEffect(() => {
    if (user?.id) {
      loadTweets().then((feed) => {
        if (feed) setTweets(feed);
        setTweetsLoaded(true);
      });
    }
  }, [user?.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTweet.trim()) return;

    setPosting(true);
    try {
      const response = await tweetAPI.create({ content: newTweet });
      if (response.data.success) {
        setNewTweet("");
        refreshTweets();
      }
    } catch (error) {
      console.error("Error creating tweet:", error);
    } finally {
      setPosting(false);
    }
  };

  const handleUpdateTweet = async (tweetId: string) => {
    if (!editTweetContent.trim()) return;
    try {
      const response = await tweetAPI.update(tweetId, {
        content: editTweetContent,
      });
      if (response.data.success) {
        setEditingTweetId(null);
        setEditTweetContent("");
        refreshTweets();
      }
    } catch (error) {
      console.error("Error updating tweet:", error);
    }
  };

  const handleTweetLike = async (tweetId: string) => {
    try {
      const response = await likeAPI.toggleTweet(tweetId);
      if (response.data.success) {
        const liked = response.data.data?.liked ?? !tweetLikes[tweetId];
        setTweetLikes((prev) => ({ ...prev, [tweetId]: liked }));
        setTweetLikeCounts((prev) => ({
          ...prev,
          [tweetId]: Math.max(0, (prev[tweetId] || 0) + (liked ? 1 : -1)),
        }));
      }
    } catch (error) {
      console.error("Error liking tweet:", error);
    }
  };

  const handleDeleteTweet = async (tweetId: string) => {
    try {
      const response = await tweetAPI.delete(tweetId);
      if (response.data.success) {
        setTweets((prev) => prev.filter((t) => t.id !== tweetId));
      }
    } catch (error) {
      console.error("Error deleting tweet:", error);
    } finally {
      setDeletingTweetId(null);
    }
  };

  const remaining = 200 - newTweet.length;
  const nearLimit = remaining <= 20;

  if (loading) {
    return (
      <section className="w-full p-4">
        <h1 className="text-2xl font-bold text-foreground mb-6">Tweets</h1>
        <div className="space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="bg-card rounded-xl overflow-hidden animate-pulse"
            >
              <div className="p-4 space-y-3">
                <div className="h-4 bg-muted rounded w-1/4" />
                <div className="h-4 bg-muted rounded w-3/4" />
                <div className="h-4 bg-muted rounded w-1/2" />
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section className="w-full p-4">
      <h1 className="text-2xl font-bold text-foreground mb-6">Tweets</h1>

      <Card className="mb-6">
        <CardContent className="pt-6">
          <div className="flex gap-4">
            <Avatar className="w-12 h-12 shrink-0">
              <AvatarImage src={user?.avatar} alt={user?.username} />
              <AvatarFallback>
                {user?.username?.charAt(0).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <form onSubmit={handleSubmit} className="space-y-3">
                <Textarea
                  placeholder="What is happening?!"
                  value={newTweet}
                  onChange={(e) => setNewTweet(e.target.value)}
                  rows={3}
                  className="w-full resize-none border-0 bg-transparent text-lg focus-visible:ring-0 focus-visible:ring-offset-0 p-0"
                />
                <div className="flex items-center justify-between border-t border-border pt-3">
                  <div
                    className={`text-sm ${
                      remaining < 0
                        ? "text-destructive font-medium"
                        : nearLimit
                          ? "text-amber-500"
                          : "text-muted-foreground"
                    }`}
                  >
                    {remaining < 0
                      ? `-${Math.abs(remaining)} characters over`
                      : `${remaining} characters remaining`}
                  </div>
                  <Button
                    type="submit"
                    disabled={!newTweet.trim() || posting || remaining < 0}
                    className="rounded-full px-5 font-bold"
                  >
                    {posting ? <Spinner /> : "Tweet"}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-4">
        {tweets.length > 0 ? (
          tweets.map((tweet) => (
            <Card key={tweet.id}>
              <CardContent className="pt-6">
                <div className="flex items-start gap-3">
                  <Link href={`/${tweet.user?.username}`}>
                    <Avatar className="w-10 h-10 shrink-0 mt-1">
                      <AvatarImage
                        src={tweet.user?.avatar}
                        alt={tweet.user?.username}
                      />
                      <AvatarFallback>
                        {tweet.user?.username?.charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                  </Link>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Link
                        href={`/${tweet.user?.username}`}
                        className="font-semibold text-foreground hover:underline"
                      >
                        {tweet.user?.fullname}
                      </Link>
                      <Link
                        href={`/${tweet.user?.username}`}
                        className="text-muted-foreground text-sm hover:underline"
                      >
                        @{tweet.user?.username}
                      </Link>
                      <span className="text-muted-foreground text-sm">·</span>
                      <span className="text-muted-foreground text-sm whitespace-nowrap">
                        {new Date(tweet.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    {editingTweetId === tweet.id ? (
                      <div className="mt-2 space-y-2">
                        <Textarea
                          value={editTweetContent}
                          onChange={(e) => setEditTweetContent(e.target.value)}
                          rows={3}
                        />
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            onClick={() => handleUpdateTweet(tweet.id)}
                          >
                            <Check className="h-4 w-4 mr-1" /> Save
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setEditingTweetId(null)}
                          >
                            <X className="h-4 w-4 mr-1" /> Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-2 text-foreground whitespace-pre-wrap wrap-break-word">
                        {tweet.content}
                      </p>
                    )}
                    <div className="flex items-center gap-6 mt-3 text-muted-foreground">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleTweetLike(tweet.id)}
                        className={
                          tweetLikes[tweet.id]
                            ? "text-red-500"
                            : "hover:text-red-500 gap-1.5"
                        }
                      >
                        <Heart
                          className={`h-4 w-4 ${tweetLikes[tweet.id] ? "fill-current" : ""}`}
                        />
                        {tweetLikeCounts[tweet.id] || 0}
                      </Button>
                      {tweet.userId === user?.id && (
                        <>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="hover:text-blue-500 gap-1.5"
                            onClick={() => {
                              setEditingTweetId(tweet.id);
                              setEditTweetContent(tweet.content);
                            }}
                          >
                            <Edit3 className="h-4 w-4" />
                          </Button>
                          <AlertDialog
                            open={deletingTweetId === tweet.id}
                            onOpenChange={(open) =>
                              setDeletingTweetId(open ? tweet.id : null)
                            }
                          >
                            <AlertDialogTrigger asChild>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="hover:text-red-500 gap-1.5"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent size="sm">
                              <AlertDialogHeader>
                                <AlertDialogTitle>
                                  Delete tweet?
                                </AlertDialogTitle>
                                <AlertDialogDescription>
                                  This action cannot be undone.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction
                                  variant="destructive"
                                  onClick={() => handleDeleteTweet(tweet.id)}
                                >
                                  Delete
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        ) : (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="w-16 h-16 mb-4 rounded-full bg-muted flex items-center justify-center">
              <MessageSquare className="h-8 w-8 text-muted-foreground" />
            </div>
            <h2 className="text-lg font-semibold text-foreground mb-1">
              No tweets yet
            </h2>
            <p className="text-muted-foreground">
              Tweets from your subscribed channels will appear here
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
