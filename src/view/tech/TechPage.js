import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import axios from "axios";

import Headline from "../headlines/Headline";
import CategoryOverview from "../CategoryOverview";
import NewSinceVisit from "../NewSinceVisit";
import TopicSky from "./TopicSky";
import { findTopics } from "../../techTopics";
import { decodeHeadlines, decodeText } from "../../decodeText";
import "./TechPage.scss";

const API_URL = process.env.REACT_APP_API_URL || "http://localhost:5000";
// How long the sky waits for the week's headlines before drawing without them.
const WEEK_TIMEOUT_MS = 4000;
// How long headlines take to glide into place after a topic is picked. They stay
// scrambled until then. In step with the 0.5s in TechPage.scss.
const GLIDE_MS = 500;

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// server.js writes the older headlines the topics need into the page's initial
// HTML (categoryPage.js), so the first render has them without a request.
function takePreloaded() {
  const week = typeof window !== "undefined" ? window.__TECH_WEEK__ : null;
  if (week) window.__TECH_WEEK__ = null;
  return week || null;
}

// The Tech page. Picking a topic in the constellation filters the headlines to
// it and adds older ones from the past week, all in time order.
function TechPage({ articles, title, newHeadlines }) {
  const [week, setWeek] = useState(takePreloaded);
  const [picked, setPicked] = useState(null);
  const pageRef = useRef(null);
  const barRef = useRef(null);
  const barTitleRef = useRef(null);
  const switches = useRef(0);
  const movingUntil = useRef(0);

  useEffect(() => {
    if (week) return undefined;
    let cancelled = false;
    axios
      .get(`${API_URL}/api/articles/tech/week`, { timeout: WEEK_TIMEOUT_MS })
      .then((response) => {
        if (!cancelled) setWeek(response.data.articles || []);
      })
      .catch(() => {
        // Topics still work with just the current headlines.
        if (!cancelled) setWeek([]);
      });
    return () => {
      cancelled = true;
    };
  }, [week]);

  const topics = useMemo(() => findTopics(articles, week || []), [articles, week]);
  const topic = topics.find(({ name }) => name === picked) || null;
  const chosen = topic ? topic.name : null;
  const listed = topic ? topic.articles : articles;

  // Headlines decode as they come into view, and again when the list changes.
  // It waits for the fonts, which the letter positions depend on.
  const listKey = `${chosen}\n${listed.map((article) => article.url).join("\n")}`;
  useEffect(() => {
    if (reducedMotion()) return undefined;
    let stop = null;
    let cancelled = false;
    document.fonts.ready.then(() => {
      if (cancelled) return;
      stop = decodeHeadlines(pageRef.current, movingUntil.current);
      if (barTitleRef.current) decodeText(barTitleRef.current, barTitleRef.current, movingUntil.current);
    });
    return () => {
      cancelled = true;
      if (stop) stop();
    };
  }, [listKey]);

  // On a phone the headlines start below the sky, so bring them into view.
  function showHeadlines() {
    if (!barRef.current || barRef.current.getBoundingClientRect().top < window.innerHeight * 0.62) return;
    const top = window.scrollY + pageRef.current.getBoundingClientRect().top;
    window.scrollTo({ top, behavior: reducedMotion() ? "auto" : "smooth" });
  }

  function choose(name) {
    if (name === chosen) return;
    if (!document.startViewTransition || reducedMotion()) {
      flushSync(() => setPicked(name));
      showHeadlines();
      return;
    }

    // Each headline on or near the screen glides to its new place. Naming the
    // rest would be slow, for nothing anyone could see.
    const rows = () => [...pageRef.current.querySelectorAll(".headline-feed .headline-item")];
    const names = new Map();
    const nameRows = () => rows().forEach((row) => {
      const url = row.querySelector(".headline-text").getAttribute("href");
      if (!names.has(url)) names.set(url, `headline-${names.size}`);
      const { top, bottom } = row.getBoundingClientRect();
      row.style.viewTransitionName = top < window.innerHeight + 200 && bottom > -200 ? names.get(url) : "";
    });

    const turn = ++switches.current;
    document.documentElement.classList.add("switching-topic");
    nameRows();
    const transition = document.startViewTransition(() => {
      movingUntil.current = performance.now() + GLIDE_MS;
      flushSync(() => setPicked(name));
      if (!pageRef.current) return;
      showHeadlines(); // now, so the page has stopped moving before they decode
      nameRows();
    });
    transition.ready.catch(() => {}); // skipped, because another one started
    transition.finished.finally(() => {
      if (turn !== switches.current) return;
      document.documentElement.classList.remove("switching-topic");
      if (!pageRef.current) return; // they've left the page
      rows().forEach((row) => { row.style.viewTransitionName = ""; });
    });
  }

  return (
    <div className="tech-page" ref={pageRef}>
      {topics.length > 0 && (
        <TopicSky title={title} topics={topics} articles={articles} chosen={chosen} onChoose={choose} ready={week !== null} />
      )}
      <div className="container home-container pt-1">
        {newHeadlines}
        {topics.length === 0 && (
          <div className="container-fluid px-0">
            <h2 className="current-page">{title}</h2>
          </div>
        )}
        <NewSinceVisit page="tech" articles={articles}>
          {topic && (
            <div className="topic-bar" ref={barRef}>
              <h3 ref={barTitleRef} key={chosen} aria-live="polite">{`${chosen}: ${listed.length} headlines this week`}</h3>
              <button type="button" onClick={() => choose(null)}>Show all</button>
            </div>
          )}
          <div className={`summary-layout${topic ? " topic-picked" : ""}`}>
            <CategoryOverview page="tech" />
            <div className="headline-feed">
              {listed.map((article) => (
                <Headline key={article.url} article={article} />
              ))}
            </div>
          </div>
        </NewSinceVisit>
      </div>
    </div>
  );
}

export default TechPage;
