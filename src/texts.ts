// Commit Pet's words in five languages. The bar's own fonts have no accents: these texts are plain ASCII.
// Front texts must fit 54 pixels without scrolling: the tests check every one.

export const LANGS = ["en", "fr", "es", "de", "it"] as const;
export type Lang = (typeof LANGS)[number];

const T: Record<string, [string, string, string, string, string]> = {
  // moods and acts (front, small font)
  happy: ["Happy!", "Content !", "Feliz!", "Froh!", "Felice!"],
  ok: ["Fine", "Ca va", "Bien", "Gut", "Bene"],
  hungry: ["Hungry", "J'ai faim", "Hambre", "Hunger", "Fame"],
  sad: ["Sad", "Triste", "Triste", "Traurig", "Triste"],
  asleep: ["Zzz...", "Zzz...", "Zzz...", "Zzz...", "Zzz..."],
  sick: ["Sick", "Malade", "Enfermo", "Krank", "Malato"],
  fainted: ["K.O.", "K.O.", "K.O.", "K.O.", "K.O."],
  egg: ["Egg", "Oeuf", "Huevo", "Ei", "Uovo"],
  eat: ["Yum!", "Miam !", "Nam!", "Mampf!", "Gnam!"],
  dance: ["New star!", "Etoile !", "Estrella!", "Stern!", "Stella!"],
  pat: ["Purr...", "Ronron", "Rrrr...", "Schnurr", "Fusa..."],
  revive: ["I'm back!", "Revenu !", "Volvi!", "Wieder da!", "Tornato!"],
  // front, second line (tiny)
  loading: ["loading", "chargement", "cargando", "laedt", "carico"],
  offline: ["offline", "hors ligne", "sin red", "offline", "offline"],
  limit: ["GitHub limit", "limite GitHub", "limite GitHub", "GitHub-Limit", "limite GitHub"],
  notfound: ["not found", "introuvable", "no existe", "nicht da", "non trovato"],
  demo: ["demo", "demo", "demo", "Demo", "demo"],
  // stages
  s_egg: ["Egg", "Oeuf", "Huevo", "Ei", "Uovo"],
  s_baby: ["Baby", "Bebe", "Bebe", "Baby", "Cucciolo"],
  s_kid: ["Kid", "Petit", "Nino", "Kind", "Piccolo"],
  s_teen: ["Teen", "Ado", "Joven", "Teen", "Ragazzo"],
  s_adult: ["Adult", "Adulte", "Adulto", "Erwachsen", "Adulto"],
  s_legend: ["Legend", "Legende", "Leyenda", "Legende", "Leggenda"],
  // back
  food: ["Food", "Ventre", "Comida", "Essen", "Cibo"],
  joy: ["Joy", "Joie", "Alegria", "Freude", "Gioia"],
  energy: ["Energy", "Energie", "Energia", "Energie", "Energia"],
  commits: ["commits", "commits", "commits", "Commits", "commit"],
  follower: ["follower", "abonne", "seguidor", "Follower", "follower"],
  followers: ["followers", "abonnes", "seguidores", "Follower", "follower"],
  streak: ["{n}-day streak", "serie {n} j", "racha {n} d", "Serie {n} T", "serie {n} g"],
  star: ["star", "etoile", "estrella", "Stern", "stella"],
  stars: ["stars", "etoiles", "estrellas", "Sterne", "stelle"],
  ate_today: ["Eaten today", "Mange aujourd'hui", "Comido hoy", "Heute gefressen", "Mangiato oggi"],
  nothing: ["Nothing yet: waiting for a commit", "Rien encore : j'attends un commit", "Nada aun: espero un commit", "Noch nichts: warte auf Commit", "Ancora niente: aspetto un commit"],
  last_commit: ["last commit", "dern. commit", "ultimo commit", "letzter Commit", "ultimo commit"],
  ago_m: ["{n} min ago", "il y a {n} min", "hace {n} min", "vor {n} Min", "{n} min fa"],
  ago_h: ["{n} h ago", "il y a {n} h", "hace {n} h", "vor {n} Std", "{n} h fa"],
  ago_d: ["{n} d ago", "il y a {n} j", "hace {n} d", "vor {n} T", "{n} g fa"],
  forgotten: ["Issue waiting {n} d", "Issue en attente {n} j", "Issue espera {n} d", "Issue wartet {n} T", "Issue in attesa {n} g"],
  hint: ["OK: pat  START: refresh", "OK: caresser  START: actualiser", "OK: mimar  START: actualizar", "OK: streicheln  START: neu laden", "OK: coccola  START: aggiorna"],
  limit_long: ["GitHub limit reached: I wait a bit", "Limite GitHub atteinte : j'attends", "Limite de GitHub: espero un poco", "GitHub-Limit erreicht: ich warte", "Limite GitHub: aspetto un po'"],
  offline_long: ["Offline: showing the last news", "Hors ligne : dernieres nouvelles", "Sin red: ultimas noticias", "Offline: letzte Neuigkeiten", "Offline: ultime notizie"],
  notfound_long: ["Not on GitHub (private? add a key)", "Introuvable sur GitHub (prive ? cle)", "No encontrado (privado? clave)", "Nicht gefunden (privat? Schluessel)", "Non trovato (privato? chiave)"],
  demo_long: ["Demo pet: choose a user or repo", "Demo : choisis un pseudo ou un depot", "Demo: elige usuario o repo", "Demo: Nutzer oder Repo einstellen", "Demo: scegli utente o repo"],
};

export function tr(key: string, lang: Lang): string {
  const row = T[key];
  if (!row) return key;
  return row[LANGS.indexOf(lang)] || row[0];
}
export function trn(key: string, lang: Lang, n: number): string {
  return tr(key, lang).replace("{n}", String(n));
}
export const TEXT_KEYS = () => Object.keys(T);
