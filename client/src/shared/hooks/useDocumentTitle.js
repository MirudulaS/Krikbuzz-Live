import { useEffect } from "react";

export function useDocumentTitle(title) {
  useEffect(() => {
    const previous = document.title;
    document.title = title ? `${title} · Krikbuzz Live` : "Krikbuzz Live";
    return () => {
      document.title = previous;
    };
  }, [title]);
}
