// Admin: registrierte Konten – E-Mail, Anmeldeart und verknüpfte Spieler
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { UserCog, Loader2, Search } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { isAdmin } from '@/lib/roles';
import { api } from '@/api/base44Client';
import { Input } from '@/components/ui/input';

const ROLE = { admin: 'Admin', turnier_admin: 'Turnier-Admin', user: 'Nutzer' };
const fmt = (d) => (d ? new Date(d).toLocaleDateString('de-AT') : '–');

function Login({ a }) {
  if (!a.has_password && !a.has_google) return <span className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5">noch nicht umgezogen</span>;
  return <span className="text-xs text-muted-foreground">{[a.has_google && 'Google', a.has_password && 'Passwort'].filter(Boolean).join(' + ')}</span>;
}

export default function AccountsAdmin() {
  const { user } = useAuth();
  const { data, isLoading } = useQuery({ queryKey: ['admin-accounts'], queryFn: () => api('/admin/accounts'), enabled: isAdmin(user) });
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('alle');

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (data?.accounts ?? []).filter((a) => {
      if (filter === 'ohne' && a.players.length) return false;
      if (filter === 'mit' && !a.players.length) return false;
      if (filter === 'offen' && (a.has_password || a.has_google)) return false;
      if (!s) return true;
      return [a.email, a.full_name, ...a.players.map((p) => p.name)].some((v) => v && v.toLowerCase().includes(s));
    });
  }, [data, q, filter]);

  if (!isAdmin(user)) return <div className="p-6 md:p-8 max-w-4xl mx-auto"><div className="rounded-xl border border-border bg-card p-8 text-center text-muted-foreground">Nur für Admins.</div></div>;

  const all = data?.accounts ?? [];
  const stats = [
    ['Konten', all.length],
    ['mit Spieler verknüpft', all.filter((a) => a.players.length).length],
    ['ohne Spieler', all.filter((a) => !a.players.length).length],
    ['noch nicht umgezogen', all.filter((a) => !a.has_password && !a.has_google).length],
  ];

  return (
    <div className="p-4 md:p-8 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center"><UserCog className="w-5 h-5 text-primary" /></div>
        <div>
          <h1 className="text-xl md:text-2xl font-bold">Konten</h1>
          <p className="text-sm text-muted-foreground">Wer registriert ist, mit welcher E-Mail und mit welchem Spieler verknüpft.</p>
        </div>
      </div>

      {isLoading ? <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /> : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {stats.map(([l, n]) => (
              <div key={l} className="bg-card border border-border rounded-xl p-4"><div className="text-2xl font-bold">{n}</div><div className="text-xs text-muted-foreground">{l}</div></div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2 items-center">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, E-Mail oder Spieler suchen" className="pl-9" />
            </div>
            <select value={filter} onChange={(e) => setFilter(e.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-sm">
              <option value="alle">Alle</option>
              <option value="mit">mit Spieler</option>
              <option value="ohne">ohne Spieler</option>
              <option value="offen">noch nicht umgezogen</option>
            </select>
          </div>

          <div className="bg-card border border-border rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-xs text-muted-foreground bg-muted/40">
                <th className="text-left px-4 py-2">Konto</th>
                <th className="text-left px-4 py-2">Anmeldung</th>
                <th className="text-left px-4 py-2">Verknüpfter Spieler</th>
                <th className="text-left px-4 py-2 whitespace-nowrap">Registriert</th>
                <th className="text-left px-4 py-2 whitespace-nowrap">Zuletzt angemeldet</th>
              </tr></thead>
              <tbody>{list.map((a) => (
                <tr key={a.id} className="border-t border-border align-top">
                  <td className="px-4 py-2">
                    <div className="font-medium">{a.full_name || '–'}{a.role !== 'user' && <span className="ml-2 text-[10px] uppercase tracking-wide text-primary">{ROLE[a.role]}</span>}</div>
                    <div className="text-xs text-muted-foreground break-all">{a.email}</div>
                  </td>
                  <td className="px-4 py-2"><Login a={a} /></td>
                  <td className="px-4 py-2">
                    {a.players.length ? a.players.map((p) => (
                      <div key={p.id}>
                        <Link to={`/stats?id=${p.id}`} className="font-medium hover:underline">{p.name}</Link>
                        <span className="text-xs text-muted-foreground ml-2">{[p.number && `Nr. ${p.number}`, p.category, p.club].filter(Boolean).join(' · ')}</span>
                      </div>
                    )) : <span className="text-xs text-muted-foreground">nicht verknüpft</span>}
                  </td>
                  <td className="px-4 py-2 text-xs whitespace-nowrap">{fmt(a.created_at)}</td>
                  <td className="px-4 py-2 text-xs whitespace-nowrap">{fmt(a.last_login)}</td>
                </tr>
              ))}
              {!list.length && <tr><td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">Keine Treffer.</td></tr>}
              </tbody>
            </table>
          </div>

          {data?.orphan_links?.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm">
              <div className="font-medium text-amber-800 mb-1">Spieler mit E-Mail, zu der es kein Konto gibt</div>
              {data.orphan_links.map((p) => (
                <div key={p.id}><Link to={`/stats?id=${p.id}`} className="hover:underline">{p.name}</Link><span className="text-xs text-muted-foreground ml-2">{p.email}</span></div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
