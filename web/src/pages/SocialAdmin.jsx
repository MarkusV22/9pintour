// Admin: Social-Media-Agent – postet neue, laufende und beendete Turniere (Tour + 9PinFuture) auf Facebook, Instagram und Discord.
// Vollautomatisch (Cloudflare-Browser zeichnet die Bilder); hier: Schalter, Verlauf, Beiträge von Hand, Fehlversuche erneut senden.
import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Megaphone, Send, RefreshCw, Trash2, Undo2, Download, ChevronDown, ChevronUp, Plug, ThumbsUp as Facebook, Camera as Instagram,
  MessagesSquare as Discord, Bot, Plus, Clock, ExternalLink, Loader2, CheckCircle2, AlertTriangle,
} from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { isAdmin } from '@/lib/roles';
import { api } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/components/ui/use-toast';
import { renderSocialImages, shareOrDownload } from '@/lib/socialImages';

const KINDS = { new: 'Neues Turnier', reminder: 'Erinnerung', live: 'Turnierstart', standings: 'Zwischenstand', results: 'Endergebnis', service: 'Service' };
const KIND_HINT = {
  new: '30 Min. nach dem Anlegen eines Turniers, mit freien Startplätzen',
  reminder: '1–2 Wochen vor Turnierstart: Countdown + freie Startplätze, Aufruf zur Anmeldung',
  live: 'am ersten Spieltag ab 8:00 Uhr',
  standings: 'nach jedem Spieltag (außer dem letzten) ab 21:30 Uhr',
  results: '15 Min. nach „Turnier abschließen“, mit Tour-Rangliste',
};
const STATUS = {
  draft: ['Entwurf', 'bg-amber-100 text-amber-700'], approved: ['Freigegeben', 'bg-blue-100 text-blue-700'],
  published: ['Veröffentlicht', 'bg-green-100 text-green-700'], failed: ['Fehler', 'bg-red-100 text-red-700'], discarded: ['Verworfen', 'bg-secondary text-muted-foreground'],
};
const fmtWhen = (iso) => new Date(iso).toLocaleString('de-AT', { timeZone: 'Europe/Vienna', weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const showError = (e) => toast({ title: 'Fehler', description: e?.message ?? String(e), variant: 'destructive' });
const Card = ({ children, className = '' }) => <div className={`bg-card border border-border rounded-xl p-4 ${className}`}>{children}</div>;
const Pill = ({ className, children }) => <span className={`text-xs font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${className}`}>{children}</span>;
const inputCls = 'h-9 rounded-md border border-input bg-background px-2 text-sm';

async function uploadImage(id, idx, blob) {
  let res;
  try {
    res = await fetch(`/api/admin/social/posts/${id}/images/${idx}`, { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'image/jpeg' }, body: blob });
  } catch { throw new Error('Keine Verbindung zum Server.'); }
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || `Bild ${idx + 1}: Fehler ${res.status}`);
}

function Connection({ data, refresh }) {
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  const s = data.settings;
  const check = async () => {
    setBusy(true);
    try { setState(await api('/admin/social/connection')); } catch (e) { showError(e); } finally { setBusy(false); }
  };
  useEffect(() => { if (data.meta) check(); }, [data.meta]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async (patch) => { try { await api('/admin/social/settings', { method: 'PUT', body: patch }); refresh(); } catch (e) { showError(e); } };
  const toggleKind = (k) => save({ kinds: s.kinds.includes(k) ? s.kinds.filter((x) => x !== k) : [...s.kinds, k] });
  const run = async () => {
    try {
      const r = await api('/admin/social/run', { method: 'POST', body: {} });
      toast({ title: { draft: 'Beitrag angelegt', published: 'Beitrag veröffentlicht 🎉', failed: 'Fehlgeschlagen', nothing: 'Nichts fällig', disabled: 'Agent ist ausgeschaltet' }[r.action], description: r.detail });
      refresh();
    } catch (e) { showError(e); }
  };
  const connected = data.meta || data.discord;
  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="font-semibold">Agent {s.enabled ? 'läuft' : 'ist aus'}</h2>
          <p className="text-xs text-muted-foreground">{s.enabled && s.since ? `Postet alles, was seit ${fmtWhen(s.since.slice(0, 16))} passiert.` : 'Beim Einschalten startet er „ab jetzt“ – ältere Turniere werden nicht nachgepostet.'}</p>
        </div>
        <Switch checked={s.enabled} onCheckedChange={(v) => save({ enabled: v })} />
      </div>

      <div className="grid sm:grid-cols-2 gap-2">
        {Object.entries(KIND_HINT).map(([k, hint]) => (
          <label key={k} className="flex items-start gap-2 text-sm border border-border rounded-lg p-2.5 cursor-pointer">
            <input type="checkbox" className="mt-1" checked={s.kinds.includes(k)} onChange={() => toggleKind(k)} />
            <span><span className="font-medium">{KINDS[k]}</span><br /><span className="text-xs text-muted-foreground">{hint}</span></span>
          </label>
        ))}
      </div>

      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <label className="inline-flex items-center gap-2"><Switch checked={s.future} onCheckedChange={(v) => save({ future: v })} />9PinFuture-Turniere mitposten</label>
        <label className="inline-flex items-center gap-2"><Switch checked={s.auto} disabled={!data.browser} onCheckedChange={(v) => save({ auto: v })} />Vollautomatisch (ohne Freigabe)</label>
      </div>
      {!s.auto && <p className="text-xs text-muted-foreground">Ohne „Vollautomatisch“ entstehen Entwürfe, die du hier prüfst und freigibst.</p>}

      <div className="border-t border-border pt-3 space-y-1.5 text-sm">
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium">Kanäle</span>
          <Button size="sm" variant="outline" onClick={check} disabled={busy || !data.meta}><Plug className="w-4 h-4 mr-1" />Verbindung prüfen</Button>
        </div>
        {!data.meta ? (
          <p className="text-muted-foreground flex items-center gap-1"><Facebook className="w-4 h-4" /><Instagram className="w-4 h-4" />Facebook/Instagram: Secret <code>META_PAGE_TOKEN</code> fehlt (gleicher Wert wie bei 9pinfantasy).</p>
        ) : busy && !state ? <p className="text-muted-foreground">Prüfe …</p> : state?.ok ? (
          <div className="flex flex-wrap gap-3">
            <span className="inline-flex items-center gap-1"><Facebook className="w-4 h-4" />{state.page_name}</span>
            {state.ig_username ? <span className="inline-flex items-center gap-1"><Instagram className="w-4 h-4" />@{state.ig_username}</span> : <span className="text-destructive">Kein Instagram-Business-Konto mit der Seite verknüpft</span>}
          </div>
        ) : state ? <p className="text-destructive">{state.error}</p> : null}
        <p className={`flex items-center gap-1 ${data.discord ? '' : 'text-muted-foreground'}`}><Discord className="w-4 h-4" />{data.discord ? 'Discord-Kanal verbunden' : 'Discord: Secret DISCORD_WEBHOOK_URL fehlt'}</p>
        {!data.browser && <p className="text-amber-700 flex items-center gap-1"><AlertTriangle className="w-4 h-4" />Cloudflare-Browser fehlt – nur Entwürfe mit Freigabe möglich.</p>}
        {s.enabled && !connected && <p className="text-amber-700 flex items-center gap-1"><AlertTriangle className="w-4 h-4" />Noch kein Kanal verbunden – es entstehen nur Entwürfe zum Herunterladen.</p>}
      </div>
      <Button size="sm" variant="ghost" onClick={run}><Bot className="w-4 h-4 mr-1" />Jetzt prüfen</Button>
    </Card>
  );
}

function NewPost({ tournaments, refresh }) {
  const [kind, setKind] = useState('new');
  const [tid, setTid] = useState('');
  const [day, setDay] = useState('');
  const [busy, setBusy] = useState(false);
  const list = useMemo(() => tournaments.filter((t) => (kind === 'results' ? t.status === 'abgeschlossen' : kind === 'reminder' || kind === 'new' ? t.status === 'geplant' : true)), [tournaments, kind]);
  useEffect(() => { if (!list.some((t) => t.id === tid)) setTid(list[0]?.id ?? ''); }, [list, tid]);
  const create = async () => {
    setBusy(true);
    try {
      await api('/admin/social/posts', { method: 'POST', body: { kind, tournament_id: tid, ...(kind === 'standings' && day ? { day } : {}) } });
      toast({ title: 'Entwurf erstellt', description: 'Unten prüfen und freigeben.' });
      refresh();
    } catch (e) { showError(e); } finally { setBusy(false); }
  };
  return (
    <Card>
      <h2 className="font-semibold mb-2">Beitrag von Hand</h2>
      <div className="flex flex-wrap items-end gap-2">
        <select className={inputCls} value={kind} onChange={(e) => setKind(e.target.value)}>{Object.entries(KINDS).filter(([k]) => k !== 'service').map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <select className={`${inputCls} max-w-xs`} value={tid} onChange={(e) => setTid(e.target.value)}>
          {list.map((t) => <option key={t.id} value={t.id}>{t.series_type === 'future' ? '🌱 ' : ''}{t.name} ({t.date ?? 'ohne Datum'})</option>)}
        </select>
        {kind === 'standings' && <input type="date" className={inputCls} value={day} onChange={(e) => setDay(e.target.value)} title="Spieltag (leer = heute)" />}
        <Button size="sm" onClick={create} disabled={busy || !tid}><Plus className="w-4 h-4 mr-1" />Entwurf</Button>
      </div>
      <p className="text-xs text-muted-foreground mt-2">Z. B. für ein Turnier von vor dem Einschalten. Gibt es den Beitrag schon (noch nicht online), wird er mit den aktuellen Daten neu erzeugt.</p>
    </Card>
  );
}

function PostCard({ p, data, refresh, defaultOpen }) {
  const connected = data.meta || data.discord;
  const [open, setOpen] = useState(defaultOpen);
  const [caption, setCaption] = useState(p.caption);
  const [platforms, setPlatforms] = useState(p.platforms);
  const [images, setImages] = useState(null); // { blobs, urls }
  const [rendering, setRendering] = useState(false);
  const [busy, setBusy] = useState('');
  const [links, setLinks] = useState(null);
  const editable = !['published', 'discarded'].includes(p.status) && !(p.auto && p.status === 'draft');

  useEffect(() => { setCaption(p.caption); setPlatforms(p.platforms); setImages(null); }, [p.updated_at]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => images?.urls.forEach((u) => u.startsWith('blob:') && URL.revokeObjectURL(u)), [images]);
  useEffect(() => {
    if (!open || images || rendering) return;
    if (!editable) {
      api(`/admin/social/posts/${p.id}/images`).then((l) => setImages({ blobs: null, urls: l.map((x) => x.url) })).catch(() => {});
      if (p.status === 'published') api(`/admin/social/posts/${p.id}/links`).then(setLinks).catch(() => {});
      return;
    }
    setRendering(true);
    renderSocialImages(p).then((blobs) => setImages({ blobs, urls: blobs.map((b) => URL.createObjectURL(b)) }), showError).finally(() => setRendering(false));
  }, [open, images, p.id, p.updated_at]); // eslint-disable-line react-hooks/exhaustive-deps

  const act = async (label, fn) => {
    setBusy(label);
    try { await fn(); refresh(); } catch (e) { showError(e); } finally { setBusy(''); }
  };
  const save = () => act('save', async () => { await api(`/admin/social/posts/${p.id}`, { method: 'PUT', body: { caption, platforms } }); toast({ title: 'Gespeichert' }); });
  const approve = () => act('approve', async () => {
    if (!images?.blobs) throw new Error('Bilder sind noch nicht fertig gezeichnet.');
    for (let i = 0; i < images.blobs.length; i++) await uploadImage(p.id, i, images.blobs[i]);
    const r = await api(`/admin/social/posts/${p.id}/approve`, { method: 'POST', body: { image_count: images.blobs.length, caption, platforms, now: true } });
    toast(r.status === 'published' ? { title: 'Veröffentlicht 🎉' } : { title: 'Veröffentlichen fehlgeschlagen', description: r.error, variant: 'destructive' });
  });
  const regenerate = () => act('regen', async () => { await api(`/admin/social/posts/${p.id}/regenerate`, { method: 'POST', body: {} }); toast({ title: 'Mit aktuellen Daten neu erzeugt' }); });
  const setStatus = (status) => act(status, () => api(`/admin/social/posts/${p.id}/status`, { method: 'POST', body: { status } }));
  const retry = () => act('retry', async () => {
    const r = await api(`/admin/social/posts/${p.id}/retry`, { method: 'POST', body: {} });
    toast(r.status === 'published' ? { title: 'Veröffentlicht 🎉' } : { title: 'Wieder fehlgeschlagen', description: r.error, variant: 'destructive' });
  });
  const download = async () => {
    const blobs = images?.blobs ?? await Promise.all((images?.urls ?? []).map((u) => fetch(u).then((r) => r.blob())));
    for (let i = 0; i < blobs.length; i++) await shareOrDownload(blobs[i], `9pintour_${p.kind}_${i + 1}.jpg`, p.title);
    try { await navigator.clipboard?.writeText(caption); toast({ title: 'Text in die Zwischenablage kopiert' }); } catch { /* egal */ }
  };
  const togglePlatform = (x) => setPlatforms((cur) => (cur.includes(x) ? cur.filter((y) => y !== x) : [...cur, x]));
  const [label, cls] = p.auto && p.status === 'draft' ? ['wird gerade automatisch gepostet', 'bg-blue-100 text-blue-700'] : STATUS[p.status] ?? [p.status, 'bg-secondary'];
  const future = p.payload?.t?.series === 'future';

  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden">
      <button className="w-full flex items-center gap-2 p-3 text-left" onClick={() => setOpen(!open)}>
        <Pill className={future ? 'bg-emerald-100 text-emerald-700' : 'bg-primary/10 text-primary'}>{KINDS[p.kind]}</Pill>
        <span className="flex-1 min-w-0 text-sm font-medium truncate">{p.title}</span>
        <span className="hidden sm:inline-flex items-center gap-1 text-xs text-muted-foreground"><Clock className="w-3 h-3" />{fmtWhen(p.published_at ?? p.scheduled_at)}</span>
        <Pill className={cls}>{label}</Pill>
        {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
      </button>
      {open && (
        <div className="border-t border-border p-3 space-y-3">
          {p.error && <p className="text-sm text-destructive">{p.error}</p>}
          <div className="flex gap-2 overflow-x-auto pb-1">
            {rendering && <div className="w-48 aspect-[4/5] rounded-lg bg-secondary flex items-center justify-center shrink-0"><Loader2 className="w-6 h-6 animate-spin" /></div>}
            {images?.urls.map((u, i) => <a key={u} href={u} target="_blank" rel="noreferrer" className="shrink-0"><img src={u} alt={`Bild ${i + 1}`} className="w-48 sm:w-60 aspect-[4/5] object-cover rounded-lg border border-border" /></a>)}
            {images && !images.urls.length && <p className="text-sm text-muted-foreground">Keine Bilder gespeichert.</p>}
          </div>
          <label className="block text-xs text-muted-foreground">Text ({caption.length}/2200)
            <textarea className="mt-1 w-full min-h-[200px] rounded-md border border-input bg-background p-2 text-sm text-foreground" value={caption} onChange={(e) => setCaption(e.target.value)} disabled={!editable} />
          </label>
          {editable && (
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="inline-flex items-center gap-1"><input type="checkbox" checked={platforms.includes('facebook')} onChange={() => togglePlatform('facebook')} /><Facebook className="w-4 h-4" />Facebook</label>
              <label className="inline-flex items-center gap-1"><input type="checkbox" checked={platforms.includes('instagram')} onChange={() => togglePlatform('instagram')} /><Instagram className="w-4 h-4" />Instagram</label>
              <label className="inline-flex items-center gap-1"><input type="checkbox" checked={platforms.includes('discord')} onChange={() => togglePlatform('discord')} /><Discord className="w-4 h-4" />Discord</label>
            </div>
          )}
          {(links || p.discord_message_id) && (
            <div className="flex flex-wrap gap-3 text-sm">
              {links?.facebook && <a className="inline-flex items-center gap-1 underline" href={links.facebook} target="_blank" rel="noreferrer"><Facebook className="w-4 h-4" />Facebook<ExternalLink className="w-3 h-3" /></a>}
              {links?.instagram && <a className="inline-flex items-center gap-1 underline" href={links.instagram} target="_blank" rel="noreferrer"><Instagram className="w-4 h-4" />Instagram<ExternalLink className="w-3 h-3" /></a>}
              {p.discord_message_id && <span className="inline-flex items-center gap-1"><Discord className="w-4 h-4" />Discord <CheckCircle2 className="w-3 h-3 text-green-600" /></span>}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {(p.status === 'draft' || p.status === 'approved') && editable && connected && (
              <Button size="sm" onClick={approve} disabled={!!busy || !images?.blobs}>{busy === 'approve' ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Send className="w-4 h-4 mr-1" />}Jetzt posten</Button>
            )}
            {p.status === 'failed' && <Button size="sm" onClick={retry} disabled={!!busy}><Send className="w-4 h-4 mr-1" />Erneut senden</Button>}
            {editable && <Button size="sm" variant="outline" onClick={save} disabled={!!busy}>Speichern</Button>}
            {(images?.urls?.length ?? 0) > 0 && <Button size="sm" variant="outline" onClick={download}><Download className="w-4 h-4 mr-1" />Bilder + Text</Button>}
            {editable && p.tournament_id && <Button size="sm" variant="ghost" onClick={regenerate} disabled={!!busy}><RefreshCw className="w-4 h-4 mr-1" />Neu erzeugen</Button>}
            {p.status === 'approved' && <Button size="sm" variant="ghost" onClick={() => setStatus('draft')} disabled={!!busy}><Undo2 className="w-4 h-4 mr-1" />Freigabe aufheben</Button>}
            {!['published', 'discarded'].includes(p.status) && <Button size="sm" variant="ghost" className="text-destructive" onClick={() => window.confirm('Beitrag verwerfen? Er wird dann nicht gepostet.') && setStatus('discarded')} disabled={!!busy}><Trash2 className="w-4 h-4 mr-1" />Verwerfen</Button>}
            {p.status === 'discarded' && <Button size="sm" variant="ghost" onClick={() => setStatus('draft')}><Undo2 className="w-4 h-4 mr-1" />Wiederherstellen</Button>}
          </div>
          {!connected && editable && <p className="text-xs text-muted-foreground">Noch kein Kanal verbunden – „Bilder + Text“ herunterladen und selbst posten.</p>}
        </div>
      )}
    </div>
  );
}

export default function SocialAdmin() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({ queryKey: ['admin-social'], queryFn: () => api('/admin/social'), enabled: isAdmin(user), refetchInterval: 60_000 });
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin-social'] });

  if (!isAdmin(user)) return <div className="p-6 md:p-8 max-w-4xl mx-auto"><div className="rounded-xl border border-border bg-card p-8 text-center text-muted-foreground">Nur für Admins.</div></div>;
  const openPosts = (data?.posts ?? []).filter((p) => ['draft', 'approved', 'failed'].includes(p.status)).sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
  const done = (data?.posts ?? []).filter((p) => !['draft', 'approved', 'failed'].includes(p.status));

  return (
    <div className="p-4 md:p-8 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center"><Megaphone className="w-5 h-5 text-primary" /></div>
        <div>
          <h1 className="text-xl md:text-2xl font-bold">Social Media</h1>
          <p className="text-sm text-muted-foreground">Neue, laufende und beendete Turniere – automatisch auf Facebook, Instagram und Discord.</p>
        </div>
      </div>
      {isLoading && <div className="flex items-center gap-2 text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" />Lade …</div>}
      {error && <div className="text-destructive">{error.message}</div>}
      {data && (
        <>
          <div className="grid gap-4 md:grid-cols-2 items-start">
            <Connection data={data} refresh={refresh} />
            <NewPost tournaments={data.tournaments} refresh={refresh} />
          </div>
          <section className="space-y-2">
            <h2 className="font-semibold">Offen ({openPosts.length})</h2>
            {openPosts.length ? openPosts.map((p, i) => <PostCard key={p.id} p={p} data={data} refresh={refresh} defaultOpen={i === 0 && !p.auto} />) : <p className="text-sm text-muted-foreground">Keine offenen Beiträge.</p>}
          </section>
          {done.length > 0 && (
            <section className="space-y-2">
              <h2 className="font-semibold">Verlauf</h2>
              {done.map((p) => <PostCard key={p.id} p={p} data={data} refresh={refresh} defaultOpen={false} />)}
            </section>
          )}
        </>
      )}
    </div>
  );
}
