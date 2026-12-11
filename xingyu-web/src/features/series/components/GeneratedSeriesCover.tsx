import { SeriesCover } from "@/components/visual/SeriesCover";

export function GeneratedSeriesCover({
  seriesKey,
  title,
  coverUrl,
}: {
  seriesKey: string;
  title: string;
  coverUrl?: string | null;
}) {
  return <SeriesCover stableKey={seriesKey} title={title} coverUrl={coverUrl} />;
}
