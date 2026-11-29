import { redirect } from 'next/navigation';

/** The Pop Pact became My Pacts; keep old links and bookmarks working. */
export default function LegacyPopPactRedirect() {
  redirect('/pacts');
}
