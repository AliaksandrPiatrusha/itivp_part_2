import { createContext, useContext } from 'react';

const noop = () => {};

export const ColorsContext = createContext({ colors: [], ready: false, apply: noop, reload: noop });

export const useColors = () => useContext(ColorsContext);
