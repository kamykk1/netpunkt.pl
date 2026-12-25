import { useQuery } from '@tanstack/react-query';
import { looksPolish, translateTextToPolish } from '@/lib/clientTranslate';

export function usePolishDisplayText(text, enabled = true) {
  const raw = String(text ?? '').trim();
  const should = enabled && !!raw && !looksPolish(raw);
  const { data, isLoading } = useQuery({
    queryKey: ['plDisplay', raw],
    queryFn: () => translateTextToPolish(raw),
    enabled: should,
    staleTime: 7 * 24 * 60 * 60 * 1000,
  });
  if (!should) return { text: raw, translating: false };
  return { text: data ?? raw, translating: isLoading && !data };
}