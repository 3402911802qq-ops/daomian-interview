interface VoskResultMessage {
  event: 'result';
  recognizerId: string;
  result: { text: string };
}

interface VoskPartialMessage {
  event: 'partialresult';
  recognizerId: string;
  result: { partial: string };
}

interface VoskErrorMessage {
  event: 'error';
  recognizerId?: string;
  error: string;
}

interface VoskRecognizer {
  on(event: 'result', listener: (message: VoskResultMessage) => void): void;
  on(event: 'partialresult', listener: (message: VoskPartialMessage) => void): void;
  on(event: 'error', listener: (message: VoskErrorMessage) => void): void;
  acceptWaveform(buffer: AudioBuffer): void;
  acceptWaveformFloat(buffer: Float32Array, sampleRate: number): void;
  retrieveFinalResult(): void;
  remove(): void;
}

interface VoskModel {
  KaldiRecognizer: new (sampleRate: number, grammar?: string) => VoskRecognizer;
  terminate(): void;
}

interface Window {
  Vosk?: {
    createModel(modelUrl: string, logLevel?: number): Promise<VoskModel>;
  };
}
