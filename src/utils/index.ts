/** Ścieżki publiczne z małej litery (SPA + hosting statyczny). */
const LOWERCASE_PATHS: Record<string, string> = {
  Login: 'login',
};

export function createPageUrl(pageName: string) {
  const segment = LOWERCASE_PATHS[pageName] ?? pageName.replace(/ /g, '-');
  return `/${segment}`;
}