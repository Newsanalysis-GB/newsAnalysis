import { createContext, useContext } from 'react';

export const RouteBusyContext = createContext(false);
export function useRouteBusy() {
  return useContext(RouteBusyContext);
}
