import { SpitchAudioProvider } from './src/audio/spitch-provider.js';

async function testYorubaSTT() {
  const provider = new SpitchAudioProvider();

  // Generate Yoruba audio
  console.log('Generating Yoruba audio...');
  const ttsResult = await provider.synthesize(
    'Bawo ni, ololufe?',
    'yo',
    'femi'
  );
  console.log('Audio generated, length:', ttsResult.audioBase64.length);

  // Now test STT
  console.log('\nTesting Yoruba STT...');
  try {
    const transcript = await provider.transcribe(
      ttsResult.audioBase64,
      ttsResult.mimeType,
      'yo'
    );
    console.log('STT Success! Transcript:', transcript);
  } catch (err: any) {
    console.error('STT Error:', err.message);
    if (err.error) console.error('API Error:', err.error);
  }
}

testYorubaSTT();
