'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/ui/Toast';

type Invitation = {
  id: string;
  kind: string;
  from: string;
  challenge: string | null;
  grants: string[];
  linksAccount: boolean;
  expires: string;
};

const MODULE_LABELS: Record<string, string> = {
  POP_PACT: 'Pop Pact',
  WEIGHT: 'Weight',
  WALKING: 'Walking',
  RUCKING: 'Rucking',
  HABITS: 'Tiny Wins',
  PHOTOS: 'Progress photos',
  TIMELINE: 'Timeline',
  ACHIEVEMENTS: 'Achievements',
  FASTING: 'Fasting',
  WATER: 'Water',
};

export function InvitationList({ invitations }: { invitations: Invitation[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState<string | null>(null);

  async function respond(id: string, action: 'accept_pending' | 'decline') {
    setBusy(id);
    const response = await fetch('/api/invitations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, invitationId: id }),
    });
    setBusy(null);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      toast(data?.error ?? 'Could not do that', 'error');
      return;
    }
    toast(action === 'accept_pending' ? 'Accepted' : 'Declined');
    router.refresh();
  }

  return (
    <div className="animate-fade-up space-y-3 pt-2 pb-4">
      {invitations.map((invitation) => (
        <div key={invitation.id} className="ff-card">
          <div className="ff-label text-lime">
            {invitation.kind === 'PARTICIPANT' ? 'Invitation to take part' : 'Invitation to follow'}
          </div>
          <p className="mt-1.5 text-[15px] font-semibold text-cream">
            {invitation.kind === 'PARTICIPANT'
              ? `${invitation.from} invited you to track alongside them.`
              : `${invitation.from} invited you to follow their progress.`}
          </p>

          {invitation.challenge ? (
            <p className="mt-1 text-xs text-slate">
              Joins the challenge <span className="font-semibold text-cream">{invitation.challenge}</span>.
            </p>
          ) : null}

          {invitation.linksAccount ? (
            <div className="mt-3 rounded-xl bg-midnight p-3">
              <div className="ff-label mb-1.5">What you would see</div>
              {invitation.grants.length === 0 ? (
                <p className="text-[12px] text-slate">
                  Nothing yet — {invitation.from} chooses what to share afterwards.
                </p>
              ) : (
                <p className="text-[12px] leading-relaxed text-cream/85">
                  {invitation.grants.map((g) => MODULE_LABELS[g] ?? g).join(' · ')}
                </p>
              )}
            </div>
          ) : null}

          <p className="mt-2 text-[11px] text-slate">Expires {invitation.expires}</p>

          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={busy === invitation.id}
              onClick={() => respond(invitation.id, 'accept_pending')}
              className="ff-btn-primary flex-1"
            >
              Accept
            </button>
            <button
              type="button"
              disabled={busy === invitation.id}
              onClick={() => respond(invitation.id, 'decline')}
              className="ff-btn-secondary flex-1"
            >
              Decline
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
