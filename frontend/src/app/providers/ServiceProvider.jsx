import { createContext, useContext, useMemo } from 'react';
import { createServiceContainer } from '../../services/ServiceContainer.js';

const ServiceContext = createContext(null);

/** A szolgáltatás-konténert Contexten keresztül teszi elérhetővé a UI számára. */
export function ServiceProvider({ container, children }) {
  const value = useMemo(() => container ?? createServiceContainer(), [container]);
  return <ServiceContext.Provider value={value}>{children}</ServiceContext.Provider>;
}

export function useServices() {
  const services = useContext(ServiceContext);
  if (!services) throw new Error('useServices csak ServiceProvider-en belül használható.');
  return services;
}
