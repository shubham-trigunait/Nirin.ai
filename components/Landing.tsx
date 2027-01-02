import Link from 'next/link';
import { APP_NAME, TAGLINE } from '@/lib/brand';
import { Preview } from './Preview';
import { Ring } from './Ring';

/**
 * 19 hours 18 minutes a week (DataReportal, Digital 2027, from GWI's survey) is 2 h 45 min a day and 42 days a year.
 * It covers social media and online video together, so the page must always say both.
 */
const DAYS = 42, SOURCE = 'https://datareportal.com/reports/digital-2027-global-overview-report';
const YEAR = [['Jan', 31], ['Feb', 28], ['Mar', 31], ['Apr', 30], ['May', 31], ['Jun', 30], ['Jul', 31], ['Aug', 31], ['Sep', 30], ['Oct', 31], ['Nov', 30], ['Dec', 31]] as const;

/** The year as tiles, a month to a row. */
function Year() {
  let day = 0;
  return YEAR.map(([m, n]) => <div key={m}><span>{m}</span>{Array.from({ length: n }, (_, i) => <i key={i} data-gone={++day <= DAYS || undefined} />)}</div>);
}

/** What someone sees before they have an account. Pictures carry it, so keep the words few. The way in is a page of its own, /signin. */
export function Landing() {
  return (
    <div className="land">
      <header className="clear"><Link href="/" className="whoami"><img className="avatar" src="/nirin.webp" width={36} height={36} alt="" /><strong>{APP_NAME}</strong></Link><Link className="link" href="/signin">Log in</Link></header>
      <main>
        <section className="hero">
          <div><h1>Scroll better</h1><p>Swap doomscrolling for short videos and articles picked for your job and interests.</p><Link className="solid" href="/signin">Build my feed</Link></div>
          <Preview />
        </section>
        <section className="year">
          <h2>{DAYS} days a year go to scrolling</h2>
          <figure className="glass">
            <div className="cal" role="img" aria-label={`A calendar of one year. The first ${DAYS} days, 1 January to 11 February, are filled in as time spent scrolling.`}>
              <div className="tiles"><Year /></div>
              {/* A glass lens over 11 February. It holds copies of the tiles: one enlarged, one bent at the rim. Plain CSS, because iPhones ignore SVG filters behind glass. */}
              <div className="lens" aria-hidden="true"><div><div className="tiles"><Year /></div></div><div><div className="tiles"><Year /></div></div></div>
            </div>
            <figcaption className="tiny">Social media and online video, world average. <a href={SOURCE} target="_blank" rel="noopener noreferrer">DataReportal</a></figcaption>
          </figure>
        </section>
        <section className="what">
          <h2>Make them count</h2>
          <ul>
            <li><img src="/topics/quick.webp" width={640} height={640} alt="" loading="lazy" />Articles in a few lines</li>
            <li><img src="/topics/clean.webp" width={640} height={640} alt="" loading="lazy" />Clickbait kept out</li>
            <li><span className="goal-art"><Ring done={7} goal={10} size={100} width={7} /><img src="/nirin.webp" width={320} height={320} alt="" loading="lazy" /></span>A goal, then a stop</li>
          </ul>
        </section>
        <p className="reach"><Link className="solid" href="/signin">Build my feed</Link></p>
      </main>
      <footer className="tiny"><span>{APP_NAME}. {TAGLINE}</span><Link href="/about">About</Link><Link href="/about#privacy">Privacy</Link></footer>
    </div>
  );
}
