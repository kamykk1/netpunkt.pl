import React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Bell, Loader2, ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';

export default function ShopWatchesPanel() {
  const queryClient = useQueryClient();
  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['myShopWatches'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('list_my_shop_watches');
      if (error) throw error;
      return data || [];
    },
  });

  const removeMutation = useMutation({
    mutationFn: async ({ productId, watchMode }) => {
      const { error } = await supabase
        .from('shop_product_availability_watches')
        .delete()
        .eq('product_id', productId)
        .eq('watch_mode', watchMode);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['myShopWatches'] }),
  });

  if (isLoading) {
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="w-7 h-7 animate-spin text-purple-500" />
      </div>
    );
  }

  return (
    <Card className="bg-white border-purple-200">
      <CardHeader>
        <CardTitle className="text-slate-900 flex items-center gap-2 text-lg">
          <Bell className="w-5 h-5 text-orange-600" />
          Obserwowane produkty sklepu
        </CardTitle>
        <p className="text-sm text-slate-500">
          Powiadomimy Cię, gdy produkt stanie się niedostępny lub wróci na magazyn.
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        {!rows.length ? (
          <p className="text-sm text-slate-500">Brak aktywnych obserwacji — dodaj je na stronie sklepu.</p>
        ) : (
          rows.map((row) => (
            <div
              key={`${row.product_id}-${row.watch_mode}`}
              className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg border border-slate-200"
            >
              <div>
                <p className="font-medium text-slate-900">{row.product_name}</p>
                <div className="flex gap-2 mt-1">
                  <Badge variant="outline" className="text-xs">
                    {row.watch_mode === 'available' ? 'Gdy dostępny' : 'Gdy niedostępny'}
                  </Badge>
                  <Badge className="text-xs">{row.product_status}</Badge>
                </div>
              </div>
              <div className="flex gap-2">
                <Link to={createPageUrl('Shop') + `#shop-product-${row.product_id}`}>
                  <Button size="sm" variant="outline">
                    <ExternalLink className="w-3.5 h-3.5 mr-1" />
                    Sklep
                  </Button>
                </Link>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => removeMutation.mutate({
                    productId: row.product_id,
                    watchMode: row.watch_mode,
                  })}
                >
                  Usuń
                </Button>
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}