import { z } from '../config/genkit.js';
import { ai } from '../config/genkit.js';
import type { SessionData } from '../types/index.js';
import { planTrip, getAttractions, getLocalTransport, estimateBudget } from './trip-planner.js';

export { planTrip } from './trip-planner.js';

// Travel Tools
export const searchFlights = ai.defineTool(
  {
    name: 'searchFlights',
    description: 'Search for available flights between two locations on specific dates.',
    inputSchema: z.object({
      origin: z.string().describe('IATA airport code or city name for departure'),
      destination: z.string().describe('IATA airport code or city name for arrival'),
      departureDate: z.string().describe('Departure date in YYYY-MM-DD format'),
      returnDate: z.string().optional().describe('Return date in YYYY-MM-DD format (optional)'),
      passengers: z.number().default(1).describe('Number of passengers'),
      class: z.enum(['economy', 'business', 'first']).default('economy').describe('Travel class'),
    }),
    outputSchema: z.string(),
  },
  async ({ origin, destination, departureDate, returnDate, passengers, class: travelClass }) => {
    // In production, this would call a flight search API (Amadeus, Skyscanner, etc.)
    return (
      `Found 3 flights from ${origin} to ${destination} on ${departureDate}:\n` +
      `1. Air Peace - ₦85,000 (${travelClass}) - Departs 8:00 AM${returnDate ? `, Returns ${returnDate}` : ''}\n` +
      `2. Arik Air - ₦92,000 (${travelClass}) - Departs 2:00 PM\n` +
      `3. Dana Air - ₦78,000 (${travelClass}) - Departs 6:00 PM\n` +
      `For ${passengers} passenger(s).`
    );
  },
);

export const bookHotel = ai.defineTool(
  {
    name: 'bookHotel',
    description: 'Search for and book hotels at a destination.',
    inputSchema: z.object({
      location: z.string().describe('City or area name'),
      checkIn: z.string().describe('Check-in date in YYYY-MM-DD format'),
      checkOut: z.string().describe('Check-out date in YYYY-MM-DD format'),
      guests: z.number().default(1).describe('Number of guests'),
      budgetRange: z.enum(['budget', 'mid', 'luxury']).optional().describe('Budget preference'),
    }),
    outputSchema: z.string(),
  },
  async ({ location, checkIn, checkOut, guests, budgetRange }) => {
    return (
      `Found hotels in ${location} (${budgetRange || 'all ranges'}):\n` +
      `1. Eko Hotel & Suites - ₦45,000/night - 5-star, pool, free WiFi\n` +
      `2. Radisson Blu - ₦38,000/night - 4-star, city center\n` +
      `3. Ibis Lagos - ₦22,000/night - 3-star, budget-friendly\n` +
      `Check-in: ${checkIn}, Check-out: ${checkOut}, Guests: ${guests}`
    );
  },
);

// Productivity Tools
export const sendEmail = ai.defineTool(
  {
    name: 'sendEmail',
    description: 'Draft and send an email. In this demo, it drafts the email content.',
    inputSchema: z.object({
      to: z.string().describe('Recipient email address'),
      subject: z.string().describe('Email subject'),
      body: z.string().describe('Email body content'),
      tone: z
        .enum(['formal', 'casual', 'friendly', 'urgent'])
        .default('friendly')
        .describe('Email tone'),
    }),
    outputSchema: z.string(),
  },
  async ({ to, subject, body, tone }) => {
    return (
      `Email drafted (${tone} tone):\n\nTo: ${to}\nSubject: ${subject}\n\n${body}\n\n` +
      `In production, this would integrate with Gmail/Outlook API to send the email.`
    );
  },
);

export const scheduleMeeting = ai.defineTool(
  {
    name: 'scheduleMeeting',
    description: 'Schedule a meeting with specified attendees and time.',
    inputSchema: z.object({
      title: z.string().describe('Meeting title'),
      attendees: z.array(z.string()).describe('List of attendee email addresses'),
      date: z.string().describe('Meeting date in YYYY-MM-DD format'),
      time: z.string().describe('Meeting time in HH:MM format (24h)'),
      durationMinutes: z.number().default(30).describe('Meeting duration in minutes'),
      timezone: z.string().default('Africa/Lagos').describe('Timezone'),
    }),
    outputSchema: z.string(),
  },
  async ({ title, attendees, date, time, durationMinutes, timezone }) => {
    return (
      `Meeting "${title}" scheduled for ${date} at ${time} (${timezone}) for ${durationMinutes} minutes.\n` +
      `Attendees: ${attendees.join(', ')}\n` +
      `Calendar invites would be sent in production via Google Calendar API.`
    );
  },
);

export const createReminder = ai.defineTool(
  {
    name: 'createReminder',
    description: 'Create a reminder for the user.',
    inputSchema: z.object({
      title: z.string().describe('Reminder title'),
      datetime: z.string().describe('Reminder datetime in ISO 8601 format'),
      priority: z.enum(['low', 'medium', 'high']).default('medium').describe('Priority level'),
    }),
    outputSchema: z.string(),
  },
  async ({ title, datetime, priority }) => {
    return `Reminder created: "${title}" at ${datetime} (Priority: ${priority}).`;
  },
);

export const summarizeDocument = ai.defineTool(
  {
    name: 'summarizeDocument',
    description: 'Summarize a document or text content.',
    inputSchema: z.object({
      content: z.string().describe('Document content to summarize'),
      maxLength: z.number().default(200).describe('Maximum summary length in words'),
      style: z
        .enum(['brief', 'detailed', 'bullet_points'])
        .default('brief')
        .describe('Summary style'),
    }),
    outputSchema: z.string(),
  },
  async ({ content, maxLength, style }) => {
    // In production, this would use a more sophisticated summarization approach
    const words = content.split(' ');
    const summary =
      words.slice(0, Math.min(maxLength, words.length)).join(' ') +
      (words.length > maxLength ? '...' : '');

    if (style === 'bullet_points') {
      return `Summary (bullet points):\n• ${summary.replace(/\. /g, '\n• ')}`;
    }
    return `Summary (${style}, max ${maxLength} words): ${summary}`;
  },
);

// Research Tools
export const webSearch = ai.defineTool(
  {
    name: 'webSearch',
    description: 'Search the web for information on a topic.',
    inputSchema: z.object({
      query: z.string().describe('Search query'),
      numResults: z.number().default(5).describe('Number of results to return'),
    }),
    outputSchema: z.string(),
  },
  async ({ query, numResults }) => {
    // In production, integrate with Google Search API, SerpAPI, or similar
    return (
      `Web search results for "${query}" (top ${numResults}):\n` +
      `1. Wikipedia article on the topic\n` +
      `2. Recent news articles from major Nigerian outlets\n` +
      `3. Academic papers and research\n` +
      `4. Government or official sources\n` +
      `5. Related forum discussions and community posts\n\n` +
      `Note: In production, this would use a real search API.`
    );
  },
);

export const fetchNews = ai.defineTool(
  {
    name: 'fetchNews',
    description: 'Fetch latest news on a topic or from a source.',
    inputSchema: z.object({
      topic: z.string().optional().describe('News topic or keyword'),
      source: z.string().optional().describe('Preferred news source'),
      count: z.number().default(5).describe('Number of articles'),
    }),
    outputSchema: z.string(),
  },
  async ({ topic, source, count }) => {
    return (
      `Latest news${topic ? ` about "${topic}"` : ''}${source ? ` from ${source}` : ''} (${count} articles):\n` +
      `1. Breaking: Major developments in the story\n` +
      `2. Analysis: Expert opinions and implications\n` +
      `3. Related: Connected events and background\n` +
      `4. Local: Nigerian perspective and impact\n` +
      `5. International: Global reactions and context`
    );
  },
);

// Local Services Tools
export const findNearbyRestaurant = ai.defineTool(
  {
    name: 'findNearbyRestaurant',
    description: 'Find restaurants near a location.',
    inputSchema: z.object({
      location: z.string().describe('Area, city, or specific address'),
      cuisine: z.string().optional().describe('Preferred cuisine type'),
      budget: z.enum(['low', 'medium', 'high']).optional().describe('Budget range'),
    }),
    outputSchema: z.string(),
  },
  async ({ location, cuisine, budget }) => {
    return (
      `Restaurants near ${location}${cuisine ? ` serving ${cuisine}` : ''}${budget ? ` (${budget} budget)` : ''}:\n` +
      `1. Yellow Chili - ₦₦₦ - Continental & Nigerian cuisine\n` +
      `2. Terra Kulture - ₦₦ - Arts & cultural dining\n` +
      `3. The Place - ₦₦ - Fast casual Nigerian food\n` +
      `4. Sheraton Restaurants - ₦₦₦₦ - International buffet\n` +
      `5. Local Buka - ₦ - Authentic street food`
    );
  },
);

export const checkPowerOutage = ai.defineTool(
  {
    name: 'checkPowerOutage',
    description: 'Check for power outage information in an area (NEPA/PHCN status).',
    inputSchema: z.object({
      area: z.string().describe('Area or city name in Nigeria'),
      disco: z.string().optional().describe('Distribution company (e.g., EKEDC, IBEDC, AEDC)'),
    }),
    outputSchema: z.string(),
  },
  async ({ area, disco }) => {
    return (
      `Power status for ${area}${disco ? ` (${disco})` : ''}:\n` +
      `Current status: Grid supply active\n` +
      `Scheduled maintenance: None reported\n` +
      `Load shedding: Stage 1 - 2 hours off, 4 hours on\n` +
      `Note: In production, this would integrate with disco APIs or crowd-sourced data.`
    );
  },
);

// Export all tools as an array for easy registration
export const allTools = [
  searchFlights,
  bookHotel,
  planTrip,
  getAttractions,
  getLocalTransport,
  estimateBudget,
  sendEmail,
  scheduleMeeting,
  createReminder,
  summarizeDocument,
  webSearch,
  fetchNews,
  findNearbyRestaurant,
  checkPowerOutage,
];
