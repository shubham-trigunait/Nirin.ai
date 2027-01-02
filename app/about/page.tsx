import type { Metadata } from 'next';
import Link from 'next/link';
import { APP_NAME, CONTACT } from '@/lib/brand';
import { MIN_AGE } from '@/lib/details';

export const metadata: Metadata = { title: 'About and privacy' };

export default function About() {
  return (
    <main className="page narrow">
      <h1>About {APP_NAME}</h1>
      <p>{APP_NAME} collects videos, articles and posts that are worth your time and sorts them by topic and type. Nothing here is our own work. Every item names its owner and links to the original.</p>
      <h2>How items are chosen</h2>
      <p>A few times a day we check a list of creators, searches and websites. Software reads the title and description of each new item, files it under a topic and scores how useful it looks. Your topics, answers and votes decide what you see first. It also checks that items suit a general audience and keeps adult content out. Automated choices are sometimes wrong, so use the thumbs down when one misses.</p>
      <h2>If you own something shown here</h2>
      <p>Videos and posts play in the official player of the site they come from. For articles we show the headline, a short summary written by AI or the opening lines, and a link. Summaries can contain mistakes, so check the original before relying on one. {CONTACT ? <>To have something removed, write to <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.</> : 'To have something removed, contact the site owner.'}</p>
      <h2 id="privacy">Privacy</h2>
      <p>{APP_NAME} needs an account, so that your feed is yours alone. One cookie keeps you signed in. Stored with your account are your topics, your answers to our questions, your goals, the accounts you add, and what you viewed, saved and voted on. We use these only to choose what you see, and we do not sell or share them.</p>
      <p>Everything you save is private until you share it, either with all Nirin users or with people who follow a topic. Then the post appears in their feeds and on your profile, with your username and picture. Only people who are signed in can see profiles. You can make it private again at any time. Newsletters can never be shared. Before a saved link is shared, its title and opening lines are sent to Anthropic to check that they suit everyone. You can report what others share, or hide a person. Things that several people report are hidden until we have looked. Your picture is shrunk on your phone, and details such as where it was taken are removed.</p>
      <p>{APP_NAME} keeps track of your progress: which posts you finished, and how many minutes you spent in the feed each day. Only you can see it. If you finish more short videos than other posts, your feed shows more of them, and if you finish fewer, it shows fewer. It is deleted after 60 days.</p>
      <p>You can add topics of your own. The words you type are sent to Anthropic, the maker of the AI we use, to check the topic and find sites about it. Your own topics, and the fact that you follow them, are never shown to anyone else. Remove one in Settings and it is deleted.</p>
      <p>If you sign in with Google, we receive your name and email address, and your gender and birthday if you allow it. If you use an email code, we store your email address, and the company Resend delivers the code. If you use a mobile number, we store the number, and the company Twilio sends the code. We use these only to recognise you when you sign in.</p>
      <p>When you sign up we ask for a username, your name and your date of birth, and you can add a picture. Your username and picture are the only things other people see, and only on posts you share. You can add your gender later. Your name is how we address you. Your date of birth confirms you are {MIN_AGE} or over, and gender is there for your profile. Neither changes what you see. Location is optional. If you share it, your browser sends an approximate position, we turn it into a city on our own server, and we keep only the city and country, to show more about where you live. You can change or remove these in Settings. Links you save are kept in your own Library.</p>
      <h2 id="youtube">If you connect YouTube</h2>
      <p>You sign in on Google's own page, so we never see your password. We get permission to view your YouTube account and nothing else: we cannot post, like, comment or change anything.</p>
      <p>We read your channel name, the channels you follow, and your recent likes. Likes are used only to work out which channels you enjoy, and the liked videos are not stored. We use this to find videos for your feed, and for nothing else. We do not sell it, use it for advertising, or train AI models with it. Videos found for you are public YouTube videos and can also appear to other people, but nobody can see that they came from you.</p>
      <p>The connection is stored encrypted and renews daily. Press Disconnect in <Link href="/connectors">Connectors</Link> and we delete the connection and your channel list at once, and withdraw the permission at Google unless the same Google account is still connected for something else. You can also remove it in your <a href="https://myaccount.google.com/permissions">Google account</a>. Our use of information received from Google APIs follows the <a href="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</a>, including the Limited Use requirements.</p>
      <h2 id="email">If you connect your email</h2>
      <p>You sign in on Google's own page and give permission to view your Gmail. Google offers no narrower permission for newsletters, so this is how we limit ourselves. We look only for mail that came from a mailing list, and check its sender and subject first. We open it only if it does not look like a receipt, code, bill or booking. We do not open personal mail, and we cannot send, change or delete anything.</p>
      <p>From each newsletter on your topics we keep the title, the sender, its opening line, a short summary and a link. The full text is used to write the summary and is not stored. When AI summaries are on, the text is sent to Anthropic, the maker of the AI we use, for that one purpose. Newsletters appear only in your own feed. They are deleted after 30 days unless you save them, and all of them are deleted when you disconnect. No person reads them, and we never sell them, use them for advertising or train AI models with them.</p>
      <p>You can change any answer, or delete everything, in <Link href="/settings#you">Settings</Link>.</p>
      <p>Embedded players are run by YouTube, Instagram, X and LinkedIn, and podcast audio and some images load from their publishers. Those sites receive your IP address and may set their own cookies. {APP_NAME} uses YouTube API Services, so the <a href="https://www.youtube.com/t/terms">YouTube Terms of Service</a> and <a href="https://policies.google.com/privacy">Google Privacy Policy</a> apply to YouTube content. City names come from <a href="https://www.geonames.org">GeoNames</a> (CC BY 4.0).</p>
      <p><Link href="/">Back to the feed</Link></p>
    </main>
  );
}
