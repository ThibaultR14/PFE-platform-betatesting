import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Assemble des classes Tailwind ; en cas de conflit (`px-2` puis `px-4`), la dernière gagne. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
