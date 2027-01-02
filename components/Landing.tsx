import Link from 'next/link';
import { googleReady, phoneReady } from '@/lib/account';
import { APP_NAME, TAGLINE } from '@/lib/brand';
import { emailReady } from '@/lib/mailer';
import { SignIn } from './SignIn';
import { DAYS } from './days';
import { Swap } from './Swap';

/**
 * 19 hours 18 minutes a week (DataReportal, Digital 2027, from GWI's survey) is 2 h 45 min a day and 42 days a year.
 * It covers social media and online video together, so the page must always say both.
 */
const SOURCE = 'https://datareportal.com/reports/digital-2027-global-overview-report';
const YEAR = [['Jan', 31], ['Feb', 28], ['Mar', 31], ['Apr', 30], ['May', 31], ['Jun', 30], ['Jul', 31], ['Aug', 31], ['Sep', 30], ['Oct', 31], ['Nov', 30], ['Dec', 31]] as const;

/** The year as tiles, a month to a row. */
function Year() {
  let day = 0;
  return YEAR.map(([m, n]) => <div key={m}><span>{m}</span>{Array.from({ length: n }, (_, i) => <i key={i} data-gone={++day <= DAYS || undefined} />)}</div>);
}

/** What someone sees before they have an account: what Nirin is for, then the way in. */
export function Landing() {
  return (
    <div className="land">
      <header className="clear"><Link href="/" className="whoami"><img className="avatar" src="/nirin-blue.webp" width={36} height={36} alt="" /><strong>{APP_NAME}</strong></Link><Link className="link" href="/signin">Log in</Link></header>
      <main>
        <div className="pitch">
        <section className="year">
          <div>
            <h1><span>Start scrolling on 1&nbsp;January.</span> <span>Look up on 12&nbsp;February.</span></h1>
            <p>The average person spends 2 hours 45 minutes a day on social media and online video. Back to back, that is {DAYS}&nbsp;days a year.</p>
            <p><strong>What if you could fix doomscrolling without quitting the scroll?</strong> {APP_NAME} is a feed of short videos and articles that help you grow, picked for your job and your interests.</p>
            <a className="solid" href="#join">Build my feed</a>
          </div>
          <figure className="glass">
            <div className="cal" role="img" aria-label={`A calendar of one year. The first ${DAYS} days, 1 January to 11 February, are filled in as time spent scrolling.`}>
              <div className="tiles"><Year /></div>
              {/* A glass lens over 11 February. It holds copies of the tiles: one enlarged, one bent at the rim. Plain CSS, because iPhones ignore SVG filters behind glass. */}
              <div className="lens" aria-hidden="true"><div><div className="tiles"><Year /></div></div><div><div className="tiles"><Year /></div></div></div>
            </div>
            <figcaption className="tiny">Source: <a href={SOURCE} target="_blank" rel="noopener noreferrer">DataReportal, Digital 2027</a>. 19 hours 18 minutes a week, worldwide average for internet users.</figcaption>
          </figure>
        </section>
        <section className="better">
          <h2>Same thumb, better feed</h2>
          <p>Choose what you do and what you are curious about, and see what a swipe could bring you instead.</p>
          <Swap />
        </section>
        <section className="what">
          <h2>What you get every time you open it</h2>
          <dl>
            <div><dt>The point, in a few lines</dt><dd>Articles are summed up so you can learn something between two stops. The original is one tap away.</dd></div>
            <div><dt>Useful first, not addictive first</dt><dd>AI scores each post {APP_NAME} finds for how much it teaches you. Clickbait and empty promotion score low and stay out.</dd></div>
            <div><dt>A feed that learns your taste</dt><dd>Say what helped and what did not, and {APP_NAME} adjusts. Save the good ones, or share them with people who follow the same topics.</dd></div>
          </dl>
        </section>
        <p className="reach"><a className="solid" href="#join">Build my feed</a></p>
        </div>
        <section className="join" id="join">
          <div className="glass">
            <span className="orb"><img src="/nirin-blue.webp" width={320} height={320} alt="" /></span>
            <h2>Hi, I am {APP_NAME}. What would you like to get better at?</h2>
            <p>Sign up, choose your topics, and start scrolling something better.</p>
            <SignIn google={googleReady()} email={emailReady()} phone={phoneReady()} />
            <p className="tiny">Already have an account? The same button logs you in. For people aged 18 and over.</p>
          </div>
        </section>
      </main>
      <footer className="tiny"><span>{APP_NAME}. {TAGLINE}</span><Link href="/about">About</Link><Link href="/about#privacy">Privacy</Link></footer>
    </div>
  );
}
