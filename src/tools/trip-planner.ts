import { z } from '../config/genkit.js';
import { ai } from '../config/genkit.js';

// ============================================================================
// Structured Output Schemas for Trip Planning
// Uses Genkit's structured generation capability for rich itinerary data
// ============================================================================

export const DayActivitySchema = z.object({
  time: z.string().describe('Time of day, e.g., "08:00 AM"'),
  activity: z.string().describe('Name of the activity or place'),
  description: z.string().describe('Detailed description of what to do'),
  location: z.string().describe('Specific location or address'),
  duration: z.string().describe('Estimated duration, e.g., "2 hours"'),
  cost: z.string().describe('Estimated cost in Naira or local currency'),
  category: z.enum(['sightseeing', 'food', 'transport', 'shopping', 'relaxation', 'culture', 'adventure']).describe('Type of activity'),
});

export const DayPlanSchema = z.object({
  day: z.number().describe('Day number of the trip'),
  date: z.string().describe('Date for this day (YYYY-MM-DD)'),
  theme: z.string().describe('Theme for the day, e.g., "Cultural Exploration"'),
  activities: z.array(DayActivitySchema).describe('List of planned activities for the day'),
  meals: z.object({
    breakfast: z.string().describe('Breakfast recommendation'),
    lunch: z.string().describe('Lunch recommendation'),
    dinner: z.string().describe('Dinner recommendation'),
  }).describe('Meal recommendations for the day'),
  accommodation: z.string().optional().describe('Hotel or lodging for the night'),
  dailyBudget: z.string().describe('Estimated total budget for this day'),
  transport: z.string().describe('Recommended transport for the day'),
  tips: z.string().describe('Local tips and cultural notes for the day'),
});

export const TripItinerarySchema = z.object({
  tripTitle: z.string().describe('Catchy title for the trip'),
  destination: z.string().describe('Main destination'),
  duration: z.string().describe('Trip duration, e.g., "5 days, 4 nights"'),
  travelDates: z.object({
    start: z.string().describe('Start date (YYYY-MM-DD)'),
    end: z.string().describe('End date (YYYY-MM-DD)'),
  }).describe('Travel date range'),
  summary: z.string().describe('Brief overview of the trip'),
  highlights: z.array(z.string()).describe('Top highlights and must-see items'),
  dailyPlans: z.array(DayPlanSchema).describe('Day-by-day itinerary'),
  flights: z.object({
    outbound: z.string().describe('Outbound flight details'),
    return: z.string().optional().describe('Return flight details'),
    estimatedCost: z.string().describe('Estimated flight cost'),
    airlines: z.array(z.string()).describe('Recommended airlines'),
  }).describe('Flight information'),
  accommodation: z.object({
    recommended: z.string().describe('Recommended hotel/lodging'),
    alternatives: z.array(z.string()).describe('Alternative accommodations'),
    estimatedCostPerNight: z.string().describe('Cost per night'),
  }).describe('Accommodation details'),
  totalEstimatedBudget: z.object({
    flights: z.string(),
    accommodation: z.string(),
    food: z.string(),
    activities: z.string(),
    transport: z.string(),
    miscellaneous: z.string(),
    total: z.string(),
  }).describe('Complete budget breakdown'),
  packingList: z.array(z.string()).describe('Recommended items to pack'),
  localCustoms: z.array(z.string()).describe('Important local customs and etiquette'),
  emergencyContacts: z.object({
    localPolice: z.string(),
    touristHelpline: z.string(),
    medicalEmergency: z.string(),
    embassy: z.string().optional(),
  }).describe('Emergency contact numbers'),
  languages: z.array(z.string()).describe('Languages spoken at destination'),
  currency: z.string().describe('Local currency information'),
  weather: z.string().describe('Expected weather and what to expect'),
  bestTimeToVisit: z.string().describe('Best time to visit the destination'),
});

export type TripItinerary = z.infer<typeof TripItinerarySchema>;
export type DayPlan = z.infer<typeof DayPlanSchema>;

// ============================================================================
// Trip Planning Tool - Uses Genkit Structured Generation
// ============================================================================

export const planTrip = ai.defineTool(
  {
    name: 'planTrip',
    description: 'Create a comprehensive, day-by-day trip itinerary with flights, hotels, activities, meals, budget, packing list, and local tips. Uses AI to generate a rich, structured travel plan. Supports destinations worldwide with special knowledge of Nigerian and African locations.',
    inputSchema: z.object({
      destination: z.string().describe('Primary destination city or country'),
      origin: z.string().optional().describe('Departure city (default: Lagos, Nigeria)'),
      startDate: z.string().describe('Trip start date in YYYY-MM-DD format'),
      endDate: z.string().describe('Trip end date in YYYY-MM-DD format'),
      travelers: z.number().default(1).describe('Number of travelers'),
      budgetLevel: z.enum(['budget', 'mid-range', 'luxury']).default('mid-range').describe('Budget preference'),
      interests: z.array(z.string()).default([]).describe('Traveler interests: e.g., ["culture", "food", "adventure", "relaxation", "history", "nature", "shopping", "nightlife"]'),
      tripType: z.enum(['solo', 'couple', 'family', 'friends', 'business']).default('solo').describe('Type of trip'),
      specialRequests: z.string().optional().describe('Any special requirements or requests'),
      language: z.string().default('en').describe('Language for the itinerary content (en, yo, ig, ha, pcm)'),
    }),
    outputSchema: z.string(),
  },
  async ({ destination, origin, startDate, endDate, travelers, budgetLevel, interests, tripType, specialRequests, language }) => {
    try {
      // Use Genkit's structured generation to create a rich itinerary
      const result = await ai.generate({
        system: `You are an expert travel planner specializing in Nigerian, African, and international destinations. 
        
Create a detailed, realistic, and culturally-aware trip itinerary. For Nigerian destinations, include:
- Local transport options (danfo, keke, Uber, Bolt, car hire)
- Authentic local food experiences (buka, local joints, fine dining)
- Cultural sites, markets, and hidden gems
- Safety tips specific to the area
- NEPA/power considerations where relevant
- Local language phrases useful for the trip

For international destinations from Nigeria:
- Include visa requirements if applicable
- Recommended airlines (Air Peace, Ethiopian, Emirates, etc.)
- Time zone differences
- Currency exchange tips

Make the itinerary practical, exciting, and personalized.`,
        prompt: `Plan a comprehensive trip with these details:
- Destination: ${destination}
- Origin: ${origin || 'Lagos, Nigeria'}
- Dates: ${startDate} to ${endDate}
- Travelers: ${travelers}
- Budget Level: ${budgetLevel}
- Interests: ${interests.join(', ') || 'general tourism'}
- Trip Type: ${tripType}
- Special Requests: ${specialRequests || 'None'}
- Response Language: ${language}

Generate a complete, structured itinerary with all details.`,
        output: {
          schema: TripItinerarySchema,
        },
      });

      const itinerary = result.output as TripItinerary;

      // Format the structured itinerary into a rich text response
      // The formatting adapts based on the language
      return formatItineraryToText(itinerary, language);
    } catch (error) {
      console.error('Trip planning error:', error);
      return `I apologize, but I encountered an error while planning your trip to ${destination}. Please try again with different dates or destination.`;
    }
  }
);

// ============================================================================
// Supporting Tools
// ============================================================================

export const getAttractions = ai.defineTool(
  {
    name: 'getAttractions',
    description: 'Get top attractions and points of interest for a destination.',
    inputSchema: z.object({
      destination: z.string().describe('City or location name'),
      category: z.enum(['all', 'culture', 'nature', 'food', 'adventure', 'shopping', 'nightlife']).default('all'),
      limit: z.number().default(10).describe('Number of attractions to return'),
    }),
    outputSchema: z.string(),
  },
  async ({ destination, category, limit }) => {
    const result = await ai.generate({
      prompt: `List the top ${limit} ${category !== 'all' ? category + ' ' : ''}attractions in ${destination}. 
      For each attraction, provide: name, brief description, why it is worth visiting, best time to visit, and estimated entry cost.
      Format as a numbered list.`,
    });
    return result.text;
  }
);

export const getLocalTransport = ai.defineTool(
  {
    name: 'getLocalTransport',
    description: 'Get local transportation options for a destination.',
    inputSchema: z.object({
      destination: z.string().describe('City or location'),
      fromLocation: z.string().optional().describe('Starting point within the city'),
      toLocation: z.string().optional().describe('Destination within the city'),
    }),
    outputSchema: z.string(),
  },
  async ({ destination, fromLocation, toLocation }) => {
    const routeInfo = fromLocation && toLocation ? ` from ${fromLocation} to ${toLocation}` : '';
    const result = await ai.generate({
      prompt: `Describe all local transportation options in ${destination}${routeInfo}. Include:
1. Public transport (buses, trains, tricycles, etc.)
2. Ride-hailing apps available
3. Car rental options
4. Walking/biking feasibility
5. Estimated costs for each option
6. Safety tips for transport in ${destination}`,
    });
    return result.text;
  }
);

export const estimateBudget = ai.defineTool(
  {
    name: 'estimateBudget',
    description: 'Estimate total trip budget based on destination, duration, and preferences.',
    inputSchema: z.object({
      destination: z.string().describe('Destination city/country'),
      durationDays: z.number().describe('Number of days'),
      travelers: z.number().default(1),
      budgetLevel: z.enum(['budget', 'mid-range', 'luxury']).default('mid-range'),
      includeFlights: z.boolean().default(true),
      origin: z.string().optional().describe('Departure city for flight cost estimation'),
    }),
    outputSchema: z.string(),
  },
  async ({ destination, durationDays, travelers, budgetLevel, includeFlights, origin }) => {
    const result = await ai.generate({
      prompt: `Create a detailed budget estimate for a ${durationDays}-day trip to ${destination} for ${travelers} traveler(s) at ${budgetLevel} level.
${includeFlights ? `Include flights from ${origin || 'Lagos, Nigeria'}.` : 'Exclude flights.'}

Break down costs by:
- Flights (if applicable)
- Accommodation (per night and total)
- Food (per day and total)
- Local transport
- Activities and entrance fees
- Shopping/miscellaneous
- Emergency fund

Provide realistic estimates in Nigerian Naira (₦) with USD equivalents. Include money-saving tips.`,
    });
    return result.text;
  }
);

// ============================================================================
// Helper: Format structured itinerary to rich text
// ============================================================================

function formatItineraryToText(itinerary: TripItinerary, language: string): string {
  // Language-specific headers
  const headers: Record<string, { title: string; day: string; activities: string; meals: string; budget: string; tips: string; highlights: string; flights: string; accommodation: string; totalBudget: string; packing: string; customs: string; emergency: string }> = {
    yo: {
      title: 'Ẹ̀rọ Ìrìnàjò',
      day: 'Ọjọ́',
      activities: 'Iṣẹ́',
      meals: 'Oúnjẹ',
      budget: 'Owó',
      tips: 'Ìmọ̀ràn',
      highlights: 'Ohun Pàtàkì',
      flights: 'Ìfò',
      accommodation: 'Ibùsọ̀',
      totalBudget: 'Owó Gbogbo',
      packing: 'Ohun Tó Yẹ Kí O Mú',
      customs: 'Àṣà Ibẹ̀',
      emergency: 'Nọ́mbà Ìrànlọ́wọ́',
    },
    ig: {
      title: 'Atụmatụ Ụzọ',
      day: 'Ụbọchị',
      activities: 'Ihe Omume',
      meals: 'Nri',
      budget: 'Ego',
      tips: 'Ndụmọdụ',
      highlights: 'Ihe Dị Mkpa',
      flights: 'Ugbu Elu',
      accommodation: 'Ebe Ị Nọ',
      totalBudget: 'Ego Niile',
      packing: 'Ihe Ị Kwesịghị ịBubata',
      customs: 'Omenala ebe Ahụ',
      emergency: 'Nọmba Ọnwụnwa',
    },
    en: {
      title: 'TRIP ITINERARY',
      day: 'DAY',
      activities: 'Activities',
      meals: 'Meals',
      budget: 'Budget',
      tips: 'Tips',
      highlights: 'Highlights',
      flights: 'Flights',
      accommodation: 'Accommodation',
      totalBudget: 'Total Budget',
      packing: 'Packing List',
      customs: 'Local Customs',
      emergency: 'Emergency Contacts',
    },
    ha: {
      title: 'SHIRIN TAFIYA',
      day: 'RANA',
      activities: 'Ayyuka',
      meals: 'Abinci',
      budget: 'Kudin',
      tips: 'Tushen',
      highlights: 'Muhimman Abubuwa',
      flights: 'Jiragen Sama',
      accommodation: 'Mazauni',
      totalBudget: 'Jimlar Kudin',
      packing: 'Jerin Kaya',
      customs: 'Aladun Gargajiya',
      emergency: 'Lambar Taimako',
    },
    pcm: {
      title: 'TRIP PLAN',
      day: 'DAY',
      activities: 'Wetin You Go Do',
      meals: 'Chop Chop',
      budget: 'Money Matter',
      tips: 'Better Advice',
      highlights: 'Beta Beta Things',
      flights: 'Plane',
      accommodation: 'Where You Go Sleep',
      totalBudget: 'All The Money',
      packing: 'Wetin You Go Carry',
      customs: 'How Dem Dey Do For There',
      emergency: 'Number To Call If Wahala Happen',
    },
  };

  const h = headers[language] || headers.en;

  let text = `✈️ ${h.title}: ${itinerary.tripTitle}\n`;
  text += `📍 ${itinerary.destination} | ${itinerary.duration}\n`;
  text += `📅 ${itinerary.travelDates.start} to ${itinerary.travelDates.end}\n`;
  text += `🌤️ ${itinerary.weather}\n\n`;
  text += `📝 ${itinerary.summary}\n\n`;

  // Highlights
  text += `⭐ ${h.highlights}:\n`;
  itinerary.highlights.forEach((highlight) => {
    text += `  • ${highlight}\n`;
  });
  text += '\n';

  // Flights
  text += `✈️ ${h.flights}:\n`;
  text += `  🛫 Outbound: ${itinerary.flights.outbound}\n`;
  if (itinerary.flights.return) {
    text += `  🛬 Return: ${itinerary.flights.return}\n`;
  }
  text += `  💰 Estimated: ${itinerary.flights.estimatedCost}\n`;
  text += `  🏢 Airlines: ${itinerary.flights.airlines.join(', ')}\n\n`;

  // Accommodation
  text += `🏨 ${h.accommodation}:\n`;
  text += `  ⭐ Recommended: ${itinerary.accommodation.recommended}\n`;
  text += `  🏠 Alternatives: ${itinerary.accommodation.alternatives.join(', ')}\n`;
  text += `  💰 ${itinerary.accommodation.estimatedCostPerNight}/night\n\n`;

  // Day-by-day
  text += `📆 ${h.day}-BY-${h.day} PLAN:\n`;
  text += `${'='.repeat(50)}\n\n`;

  itinerary.dailyPlans.forEach((day) => {
    text += `📅 ${h.day} ${day.day}: ${day.theme} (${day.date})\n`;
    text += `💰 ${h.budget}: ${day.dailyBudget}\n`;
    text += `🚌 Transport: ${day.transport}\n`;
    if (day.accommodation) {
      text += `🏨 Sleep: ${day.accommodation}\n`;
    }
    text += '\n';

    // Activities
    text += `  🎯 ${h.activities}:\n`;
    day.activities.forEach((act) => {
      text += `    🕐 ${act.time} | ${act.activity} (${act.duration})\n`;
      text += `       📍 ${act.location}\n`;
      text += `       📝 ${act.description}\n`;
      text += `       💰 ${act.cost}\n`;
      text += `       🏷️ ${act.category}\n\n`;
    });

    // Meals
    text += `  🍽️ ${h.meals}:\n`;
    text += `    🌅 Breakfast: ${day.meals.breakfast}\n`;
    text += `    🌞 Lunch: ${day.meals.lunch}\n`;
    text += `    🌙 Dinner: ${day.meals.dinner}\n\n`;

    // Tips
    text += `  💡 ${h.tips}: ${day.tips}\n`;
    text += `${'-'.repeat(50)}\n\n`;
  });

  // Total Budget
  text += `💰 ${h.totalBudget}:\n`;
  text += `  ✈️ Flights: ${itinerary.totalEstimatedBudget.flights}\n`;
  text += `  🏨 Accommodation: ${itinerary.totalEstimatedBudget.accommodation}\n`;
  text += `  🍽️ Food: ${itinerary.totalEstimatedBudget.food}\n`;
  text += `  🎯 Activities: ${itinerary.totalEstimatedBudget.activities}\n`;
  text += `  🚌 Transport: ${itinerary.totalEstimatedBudget.transport}\n`;
  text += `  🎒 Miscellaneous: ${itinerary.totalEstimatedBudget.miscellaneous}\n`;
  text += `  💵 TOTAL: ${itinerary.totalEstimatedBudget.total}\n\n`;

  // Packing List
  text += `🎒 ${h.packing}:\n`;
  itinerary.packingList.forEach((item) => {
    text += `  ☐ ${item}\n`;
  });
  text += '\n';

  // Local Customs
  text += `🙏 ${h.customs}:\n`;
  itinerary.localCustoms.forEach((custom) => {
    text += `  • ${custom}\n`;
  });
  text += '\n';

  // Emergency Contacts
  text += `🆘 ${h.emergency}:\n`;
  text += `  🚔 Police: ${itinerary.emergencyContacts.localPolice}\n`;
  text += `  🏥 Medical: ${itinerary.emergencyContacts.medicalEmergency}\n`;
  text += `  ℹ️ Tourist: ${itinerary.emergencyContacts.touristHelpline}\n`;
  if (itinerary.emergencyContacts.embassy) {
    text += `  🏛️ Embassy: ${itinerary.emergencyContacts.embassy}\n`;
  }
  text += '\n';

  // Extra info
  text += `💱 ${itinerary.currency}\n`;
  text += `🗣️ Languages: ${itinerary.languages.join(', ')}\n`;
  text += `🌟 ${itinerary.bestTimeToVisit}\n`;

  return text;
}
