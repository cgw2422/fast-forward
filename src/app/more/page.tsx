import { redirect } from 'next/navigation';

/** "More" became "Profile" in the five-tab navigation. */
export default function LegacyMoreRedirect() {
  redirect('/profile');
}
