import { useEffect, useMemo, useState } from "react";
import { guideApi } from "@/api/guide/guide.api";
import type { GuidePage } from "@/api/guide/guide.types";
import { toGuideCatalog, type GuideCatalogEntry } from "@/features/guide/guide-catalog";

export function useGuideCatalog(): { catalog: GuideCatalogEntry[]; pages: GuidePage[] } {
  const [pages, setPages] = useState<GuidePage[]>([]);

  useEffect(() => {
    let active = true;
    guideApi
      .list()
      .then((data) => {
        if (active) setPages(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (active) setPages([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const catalog = useMemo(() => toGuideCatalog(pages), [pages]);
  return { catalog, pages };
}
