import React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, ImageIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

function ShowcaseTile({ product, onSeeMore, index }) {
  const desc = (product.description || '').trim();
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.06 }}
    >
      <Card className="h-full border-purple-200 bg-white overflow-hidden hover:shadow-md transition-shadow">
        {product.image_url ? (
          <div className="aspect-[4/3] overflow-hidden bg-slate-100">
            <img
              src={product.image_url}
              alt={product.name}
              className="w-full h-full object-cover"
            />
          </div>
        ) : (
          <div className="aspect-[4/3] bg-gradient-to-br from-purple-100 to-cyan-100 flex items-center justify-center">
            <ImageIcon className="w-10 h-10 text-slate-400" />
          </div>
        )}
        <CardContent className="p-4 flex flex-col gap-3">
          <h3 className="font-semibold text-slate-900 line-clamp-2">{product.name}</h3>
          <p className="text-sm text-slate-500 line-clamp-3 flex-1">
            {desc || 'Sprawdź szczegóły w katalogu sklepu.'}
          </p>
          <Button
            type="button"
            variant="outline"
            className="w-full border-purple-300 text-purple-800 hover:bg-purple-50"
            onClick={() => onSeeMore(product)}
          >
            Zobacz więcej
            <ArrowRight className="w-4 h-4 ml-2" />
          </Button>
        </CardContent>
      </Card>
    </motion.div>
  );
}

export default function ShopProductShowcase({ title, subtitle, products, onSeeMore }) {
  if (!products?.length) return null;

  return (
    <section className="mb-10">
      <p className="text-xl font-bold text-slate-900">{title}</p>
      {subtitle ? <p className="text-slate-500 text-sm mt-1 mb-4">{subtitle}</p> : <div className="mb-4" />}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {products.slice(0, 3).map((p, i) => (
          <ShowcaseTile key={p.id} product={p} index={i} onSeeMore={onSeeMore} />
        ))}
      </div>
    </section>
  );
}