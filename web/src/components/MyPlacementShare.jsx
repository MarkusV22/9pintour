// Turnierseite: „Du bist 3. von 48 – Platzierung teilen“ für den angemeldeten Spieler (nur abgeschlossene Turniere)
import { useQuery } from '@tanstack/react-query';
import { Trophy } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { api, base44 } from '@/api/base44Client';
import ShareImageButton from '@/components/ShareImageButton';
import { renderPlacementCard } from '@/lib/socialImages';
import { useShareBrand } from '@/lib/shareBrand';
import { getTierLabel } from '@/lib/tournamentPoints';

function vaf(notes) {
  try {
    const p = JSON.parse(notes || '');
    const n = (v) => parseInt(v) || 0;
    if (Array.isArray(p)) return { voll: p.reduce((s, b) => s + n(b.voll), 0), abr: p.reduce((s, b) => s + n(b.abraeumen), 0), feh: p.reduce((s, b) => s + n(b.fehlwurf), 0) };
    if (p?.gesamt) return { voll: n(p.voll), abr: n(p.abraeumen), feh: n(p.fehlwurf) };
  } catch { /* keine Bahndaten */ }
  return { voll: null, abr: null, feh: null };
}

export default function MyPlacementShare({ tournament }) {
  const { user } = useAuth();
  const brandFor = useShareBrand();
  const { data: me } = useQuery({
    queryKey: ['my-player', user?.email],
    queryFn: async () => (await base44.entities.Player.filter({ user_email: user.email }))[0] ?? null,
    enabled: !!user?.email,
    staleTime: 10 * 60 * 1000,
  });
  const { data: detail } = useQuery({
    queryKey: ['tournament-public', tournament?.id],
    queryFn: () => api(`/tournaments/${tournament.id}`),
    enabled: !!me && tournament?.status === 'abgeschlossen',
  });
  if (!me || !detail) return null;
  const mine = (detail.results ?? []).filter((r) => r.player_id === me.id).sort((a, b) => a.position - b.position)[0];
  if (!mine) return null;
  const total = detail.results.filter((r) => r.notes === mine.notes).length;
  const best = (detail.scores ?? []).filter((s) => s.player_id === me.id && s.score != null).sort((a, b) => b.score - a.score)[0];
  const isFuture = tournament.series_type === 'future';
  const group = isFuture ? `${mine.notes} ${me.category ?? ''}`.trim() : mine.notes;
  const d = tournament.date ? String(tournament.date).slice(0, 10).split('-').reverse().join('.') : '';
  const make = () => renderPlacementCard({
    player: me.name, club: me.club, tournament: tournament.name, tier: getTierLabel(tournament), date: d,
    position: mine.position, total, group, score: best?.score ?? null, points: mine.points, future: isFuture, ...vaf(best?.notes),
  }, brandFor(tournament));
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
      <Trophy className="w-6 h-6 text-amber-500 shrink-0" />
      <div className="flex-1 min-w-[12rem]">
        <p className="font-semibold">Du bist {mine.position}. von {total}{group ? ` (${group})` : ''}!</p>
        <p className="text-sm text-muted-foreground">Teile deine Platzierung in WhatsApp, Instagram oder Facebook.</p>
      </div>
      <ShareImageButton variant="default" label="Platzierung teilen" make={make}
        filename={`9pintour_platz_${mine.position}.jpg`} title={`Platz ${mine.position} – ${tournament.name}`}
        text={`Platz ${mine.position} beim ${tournament.name} 🎳 👉 ${window.location.origin}/tournaments/${tournament.id}`} />
    </div>
  );
}
