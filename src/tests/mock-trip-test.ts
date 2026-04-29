import { z } from 'zod';

// Mock test to validate trip planning flow logic without hitting Gemini API
// Run with: npx tsx src/tests/mock-trip-test.ts

const IntentSchema = z.object({
  intent: z.enum(['trip_planning', 'general_question', 'productivity', 'local_service', 'other']),
  confidence: z.number().min(0).max(1),
  extractedParams: z
    .object({
      destination: z.string().optional(),
      origin: z.string().optional(),
      startDate: z.string().optional(),
      endDate: z.string().optional(),
      durationDays: z.number().optional(),
      travelers: z.number().optional(),
      budgetLevel: z.enum(['budget', 'mid-range', 'luxury']).optional(),
      interests: z.array(z.string()).optional(),
      tripType: z.enum(['solo', 'couple', 'family', 'friends', 'business']).optional(),
      specialRequests: z.string().optional(),
      missingInfo: z.array(z.string()).optional(),
    })
    .optional(),
});

function buildMissingInfoQuestion(missing: string[], language: string): string {
  const templates: Record<string, Record<string, string>> = {
    en: {
      destination: 'Where would you like to travel to?',
      dates: 'What dates are you planning to travel? (start and end date)',
      travelers: 'How many people will be traveling?',
      budget: 'What is your budget level? (budget, mid-range, or luxury)',
    },
    yo: {
      destination: 'Ibo ni o fẹ́ lọ?',
      dates: 'Àwọn ọjọ́ wo ni o fẹ́ rìn? (ọjọ́ bíbẹ̀rẹ̀ àti ọjọ́ ìparí)',
      travelers: 'Ìwọ̀n ènìyàn wo ni yóò lọ?',
      budget: 'Iye owó wo ni o ní? (kíkéré, àárín, tàbí òkè)',
    },
    ig: {
      destination: 'Kedu ebe ị chọrọ ịga?',
      dates: 'Kedu ụbọchị ị chọrọ ịga? (ụbọchị mbido na ụbọchị njedebe)',
      travelers: 'Mmadụ ole ka ị na-aga?',
      budget: 'Kedu ụdị akụ ị nwere? (ntakịrị, etiti, ma ọ bụ elu)',
    },
  };

  const t = templates[language] || templates.en;
  const questions = missing.map((m) => t[m] || t.dates).filter(Boolean);

  if (language === 'yo') {
    return (
      'Jọ̀wọ́, mo nílò àlàyé díẹ̀ síi láti lè ṣàlàyé ìrìnàjò rẹ dáadáa:\n' +
      questions.map((q, i) => `${i + 1}. ${q}`).join('\n')
    );
  }
  if (language === 'ig') {
    return (
      'Biko, achọrọ m ụfọdụ ozi ndị ọzọ iji nwee ike ịmepụta atụmatụ ụzọ gị nke ọma:\n' +
      questions.map((q, i) => `${i + 1}. ${q}`).join('\n')
    );
  }
  return (
    'I need a bit more information to plan your trip perfectly:\n' +
    questions.map((q, i) => `${i + 1}. ${q}`).join('\n')
  );
}

// Simulate the trip planning decision logic
function simulateTripPlanningFlow(
  userText: string,
  language: string,
  mockIntent: { intent: string; extractedParams?: any },
): { text: string; status: string } {
  if (mockIntent.intent === 'trip_planning' && mockIntent.extractedParams) {
    const params = mockIntent.extractedParams;
    const missing: string[] = [];
    if (!params.destination) missing.push('destination');
    if (!params.startDate || !params.endDate) missing.push('dates');
    if (!params.travelers) missing.push('travelers');
    if (!params.budgetLevel) missing.push('budget');

    if (missing.length > 0) {
      return {
        text: buildMissingInfoQuestion(missing, language),
        status: 'awaiting_input',
      };
    }

    // Simulate successful trip planning
    return {
      text: `[TRIP_PLANNED] Destination: ${params.destination}, Dates: ${params.startDate} to ${params.endDate}, Travelers: ${params.travelers}, Budget: ${params.budgetLevel}`,
      status: 'completed',
    };
  }

  return {
    text: `General response to: ${userText}`,
    status: 'completed',
  };
}

// Test cases
const tests = [
  {
    name: 'English - Full trip request',
    input: {
      text: 'Plan a 3-day trip to Ibadan for 2 people starting 2025-05-01. Budget is mid-range.',
      language: 'en',
      mockIntent: {
        intent: 'trip_planning',
        extractedParams: {
          destination: 'Ibadan',
          origin: 'Lagos',
          startDate: '2025-05-01',
          endDate: '2025-05-03',
          travelers: 2,
          budgetLevel: 'mid-range',
          interests: ['culture', 'food'],
        },
      },
    },
    expectedStatus: 'completed',
  },
  {
    name: 'English - Missing destination and dates',
    input: {
      text: 'I want to plan a trip',
      language: 'en',
      mockIntent: {
        intent: 'trip_planning',
        extractedParams: {
          travelers: 1,
          budgetLevel: 'mid-range',
        },
      },
    },
    expectedStatus: 'awaiting_input',
  },
  {
    name: 'Yoruba - Full trip request',
    input: {
      text: 'Mo fẹ́ lọ sí Ìbàdàn fún ọjọ́ mẹ́ta pẹ̀lú ẹ̀yà méjì',
      language: 'yo',
      mockIntent: {
        intent: 'trip_planning',
        extractedParams: {
          destination: 'Ibadan',
          startDate: '2025-06-01',
          endDate: '2025-06-03',
          travelers: 2,
          budgetLevel: 'budget',
        },
      },
    },
    expectedStatus: 'completed',
  },
  {
    name: 'Yoruba - Missing info',
    input: {
      text: 'Mo fẹ́ lọ sí ibi kan',
      language: 'yo',
      mockIntent: {
        intent: 'trip_planning',
        extractedParams: {},
      },
    },
    expectedStatus: 'awaiting_input',
  },
  {
    name: 'Igbo - Full trip request',
    input: {
      text: 'Achọrọ m ịga Enugu nke ọma',
      language: 'ig',
      mockIntent: {
        intent: 'trip_planning',
        extractedParams: {
          destination: 'Enugu',
          startDate: '2025-07-10',
          endDate: '2025-07-15',
          travelers: 4,
          budgetLevel: 'luxury',
        },
      },
    },
    expectedStatus: 'completed',
  },
];

console.log('🧪 Trip Planning Flow Logic Tests\n');
console.log('='.repeat(60));

let passed = 0;
let failed = 0;

for (const test of tests) {
  const result = simulateTripPlanningFlow(
    test.input.text,
    test.input.language,
    test.input.mockIntent,
  );
  const success = result.status === test.expectedStatus;

  if (success) {
    passed++;
    console.log(`\n✅ PASS: ${test.name}`);
  } else {
    failed++;
    console.log(`\n❌ FAIL: ${test.name}`);
  }

  console.log(`   Language: ${test.input.language}`);
  console.log(`   Input: ${test.input.text}`);
  console.log(`   Expected Status: ${test.expectedStatus}`);
  console.log(`   Actual Status: ${result.status}`);
  console.log(`   Response Preview: ${result.text.substring(0, 120)}...`);
}

console.log('\n' + '='.repeat(60));
console.log(`\n📊 Results: ${passed} passed, ${failed} failed out of ${tests.length} tests`);

if (failed === 0) {
  console.log('🎉 All tests passed! The flow logic is working correctly.');
} else {
  console.log('⚠️  Some tests failed. Please review the logic.');
  process.exit(1);
}
