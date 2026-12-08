/*
 * Thème clair / sombre (#73). Sombre par défaut : <html> est rendu avec la classe `dark`, et
 * THEME_INIT_SCRIPT l'enlève avant le premier affichage si le visiteur a choisi le clair.
 * Le choix est gardé dans le navigateur (localStorage), sans cookie : les pages restent statiques.
 * Module sans "use client" : le layout racine (serveur) lit ces constantes.
 */

export const THEME_STORAGE_KEY = "pipette-theme";

/** Exécuté dans <head>, avant le rendu : pas de flash du mauvais thème. */
export const THEME_INIT_SCRIPT = `try{if(localStorage.getItem("${THEME_STORAGE_KEY}")==="light")document.documentElement.classList.remove("dark")}catch(e){}`;
