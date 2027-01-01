import { createContext, useContext, useEffect, useMemo, useState } from "react";

import { previousVisit, recordVisit, visitEnded } from "../lastVisit";
import { formatTimeAgo } from "../formatTimeAgo";
import "./NewSinceVisit.scss";

const UPDATE_INTERVAL_MS = 60 * 1000;

// The newest created_at the reader had already been shown, or null when
// nothing should be marked. Headline.js reads it. Lists outside a
// <NewSinceVisit>, like Search, get no marks.
const SeenContext = createContext(null);

export function useIsNew(article) {
  const seen = useContext(SeenContext);
  return Boolean(seen && article.created_at > seen);
}

// Wrap a page's headlines in this to mark the ones added since the reader's
// last visit, with a line above saying how many. Only mount it while the
// headlines are on screen (Finance opens on its Markets tab): mounting it
// counts as having seen them.
function NewSinceVisit({ page, articles: given, children }) {
  // For a moment after a reader switches sections, Home.js still holds the
  // last section's headlines. They mustn't count as seen on this one.
  const articles = useMemo(() => given.filter((article) => article.page === page), [given, page]);
  const [previous, setPrevious] = useState(() => previousVisit(page));

  useEffect(() => {
    recordVisit(page, articles, previous);

    // Keeps the visit's end time current while the tab is on screen. A long gap
    // since the last update means the reader went away - another tab, a locked
    // phone, a laptop asleep - so being back is a new visit.
    const update = () => {
      if (!visitEnded(page)) recordVisit(page, articles, previous);
      else if (document.visibilityState === "visible") setPrevious(previousVisit(page));
    };
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") update();
    }, UPDATE_INTERVAL_MS);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [page, articles, previous]);

  const count = previous ? articles.filter((article) => article.created_at > previous.seen).length : 0;
  // After a few days away everything is new, and marking it all says nothing.
  const show = count > 0 && count < articles.length;

  return (
    <SeenContext.Provider value={show ? previous.seen : null}>
      {show && (
        <p className="new-since-visit">
          <strong>{count} new</strong> since your last visit, {formatTimeAgo(previous.at)}
        </p>
      )}
      {children}
    </SeenContext.Provider>
  );
}

export default NewSinceVisit;
