/** The shortest phones, such as 375 x 667, either way round. The same line as the media query in styles.css. */
export const isSmall = (): boolean => Math.max(window.innerWidth, window.innerHeight) <= 700;
