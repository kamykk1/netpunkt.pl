import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { toast } from 'sonner';
import { Loader2, RefreshCw, Save } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { AdminSwitch } from '@/components/admin/AdminToggle';
import { resolveCashbackCategorySlug } from '@/lib/cashbackCategories';

export default function AdminCashbackCategories() {
  const queryClient = useQueryClient();
  const [draftSlug, setDraftSlug] = useState('');
  const [draftName, setDraftName] = useState('');
  const [draftOrder, setDraftOrder] = useState('500');

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['adminCashbackCategories'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cashback_categories')
        .select('slug, name, sort_order, is_active')
        .order('sort_order');
      if (error) throw error;
      return data ?? [];
    },
  });

  const saveRow = useMutation({
    mutationFn: async (row) => {
      const { error } = await supabase.from('cashback_categories').upsert({
        slug: row.slug,
        name: row.name,
        sort_order: Number(row.sort_order) || 100,
        is_active: row.is_active !== false,
        updated_at: new Date().toISOString(),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminCashbackCategories'] });
      queryClient.invalidateQueries({ queryKey: ['cashbackCategoriesPublic'] });
      toast.success('Kategoria zapisana.');
    },
    onError: (err) => toast.error(err?.message || 'Błąd zapisu kategorii.'),
  });

  const recategorizeOpen = useMutation({
    mutationFn: async () => {
      const { data: stores, error } = await supabase
        .from('cashback_stores')
        .select('id, name, category, description, category_locked');
      if (error) throw error;
      let updated = 0;
      for (const s of stores ?? []) {
        if (s.category_locked) continue;
        const slug = resolveCashbackCategorySlug(s.name, s.category);
        if (slug === s.category) continue;
        const { error: upErr } = await supabase.from('cashback_stores').update({ category: slug }).eq('id', s.id);
        if (!upErr) updated += 1;
      }
      return updated;
    },
    onSuccess: (n) => {
      queryClient.invalidateQueries({ queryKey: ['adminCashbackStores'] });
      queryClient.invalidateQueries({ queryKey: ['cashbackCategoriesPublic'] });
      toast.success(`Zaktualizowano kategorię w ${n} sklepach (pominięto zablokowane).`);
    },
    onError: (err) => toast.error(err?.message || 'Błąd przeliczania kategorii.'),
  });

  const addCategory = () => {
    const slug = draftSlug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
    if (!slug || !draftName.trim()) {
      toast.error('Podaj slug i nazwę kategorii.');
      return;
    }
    saveRow.mutate({
      slug,
      name: draftName.trim(),
      sort_order: draftOrder,
      is_active: true,
    });
    setDraftSlug('');
    setDraftName('');
  };

  return (
    <Card className="bg-white border-slate-200">
      <CardHeader>
        <CardTitle className="text-slate-900">Kategorie cashbacku</CardTitle>
        <CardDescription className="text-slate-500">
          Lista jak na Rabatex — sync i heurystyka przypisują slug automatycznie; zablokowane w edycji sklepu nie są nadpisywane.
        </CardDescription>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-fit mt-2"
          disabled={recategorizeOpen.isPending}
          onClick={() => recategorizeOpen.mutate()}
        >
          {recategorizeOpen.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <RefreshCw className="w-4 h-4 mr-2" />}
          Przelicz kategorie (niezablokowane sklepy)
        </Button>
      </CardHeader>
      <CardContent className="space-y-6">
        {isLoading ? (
          <div className="flex justify-center py-6"><Loader2 className="w-8 h-8 animate-spin text-emerald-600" /></div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Slug</TableHead>
                <TableHead>Nazwa</TableHead>
                <TableHead>Kolejność</TableHead>
                <TableHead>Aktywna</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <CategoryRow key={row.slug} row={row} onSave={(r) => saveRow.mutate(r)} saving={saveRow.isPending} />
              ))}
            </TableBody>
          </Table>
        )}

        <div className="grid sm:grid-cols-3 gap-3 border-t border-slate-200 pt-4">
          <div>
            <Label className="text-slate-600">Nowy slug</Label>
            <Input value={draftSlug} onChange={(e) => setDraftSlug(e.target.value)} placeholder="np. moda-outlet" className="mt-1" />
          </div>
          <div>
            <Label className="text-slate-600">Nazwa wyświetlana</Label>
            <Input value={draftName} onChange={(e) => setDraftName(e.target.value)} placeholder="Moda outlet" className="mt-1" />
          </div>
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Label className="text-slate-600">Kolejność</Label>
              <Input type="number" value={draftOrder} onChange={(e) => setDraftOrder(e.target.value)} className="mt-1" />
            </div>
            <Button type="button" onClick={addCategory} disabled={saveRow.isPending}>
              <Save className="w-4 h-4 mr-1" /> Dodaj
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function CategoryRow({ row, onSave, saving }) {
  const [name, setName] = useState(row.name);
  const [sortOrder, setSortOrder] = useState(String(row.sort_order ?? 100));
  const [active, setActive] = useState(row.is_active !== false);

  React.useEffect(() => {
    setName(row.name);
    setSortOrder(String(row.sort_order ?? 100));
    setActive(row.is_active !== false);
  }, [row]);

  return (
    <TableRow>
      <TableCell className="font-mono text-xs text-slate-600">{row.slug}</TableCell>
      <TableCell>
        <Input value={name} onChange={(e) => setName(e.target.value)} className="h-8" />
      </TableCell>
      <TableCell>
        <Input type="number" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} className="h-8 w-24" />
      </TableCell>
      <TableCell>
        <AdminSwitch checked={active} onCheckedChange={setActive} />
      </TableCell>
      <TableCell>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={saving}
          onClick={() => onSave({ slug: row.slug, name, sort_order: sortOrder, is_active: active })}
        >
          Zapisz
        </Button>
      </TableCell>
    </TableRow>
  );
}