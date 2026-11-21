import { useId, useState } from "react";

import { trackEvent } from "../../analytics";
import "./NewsletterSignup.scss";

// Email signup for the daily briefing, handled by Buttondown.
//
// Buttondown's docs say to submit their embed-subscribe endpoint as a plain
// HTML form, never with fetch: a subscriber may need to follow Buttondown's
// response to pass a CAPTCHA or fix a typo. So the form really posts, into
// a new tab (target="_blank") - the reader stays on caption.news, and the
// new tab shows Buttondown's "check your inbox" page. Signups are double
// opt-in: nobody gets email until they click the confirmation link.
//
// Renders nothing when REACT_APP_BUTTONDOWN_USERNAME isn't set (baked in at
// build time, like the GA ID), so it's safe to ship before the account exists.
const USERNAME = process.env.REACT_APP_BUTTONDOWN_USERNAME;

// `source` is saved on the subscriber (metadata__source) and sent to GA, so
// we can tell which placement brings people in. `compact` is the one-line
// version for the Front Page summary box.
function NewsletterSignup({ source, compact = false }) {
  const [submitted, setSubmitted] = useState(false);
  const inputId = useId();

  if (!USERNAME) return null;

  // Not preventDefault - the browser has to post the form. The state change
  // waits a tick so the form is still in the DOM when the browser submits it.
  const handleSubmit = () => {
    trackEvent("sign_up", { method: "newsletter", source });
    setTimeout(() => setSubmitted(true), 0);
  };

  return (
    <section className={`newsletter-signup${compact ? " compact" : ""}`} aria-label="Email newsletter">
      {!compact && <h2 className="newsletter-signup-title">Get the briefing by email</h2>}
      {!compact && (
        <p className="newsletter-signup-blurb">
          Today's news in a few short paragraphs, with links to the original reporting. One email
          each morning, free, and you can unsubscribe at any time.
        </p>
      )}

      {submitted ? (
        <p className="newsletter-signup-done" role="status">
          Almost done. Check your inbox for a confirmation email and click the link to start
          getting the briefing.
        </p>
      ) : (
        <form
          className="newsletter-signup-form"
          action={`https://buttondown.com/api/emails/embed-subscribe/${encodeURIComponent(USERNAME)}`}
          method="post"
          target="_blank"
          onSubmit={handleSubmit}
        >
          <label htmlFor={inputId} className={compact ? "newsletter-signup-label" : "visually-hidden"}>
            {compact ? "Get the briefing by email" : "Email address"}
          </label>
          <div className="newsletter-signup-row">
            <input
              id={inputId}
              type="email"
              name="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
            />
            <input type="hidden" name="embed" value="1" />
            <input type="hidden" name="metadata__source" value={source} />
            <button type="submit">Subscribe</button>
          </div>
        </form>
      )}
    </section>
  );
}

export default NewsletterSignup;
