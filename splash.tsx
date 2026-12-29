import { renderToStaticMarkup } from 'react-dom/server';
import type { Plugin } from 'vite';
import { launchImage, launchMedia, launchScreens } from './launch-screens.ts';
import { Wordmark } from './src/ui/art.tsx';

/**
 * iOS draws the launch image over the whole screen, but the app may start below the clock. Both end
 * at the bottom of the screen, so measure the middle from there and the wordmark doesn't jump.
 */
const LINE_UP = `if(navigator.standalone&&innerHeight>innerWidth)document.getElementById('splash').style.top=innerHeight-screen.height+'px'`;

/** Puts the splash and the launch image links in the page. */
export function splash(): Plugin[] {
  return [
    {
      name: 'lowdown-splash',
      transformIndexHtml: {
        order: 'pre',
        handler: () => [
          ...launchScreens.map((screen) => ({
            tag: 'link',
            attrs: { rel: 'apple-touch-startup-image', media: launchMedia(screen), href: `/${launchImage(screen)}` },
            injectTo: 'head' as const,
          })),
          {
            tag: 'div',
            attrs: { id: 'splash' },
            children: renderToStaticMarkup(<Wordmark on="green" />),
            injectTo: 'body-prepend',
          },
          { tag: 'script', children: LINE_UP, injectTo: 'body' },
        ],
      },
    },
    {
      // The first paint needs only the page itself, so nothing white shows while styles load.
      name: 'lowdown-inline-styles',
      apply: 'build',
      transformIndexHtml: {
        order: 'post',
        handler: (html, { bundle }) => {
          const link = /<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/;
          const href = link.exec(html)?.[1];
          const name = href && Object.keys(bundle ?? {}).find((file) => file.endsWith('.css') && href.endsWith(file));
          const css = name ? bundle![name] : undefined;
          if (!href || css?.type !== 'asset') throw new Error('No style sheet to put in the page');
          delete bundle![name!];
          const folder = href.slice(0, href.lastIndexOf('/') + 1);
          // Relative addresses were relative to the style sheet. Now they are relative to the page.
          const text = String(css.source).replace(/url\((['"]?)\.\//g, (_, quote: string) => `url(${quote}${folder}`);
          return html.replace(link, () => `<style>${text}</style>`);
        },
      },
    },
  ];
}
