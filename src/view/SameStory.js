import Headline from "./headlines/Headline";
import "./SameStory.scss";

// The biggest story on the page as several outlets headline it, side by side.
// `story` comes from findSameStory (src/sameStory.js), and is null when no
// story qualifies. categoryPage.js renders the same markup on the server, so
// change both together.
function SameStory({ story }) {
  if (!story) return null;

  return (
    <section className="same-story" aria-labelledby="same-story-title">
      <div className="same-story-heading">
        <h3 id="same-story-title">Same story, different headlines</h3>
        <p>{story.outlets} politics outlets are on this one</p>
      </div>
      <div className="same-story-headlines">
        {story.articles.map((article) => (
          <Headline key={article.url} article={article} />
        ))}
      </div>
    </section>
  );
}

export default SameStory;
