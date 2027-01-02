/**
 * One search for YouTube Shorts per topic, besides those in defaults.ts. Worded to find explanations rather than clips.
 * YouTube allows 100 searches a day for the whole app. Each runs once a day (see due() in run.ts), and explore.ts needs two per topic, so keep these together under 38.
 */
export const SHORTS: Record<string, string> = {
  Consulting: 'consulting case interview framework explained', Marketing: 'marketing strategy example explained', 'Venture capital': 'venture capital explained for founders',
  Finance: 'corporate finance concept explained', 'Personal finance': 'personal finance basics explained', 'Sports management': 'sports business explained sponsorship media rights',
  Technology: 'how technology works explained engineering', 'Software engineering': 'software engineering system design explained', 'Data and analytics': 'data analytics sql tips',
  Design: 'ux design tips explained', Sales: 'sales techniques discovery call tips', Leadership: 'leadership lesson for managers', 'Human resources': 'hr hiring tips explained',
  Operations: 'lean operations supply chain explained', Economics: 'economics concept explained', 'Retail and e-commerce': 'ecommerce retail strategy explained',
  'Healthcare industry': 'healthcare business digital health explained', 'Climate and energy': 'renewable energy grid explained', 'Real estate': 'real estate market explained',
  Psychology: 'psychology of decision making explained', Science: 'science explained physics biology', Productivity: 'productivity method deep work tips', 'Markets and trading': 'how the stock market works explained',
  'Ports and shipping': 'how container ships work', 'Business and startups': 'business model explained company', AI: 'how to use ai at work tutorial', 'Product management': 'product manager framework explained',
};
