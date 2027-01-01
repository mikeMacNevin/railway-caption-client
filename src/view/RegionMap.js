import { useEffect, useState } from "react";
import axios from "axios";

import Headline from "./headlines/Headline";
import { MAP_VIEWBOX, WORLD_REGIONS, openingRegion } from "../worldRegions";
import "./RegionMap.scss";

const API_URL = process.env.REACT_APP_API_URL || "http://localhost:5000";
const STORAGE_KEY = "caption-news-region";

// server.js writes the regions into the page's initial HTML (categoryPage.js),
// so the first render has them without a request.
function takePreloaded() {
  const regions = typeof window !== "undefined" ? window.__WORLD_REGIONS__ : null;
  if (regions) window.__WORLD_REGIONS__ = null;
  return regions || null;
}

function savedRegion() {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch (e) {
    return null;
  }
}

// "News by region" on the World page: pick a region on the map, or with the
// buttons under it, to see headlines from outlets that cover it. Renders
// nothing until there are some. categoryPage.js renders the same markup on the
// server, so change both together.
function RegionMap({ pageArticles }) {
  const [regions, setRegions] = useState(takePreloaded);
  // Kept from the first render, so a refresh of the page's headlines can't
  // move a reader who hasn't picked a region to a different one.
  const [articlesAtStart] = useState(pageArticles);
  const [picked, setPicked] = useState(savedRegion);
  const [hovered, setHovered] = useState(null);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    if (regions) return undefined;
    let cancelled = false;
    axios
      .get(`${API_URL}/api/regions`)
      .then((response) => {
        if (!cancelled) setRegions(response.data.regions || []);
      })
      .catch(() => {
        // The rest of the page doesn't need it.
      });
    return () => {
      cancelled = true;
    };
  }, [regions]);

  const filled = (regions || []).filter((region) => region.articles.length > 0);
  if (filled.length === 0) return null;

  // A region with nothing to show is left grey on the map and has no button.
  const current = filled.find((region) => region.id === picked) || openingRegion(filled, articlesAtStart);
  const available = WORLD_REGIONS.filter(({ id }) => filled.some((region) => region.id === id));
  const { name } = WORLD_REGIONS.find(({ id }) => id === current.id);

  function pick(id) {
    setPicked(id);
    setShowAll(false);
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch (e) {
      // Private browsing / storage disabled - it just isn't remembered.
    }
  }

  const stateClass = (id) => `${id === current.id ? " selected" : ""}${id === hovered ? " hovered" : ""}`;
  const pointer = (id) => ({
    onClick: () => pick(id),
    onMouseEnter: () => setHovered(id),
    onMouseLeave: () => setHovered(null),
  });

  return (
    <section className="region-map" aria-labelledby="region-map-title">
      <div className="region-map-heading">
        <h3 id="region-map-title">News by region</h3>
        <p>Pick a part of the world</p>
      </div>
      <div className="region-map-body">
        <div className="region-map-picker">
          {/* The buttons do the same job for keyboards and screen readers. */}
          <svg className="region-map-world" viewBox={MAP_VIEWBOX} aria-hidden="true">
            {/* Wide invisible outlines, so a tap just off a coast still counts. */}
            {available.map(({ id, path }) => (
              <path key={id} className="region-map-reach" d={path} {...pointer(id)} />
            ))}
            {WORLD_REGIONS.map(({ id, path }) =>
              available.some((region) => region.id === id) ? (
                <path key={id} className={`region-map-land${stateClass(id)}`} d={path} {...pointer(id)} />
              ) : (
                <path key={id} className="region-map-land empty" d={path} />
              )
            )}
          </svg>
          <div className="region-map-buttons" role="group" aria-label="Regions">
            {available.map((region) => (
              <button
                key={region.id}
                type="button"
                className={`region-map-button${stateClass(region.id)}`}
                aria-pressed={region.id === current.id}
                {...pointer(region.id)}
              >
                {region.name}
              </button>
            ))}
          </div>
        </div>
        <div className={`region-map-headlines${showAll ? " show-all" : ""}`}>
          <h4 aria-live="polite">{name}</h4>
          {current.articles.map((article) => (
            <Headline key={article.url} article={article} />
          ))}
          {!showAll && current.articles.length > 4 && (
            <button type="button" className="region-map-more" onClick={() => setShowAll(true)}>
              More from {name}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

export default RegionMap;
