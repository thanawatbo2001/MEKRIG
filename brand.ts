import { version } from "./package.json";

// Keep the public brand separate from project formats and existing storage keys.
export const brand = "MEKRIG";
export const formatRelease = (value: string) =>
  "v" + value.replace(/-beta$/, " Beta");
export const release = formatRelease(version);
