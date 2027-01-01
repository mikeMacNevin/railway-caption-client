import { useEffect, useRef, useState } from "react";

import { formatTimeAgo } from "../../formatTimeAgo";
import { decodeText } from "../../decodeText";
import { createSky } from "./skyScene";

// The constellation at the top of the Tech page, with a row of chips under it
// that do the same job for keyboards and screen readers. skyScene.js draws it.
//
// categoryPage.js renders the same frame on the server, with an empty sky, so
// the page doesn't jump when this takes over. Change both together.
function TopicSky({ title, topics, articles, chosen, onChoose, ready }) {
  const viewRef = useRef(null);
  const canvasRef = useRef(null);
  const labelsRef = useRef(null);
  const titleRef = useRef(null);
  const storyRef = useRef(null);
  const chipsRef = useRef(null);
  const sceneRef = useRef(null);
  const drawnBefore = useRef(false);
  const [star, setStar] = useState(null);
  const [paused, setPaused] = useState(false);

  // The scene calls back long after it was made, so it goes through this to
  // reach the current props.
  const latest = useRef({});
  latest.current = { topics, articles, chosen, paused, toggle: (name) => onChoose(name === chosen ? null : name) };

  // Home.js replaces the list every couple of minutes just to refresh the
  // times. Only redraw when the headlines themselves changed.
  const signature = ready ? [...articles, ...topics.flatMap((topic) => topic.articles)].map((a) => a.url + a.title).join("\n") : "";

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    document.fonts.ready.then(() => {
      if (titleRef.current) decodeText(titleRef.current);
    });
  }, []);

  useEffect(() => {
    if (!signature) return undefined;
    setStar(null);
    const scene = createSky({
      sky: viewRef.current,
      canvas: canvasRef.current,
      labels: labelsRef.current,
      keepClear: () => [titleRef.current, storyRef.current],
      articles: latest.current.articles,
      found: latest.current.topics,
      grown: drawnBefore.current, // the opening burst plays once
      onTopic: (name) => latest.current.toggle(name),
      onStar: setStar,
    });
    drawnBefore.current = true;
    scene.choose(latest.current.chosen);
    scene.pause(latest.current.paused);
    sceneRef.current = scene;
    return () => {
      scene.destroy();
      sceneRef.current = null;
    };
  }, [signature]);

  useEffect(() => {
    setStar(null);
    sceneRef.current?.choose(chosen);
    const row = chipsRef.current;
    const chip = row.querySelector('[aria-pressed="true"]');
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (chip) row.scrollTo({ left: chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2, behavior: still ? "auto" : "smooth" });
  }, [chosen]);

  useEffect(() => {
    sceneRef.current?.pause(paused);
  }, [paused]);

  // Topic names keep clear of the line at the bottom, whatever it says.
  useEffect(() => {
    sceneRef.current?.measure();
  }, [star, chosen]);

  const timeAgo = star && star.created_at ? formatTimeAgo(star.created_at) : "";

  return (
    <section className="topic-sky" aria-label="Tech topics">
      <div className="topic-sky-view" ref={viewRef}>
        <canvas ref={canvasRef} aria-hidden="true" />
        <div className="topic-sky-labels" ref={labelsRef} aria-hidden="true" />
        <div className="topic-sky-inner">
          <h2 ref={titleRef}>{title}</h2>
          <p className="topic-sky-story" ref={storyRef}>
            {star ? (
              <>
                <a href={star.url} target="_blank" rel="noopener noreferrer">{star.title}</a>{" "}
                <span>{star.source}{timeAgo && ` · ${timeAgo}`}</span>
              </>
            ) : (
              <span>{chosen ? "Tap a bright star to see its headline" : "Drag to turn · tap a topic to filter"}</span>
            )}
          </p>
          <div className="topic-sky-tools">
            <button type="button" aria-label={paused ? "Play animation" : "Pause animation"} onClick={() => setPaused(!paused)}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={paused ? "M8 5l11 7-11 7z" : "M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"} />
              </svg>
            </button>
          </div>
        </div>
      </div>
      <div className="topic-sky-chips" role="group" aria-label="Filter headlines by topic" ref={chipsRef}>
        <button type="button" aria-pressed={!chosen} onClick={() => onChoose(null)}>
          All<span>{articles.length}</span>
        </button>
        {topics.map(({ name, articles: list }) => (
          <button key={name} type="button" aria-pressed={name === chosen} onClick={() => latest.current.toggle(name)}>
            {name}<span>{list.length}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

export default TopicSky;
