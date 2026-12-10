import { useMemo } from 'react';
import useCart from '../hooks/useCart';
import useFavorites from '../hooks/useFavorites';
import { ShopContext } from './shopContext';

export default function ShopProvider({ notify, children }) {
  const cart = useCart(notify);
  const favorites = useFavorites(notify);
  const value = useMemo(() => ({ cart, favorites }), [cart, favorites]);
  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
}
