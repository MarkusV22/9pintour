// Markenbilder für Teilen-Karten aus dem PDF-Branding (wie der Social-Media-Agent auf dem Server)
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';

const TIER_LOGO = {
  'Grand Slam': 'pdf_logo_grand_slam', 'Masters 1000': 'pdf_logo_masters_1000', 'Masters 500': 'pdf_logo_masters_500',
  'Masters 250': 'pdf_logo_masters_250', Challenger: 'pdf_logo_challenger', Competition: 'pdf_logo_competition',
};

export function useShareBrand() {
  const { data: settings = [] } = useQuery({ queryKey: ['branding-logos'], queryFn: () => base44.entities.AppSetting.list(), staleTime: 5 * 60 * 1000 });
  const map = Object.fromEntries(settings.map((s) => [s.key, s.value]));
  /** Banner + Abzeichen passend zum Turnier (Kategorie bzw. 9PinFuture); ohne Turnier: Tour-Logo bzw. Future-Logo */
  return (tournament, { future } = {}) => {
    const isFuture = future ?? tournament?.series_type === 'future';
    const key = isFuture ? 'pdf_logo_future' : TIER_LOGO[tournament?.tier] ?? 'pdf_logo_tour';
    return { banner: map.dashboard_banner_url || null, badge: map[key] || map.pdf_logo_tour || null };
  };
}
