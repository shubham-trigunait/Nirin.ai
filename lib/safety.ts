/** First line of defence, applied with or without AI. The AI check in classify.ts is the second. */
const ADULT = /(?<![\w])(porn\w*|xxx|nsfw|onlyfans|nudes?|nudity|naked|sex|sexy|sexiest|sexual\w*|erotic\w*|hentai|milf|escorts?|strippers?|hookups?|fetish\w*|lingerie|camgirls?|betting tips|casino bonus|18\+)(?![\w])/i;
export const looksAdult = (...text: string[]) => ADULT.test(text.join(' '));
