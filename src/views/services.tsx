import type { IAppServices } from "@common/services";
import { type ComponentChildren, createContext } from "preact";
import { useContext } from "preact/hooks";

const ServicesContext = createContext<IAppServices | null>(null);

export function ServicesProvider({
  services,
  children,
}: {
  services: IAppServices;
  children: ComponentChildren;
}) {
  return <ServicesContext.Provider value={services}>{children}</ServicesContext.Provider>;
}

export function useServices(): IAppServices {
  const services = useContext(ServicesContext);
  if (!services) throw new Error("ServicesProvider is required");
  return services;
}
