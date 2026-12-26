"use client";

import Image from "next/image";
import Link from "next/link";
import { type Video } from "@/lib/api";
import { Card, CardContent } from "@/components/ui/card";

interface VideoCardProps {
  video: Video;
  onClick?: (videoId: string) => void;
}

const formatDuration = (duration: number) => {
  const minutes = Math.floor(duration / 60);
  const seconds = duration % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
};

const formatViewCount = (count: number) => {
  if (count >= 1000000) {
    return `${(count / 1000000).toFixed(1)}M`;
  }
  if (count >= 1000) {
    return `${(count / 1000).toFixed(1)}K`;
  }
  return count.toLocaleString();
};

const relativeTimeFormatter = new Intl.RelativeTimeFormat("en", {
  numeric: "auto",
});

const formatDate = (dateString: string) => {
  const diffDays = Math.round(
    (new Date(dateString).getTime() - Date.now()) / (1000 * 60 * 60 * 24),
  );
  const absDays = Math.abs(diffDays);

  let value: number;
  let unit: Intl.RelativeTimeFormatUnit;

  if (absDays < 7) {
    value = diffDays;
    unit = "day";
  } else if (absDays < 30) {
    value = Math.trunc(diffDays / 7);
    unit = "week";
  } else if (absDays < 365) {
    value = Math.trunc(diffDays / 30);
    unit = "month";
  } else {
    value = Math.trunc(diffDays / 365);
    unit = "year";
  }

  const formatted = relativeTimeFormatter.format(value, unit);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
};

const VideoCard = ({ video, onClick }: VideoCardProps) => {
  const handleClick = () => {
    if (onClick) {
      onClick(video.id);
    }
  };

  const CardContentInner = (
    <Card
      className="overflow-hidden cursor-pointer group hover:shadow-lg dark:hover:shadow-primary/5 transition-all duration-300"
      onClick={handleClick}
    >
      <div className="relative w-full pt-[56.25%]">
        <div className="absolute inset-0">
          <Image
            fill
            src={video.thumbnail || "/placeholder-video.jpg"}
            alt={video.title}
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
            className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        </div>
        <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-white text-xs font-medium">
          {formatDuration(video.duration)}
        </span>
      </div>

      <CardContent className="flex gap-3 p-3">
        {video.owner?.username ? (
          <Link
            href={`/${video.owner.username}`}
            onClick={(e) => e.stopPropagation()}
            className="shrink-0"
          >
            <div className="h-9 w-9 rounded-full overflow-hidden bg-muted">
              {video.owner?.avatar ? (
                <Image
                  fill
                  src={video.owner.avatar}
                  alt={video.owner.username}
                  sizes="36px"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="h-full w-full flex items-center justify-center bg-primary text-primary-foreground font-medium">
                  {video.owner?.username?.charAt(0).toUpperCase() || "?"}
                </div>
              )}
            </div>
          </Link>
        ) : (
          <div className="h-9 w-9 rounded-full overflow-hidden shrink-0 bg-muted flex items-center justify-center">
            <span className="text-sm font-medium">?</span>
          </div>
        )}

        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-foreground line-clamp-2 text-sm leading-snug group-hover:text-primary transition-colors">
            {video.title}
          </h3>
          {video.owner?.username ? (
            <Link
              href={`/${video.owner.username}`}
              onClick={(e) => e.stopPropagation()}
              className="text-muted-foreground text-sm hover:text-foreground transition-colors"
            >
              {video.owner?.fullname || video.owner?.username}
            </Link>
          ) : (
            <span className="text-muted-foreground text-sm">
              {video.owner?.fullname || "Unknown"}
            </span>
          )}
          <p className="text-muted-foreground text-xs mt-0.5">
            {formatViewCount(video.viewCount)} views ·{" "}
            {formatDate(video.createdAt)}
          </p>
        </div>
      </CardContent>
    </Card>
  );

  if (onClick) {
    return CardContentInner;
  }

  return <Link href={`/watch/${video.id}`}>{CardContentInner}</Link>;
};

export default VideoCard;
