import './Headline.scss';
import { formatTimeAgo } from '../../formatTimeAgo';
import { splitHeadline } from '../../splitHeadline';
import { useIsNew } from '../NewSinceVisit';

// The headline comes first and the source trails it on the same line, like
// the end of a sentence. categoryPage.js renders the same markup on the
// server, so change both together. (The "New" label is the exception: only
// the reader's browser knows what they've seen.)
function Headline({ article }) {
  const isNew = useIsNew(article);
  const { shown, rest } = splitHeadline(article.title);
  const timeAgo = article.created_at ? formatTimeAgo(article.created_at) : '';

  return (
    <div className="headline-item">
      <a
        href={article.url}
        className="headline-text text-decoration-none"
        target="_blank"
        rel="noopener noreferrer"
      >
        {shown}
        {rest && <span className="headline-rest">{rest}</span>}
      </a>{' '}
      <span className="source-badge">
        {isNew && <span className="source-new">New</span>}
        {article.site_icon_url && (
          <img
            src={article.site_icon_url}
            alt=""
            aria-hidden="true"
            className="source-icon"
            loading="lazy"
          />
        )}
        <a
          href={article.website}
          className="source-name text-decoration-none"
          target="_blank"
          rel="noopener noreferrer"
        >
          {article.source}
        </a>
        {timeAgo && (
          <time
            className="source-time"
            dateTime={article.created_at}
            title={new Date(article.created_at).toLocaleString()}
          >
            {timeAgo}
          </time>
        )}
      </span>
    </div>
  );
}

export default Headline;
