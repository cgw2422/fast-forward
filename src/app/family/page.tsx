import { redirect } from 'next/navigation';

/** The supporter dashboard moved into the app shell; keep old links working. */
export default function LegacyFamilyRedirect() {
  redirect('/people');
}
