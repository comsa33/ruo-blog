/**
 * Set the theme before first paint. Anything React-driven here would flash.
 */
const themeScript = `
(function () {
  try {
    var stored = localStorage.getItem('theme');
    var theme = stored || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    document.documentElement.dataset.theme = theme;
  } catch (e) {
    document.documentElement.dataset.theme = 'light';
  }
})();
`;

/** What every document needs in <head>: the theme and the two faces. Shared by
 *  the language layout and the 404, which is a document of its own. */
export function HeadAssets() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="anonymous" />
      <link
        rel="stylesheet"
        href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
      />
      {/* Serif, for the prose of an article and the index list's excerpt.
          Weight 500 is all the emphasis needs — .prose strong carries it
          with an underline rather than by getting heavier — so no 700 is
          fetched. Google serves the face as unicode-range subsets, so a page
          pulls only the slices its own characters need. */}
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@400;500&display=swap"
      />
    </>
  );
}
