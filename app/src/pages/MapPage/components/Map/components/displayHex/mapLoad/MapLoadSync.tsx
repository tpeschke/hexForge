import { useEffect } from "react";
import { RenderedMap } from "@hexforge/common/interfaces/map";
import { useMapLoad } from "./MapLoadContext";

/** Pushes generating-step outcomes from mapHooks into the load context. */
export default function MapLoadSync({
  renderedMap,
  renderError,
}: {
  renderedMap: RenderedMap | null;
  renderError: string | null;
}) {
  const { markGeneratingDone, markGeneratingFailed } = useMapLoad();

  useEffect(() => {
    if (renderError) {
      markGeneratingFailed(renderError);
    }
  }, [renderError, markGeneratingFailed]);

  useEffect(() => {
    if (renderedMap) {
      markGeneratingDone();
    }
  }, [renderedMap, markGeneratingDone]);

  return null;
}
