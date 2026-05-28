// 음성/영상 녹화 타입
export type RecordingType = 'audio' | 'video' | null;
export type PresentationType = 'interview' | 'presentation';

// 평가 영역별 점수
export interface EvaluationScores {
  contentComposition: number; // 0-5점
  expressionDelivery: number; // 0-10점
  audienceInteraction: number; // 0-5점
}

// 총 평가
export interface EvaluationResult extends EvaluationScores {
  totalScore: number; // 0-20점
  timestamp: string;
  recordingType: RecordingType;
  presentationType: PresentationType;
  feedback?: string;
}

// 저장된 녹화 파일
export interface RecordingFile {
  id: string;
  type: RecordingType;
  presentationType: PresentationType;
  blob: Blob;
  duration: number; // 초 단위
  createdAt: string;
  evaluation?: EvaluationResult;
}

// API 요청/응답
export interface ChatRequest {
  message: string;
  presentationType: PresentationType;
  context?: string;
}

export interface ChatResponse {
  reply: string;
  suggestions?: string[];
  evaluationGuidance?: string;
}

// 진행 상태
export interface AppState {
  currentStep: 'initial' | 'selectType' | 'selectRecording' | 'recording' | 'review' | 'evaluation';
  presentationType: PresentationType | null;
  recordingType: RecordingType;
  currentRecording: RecordingFile | null;
  evaluations: EvaluationResult[];
}
