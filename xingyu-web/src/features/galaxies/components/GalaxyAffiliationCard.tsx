import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Sparkles } from "lucide-react";
import { galaxiesApi } from "@/api/galaxies/galaxies.api";
import type { GalaxySummary } from "@/api/galaxies/galaxies.types";

export function GalaxyAffiliationCard({
  objectType,
  objectId,
  className = "",
}: {
  objectType: "ARTICLE" | "SERIES";
  objectId: string;
  className?: string;
}) {
  const [galaxies, setGalaxies] = useState<GalaxySummary[]>([]);

  useEffect(() => {
    if (!objectId) return;
    let active = true;
    galaxiesApi
      .listAffiliatedGalaxies(objectType, objectId)
      .then((list) => {
        if (active) setGalaxies(list ?? []);
      })
      .catch(() => {
        if (active) setGalaxies([]);
      });
    return () => {
      active = false;
    };
  }, [objectType, objectId]);

  if (galaxies.length === 0) return null;

  return (
    <div
      className={`rounded-card border border-border/70 bg-surface-sunken/50 px-4 py-3.5 ${className}`}
    >
      <p className="flex items-center gap-1.5 text-caption font-medium text-muted-foreground">
        <Sparkles className="h-3.5 w-3.5 text-accent-strong" aria-hidden />
        <span>所属星系</span>
      </p>
      <ul className="mt-2 flex list-none flex-wrap gap-2 p-0 text-meta">
        {galaxies.map((galaxy) => (
          <li key={galaxy.id}>
            <Link
              to={`/galaxies/${encodeURIComponent(galaxy.slug)}`}
              className="focus-ring inline-flex items-center gap-1.5 rounded-pill border border-border/70 bg-card px-3 py-1 text-caption font-medium text-primary transition-colors hover:border-border-strong hover:text-accent-strong"
            >
              <span>{galaxy.name}</span>
              {galaxy.official ? (
                <span className="rounded-pill bg-primary px-1.5 py-0.5 text-[10px] text-primary-foreground">
                  官方
                </span>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
