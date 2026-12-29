import './Headline.scss';
import { formatTimeAgo } from '../../formatTimeAgo';

// The headline comes first and the source trails it on the same line, like
// the end of a sentence. categoryPage.js renders the same markup on the
// server, so change both together.
function Headline({ article }) {
  const timeAgo = article.created_at ? formatTimeAgo(article.created_at) : '';

  return (
    <div className="headline-item">
      <a
        href={article.url}
        className="headline-text text-decoration-none"
        target="_blank"
        rel="noopener noreferrer"
      >
        {article.title}
      </a>{' '}
      <span className="source-badge">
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
