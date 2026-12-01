// Knopf „Teilen“: zeichnet ein Bild (Canvas) und öffnet das Teilen-Menü des Handys bzw. lädt es herunter
import { useState } from 'react';
import { Share2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/use-toast';
import { shareOrDownload } from '@/lib/socialImages';

export default function ShareImageButton({ make, filename, title, text, label = 'Teilen', size = 'sm', variant = 'outline', className = '' }) {
  const [busy, setBusy] = useState(false);
  const click = async (e) => {
    e.stopPropagation();
    setBusy(true);
    try {
      const blob = await make();
      const r = await shareOrDownload(blob, filename, title, text);
      if (r === 'heruntergeladen') toast({ title: 'Bild gespeichert', description: 'Jetzt in WhatsApp, Instagram oder Facebook teilen.' });
    } catch (err) {
      toast({ title: 'Bild konnte nicht erstellt werden', description: err?.message ?? String(err), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button size={size} variant={variant} onClick={click} disabled={busy} className={className}>
      {busy ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Share2 className="w-4 h-4 mr-1" />}{label}
    </Button>
  );
}
