/**
 * Voice input for the assistant: one utterance, turned into text, in Egyptian Arabic.
 *
 * This goes through the phone's own speech recogniser (Android SpeechRecognizer with
 * ar-EG), so there is no paid service and nothing leaves the device beyond what the
 * phone's own recogniser already does. Every failure comes back as a named code so the
 * sheet can say what happened in Arabic and leave the keyboard usable.
 */
import { Capacitor, registerPlugin } from '@capacitor/core';

interface ClassySpeechPlugin {
  isAvailable(): Promise<{ available: boolean }>;
  listen(): Promise<{ text: string }>;
  stop(): Promise<void>;
}

const ClassySpeech = registerPlugin<ClassySpeechPlugin>('ClassySpeech');

export type SpeechFailure = 'unavailable' | 'denied' | 'no-speech' | 'network' | 'busy' | 'failed';

export class SpeechError extends Error {
  code: SpeechFailure;
  constructor(code: SpeechFailure) {
    super(code);
    this.code = code;
    this.name = 'SpeechError';
  }
}

export const SPEECH_ERROR_AR: Record<SpeechFailure, string> = {
  unavailable: 'التحويل من صوت لنص مش متاح على الموبايل ده. اكتب عادي.',
  denied: 'محتاج إذن الميكروفون عشان أسمعك. تقدر تفتحه من إعدادات التطبيق، أو تكتب عادي.',
  'no-speech': 'مسمعتش حاجة. جرّب تاني وقرّب من الميكروفون.',
  network: 'التحويل من صوت لنص محتاج إنترنت. اكتب عادي أو جرّب لما النت يرجع.',
  busy: 'المايك مشغول. اقفل المكالمة أو أي تطبيق تاني بيستخدم المايك وجرّب تاني.',
  failed: 'مقدرتش أسمعك. جرّب تاني أو اكتب عادي.',
};

function mapNativeError(raw: unknown): SpeechFailure {
  const message = String((raw as { message?: string })?.message || raw || '');
  if (/PERMISSION_DENIED|permission/i.test(message)) return 'denied';
  if (/UNAVAILABLE/i.test(message)) return 'unavailable';
  if (/NO_MATCH|SPEECH_TIMEOUT/i.test(message)) return 'no-speech';
  if (/NETWORK/i.test(message)) return 'network';
  if (/BUSY|INSUFFICIENT_PERMISSIONS_RECOGNIZER/i.test(message)) return 'busy';
  return 'failed';
}

export function canUseVoiceInput(): boolean {
  return Capacitor.isNativePlatform();
}

export async function listenForArabicSpeech(): Promise<string> {
  if (!Capacitor.isNativePlatform()) {
    throw new SpeechError('unavailable');
  }
  try {
    const availability = await ClassySpeech.isAvailable();
    if (!availability?.available) throw new SpeechError('unavailable');
  } catch (err) {
    if (err instanceof SpeechError) throw err;
    throw new SpeechError('unavailable');
  }

  try {
    const result = await ClassySpeech.listen();
    const text = String(result?.text || '').trim();
    if (!text) throw new SpeechError('no-speech');
    return text;
  } catch (err) {
    if (err instanceof SpeechError) throw err;
    throw new SpeechError(mapNativeError(err));
  }
}

export async function stopListening(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await ClassySpeech.stop();
  } catch {
    /* stopping a recogniser that already stopped is not an error worth showing */
  }
}
