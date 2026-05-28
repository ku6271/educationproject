import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
  FiMic,
  FiVideo,
  FiDownload,
  FiChevronLeft,
  FiTrendingUp,
} from 'react-icons/fi';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import type {
  RecordingType,
  PresentationType,
  EvaluationScores,
} from '../types';
import { sendChatMessage } from '../api/chat';
import './Chatbot.css';

type Step = 'initial' | 'selectRecording' | 'recording' | 'review' | 'evaluation';

interface StoredEvaluation {
  id: string;
  date: string;
  presentationType: PresentationType;
  recordingType: RecordingType;
  scores: EvaluationScores;
  totalScore: number;
  feedback?: string;
}

const STORAGE_KEY = 'chatbot_evaluations';

const Chatbot: React.FC = () => {
  const [step, setStep] = useState<Step>('initial');
  const [presentationType, setPresentationType] = useState<PresentationType | null>(null);
  const [recordingType, setRecordingType] = useState<RecordingType>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordingTime, setRecordingTime] = useState(0);
  const [evaluationScores, setEvaluationScores] = useState<EvaluationScores>({
    contentComposition: 0,
    expressionDelivery: 0,
    audienceInteraction: 0,
  });
  const [feedback, setFeedback] = useState('');
  const [isLoadingFeedback, setIsLoadingFeedback] = useState(false);
  const [evaluations, setEvaluations] = useState<StoredEvaluation[]>([]);
  const [showEvaluationHistory, setShowEvaluationHistory] = useState(false);
  const [showChart, setShowChart] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const timerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // localStorage에서 평가 데이터 로드
  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          setEvaluations(parsed);
        }
      }
    } catch (error) {
      console.error('Failed to load evaluations from storage:', error);
    }
  }, []);

  // 평가 데이터를 localStorage에 저장
  const saveEvaluationsToStorage = (data: StoredEvaluation[]) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (error) {
      console.error('Failed to save evaluations to storage:', error);
    }
  };

  const startRecording = useCallback(async () => {
    try {
      let stream: MediaStream;

      if (recordingType === 'audio') {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } else {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 1280, height: 720 },
          audio: true,
        });
      }

      mediaStreamRef.current = stream;
      const mediaRecorder = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];

      mediaRecorder.ondataavailable = (e) => {
        chunks.push(e.data);
      };

      mediaRecorder.onstop = () => {
        const blob = new Blob(chunks, {
          type: recordingType === 'audio' ? 'audio/webm' : 'video/webm',
        });
        setRecordedBlob(blob);
      };

      mediaRecorderRef.current = mediaRecorder;
      mediaRecorder.start();
      setIsRecording(true);
      setRecordingTime(0);

      timerIntervalRef.current = setInterval(() => {
        setRecordingTime((prev) => prev + 1);
      }, 1000);
    } catch (error) {
      console.error('Recording error:', error);
      alert('녹화 권한이 필요합니다.');
    }
  }, [recordingType]);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);

      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
      }

      mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    }
  }, [isRecording]);

  const formatTime = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${hours.toString().padStart(2, '0')}:${minutes
      .toString()
      .padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleEvaluationChange = (field: keyof EvaluationScores, value: number) => {
    const newScores = { ...evaluationScores, [field]: value };
    setEvaluationScores(newScores);
  };

  const getTotalScore = () => {
    return (
      evaluationScores.contentComposition +
      evaluationScores.expressionDelivery +
      evaluationScores.audienceInteraction
    );
  };

  const handleGetFeedback = async () => {
    if (!recordedBlob || !presentationType) return;

    setIsLoadingFeedback(true);
    try {
      const message = `
제 ${presentationType === 'interview' ? '면접' : '발표'}를 평가해주세요.

제 자체 평가:
- 내용 구성: ${evaluationScores.contentComposition}/5점
- 표현 및 전달: ${evaluationScores.expressionDelivery}/10점
- 청중과 상호작용: ${evaluationScores.audienceInteraction}/5점

이 평가들을 바탕으로 더 자세한 피드백을 주실 수 있을까요?`;

      const response = await sendChatMessage(message, presentationType);
      setFeedback(response.reply);
    } catch (error) {
      console.error('Feedback error:', error);
      setFeedback('피드백을 불러올 수 없습니다. 다시 시도해주세요.');
    } finally {
      setIsLoadingFeedback(false);
    }
  };

  const handleSaveEvaluation = () => {
    if (!presentationType) return;

    const newEvaluation: StoredEvaluation = {
      id: Date.now().toString(),
      date: new Date().toLocaleDateString('ko-KR', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }),
      presentationType,
      recordingType,
      scores: evaluationScores,
      totalScore: getTotalScore(),
      feedback,
    };

    const updatedEvaluations = [newEvaluation, ...evaluations];
    setEvaluations(updatedEvaluations);
    saveEvaluationsToStorage(updatedEvaluations);
    resetRecording();
  };

  const resetRecording = () => {
    setRecordedBlob(null);
    setRecordingTime(0);
    setEvaluationScores({
      contentComposition: 0,
      expressionDelivery: 0,
      audienceInteraction: 0,
    });
    setFeedback('');
    setStep('selectRecording');
  };

  const downloadRecording = () => {
    if (!recordedBlob) return;

    const url = URL.createObjectURL(recordedBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `recording-${Date.now()}.${recordingType === 'audio' ? 'webm' : 'mp4'}`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const renderInitialScreen = () => (
    <div className="screen initial-screen">
      <div className="welcome-section">
        <h1>셀프 말하기 연습</h1>
        <p>면접이나 발표를 준비하며 자신의 말하기 능력을 향상시키세요.</p>
      </div>

      <div className="info-section">
        <h2>프로세스 안내</h2>
        <div className="process-steps">
          <div className="step">
            <div className="step-number">1</div>
            <div className="step-content">
              <h3>녹화</h3>
              <p>음성 또는 영상으로 자신의 답변을 녹화합니다</p>
            </div>
          </div>
          <div className="step">
            <div className="step-number">2</div>
            <div className="step-content">
              <h3>보기</h3>
              <p>녹화한 파일을 재생하여 확인합니다</p>
            </div>
          </div>
          <div className="step">
            <div className="step-number">3</div>
            <div className="step-content">
              <h3>셀프 평가</h3>
              <p>평가 기준에 따라 스스로 점수를 매깁니다</p>
            </div>
          </div>
        </div>
      </div>

      <div className="credibility-section">
        <h2>평가 기준의 공신력</h2>
        <p>
          본 앱은 학생들의 말하기 능력 평가를 위해 타당성과 신뢰도를 검증한 절충적 평가방법을 활용합니다.
          <br />
          <br />
          박창균(2018)과 박창균과 이정우(2019)의 연구에 기반한 절충적 평가는 말하기 능력을 구성하는 주요 내용을 영역별로 평가하고 각각의 점수를 합산하는 방식으로, 
          '내용 구성', '표현 및 전달', '청중과 상호작용' 3개 요인으로 구성됩니다.
        </p>
      </div>

      <div className="button-group">
        <button
          className="btn btn-primary"
          onClick={() => {
            setPresentationType('interview');
            setStep('selectRecording');
          }}
        >
          면접 연습 시작
        </button>
        <button
          className="btn btn-secondary"
          onClick={() => {
            setPresentationType('presentation');
            setStep('selectRecording');
          }}
        >
          발표 연습 시작
        </button>
      </div>

      {evaluations.length > 0 && (
        <div className="button-group">
          <button
            className="btn btn-outline"
            onClick={() => setShowEvaluationHistory(true)}
          >
            평가 이력 보기 ({evaluations.length})
          </button>
          <button
            className="btn btn-outline"
            onClick={() => setShowChart(true)}
            title="평가 추이를 그래프로 봅니다"
          >
            <FiTrendingUp /> 추이 분석
          </button>
        </div>
      )}
    </div>
  );

  const renderSelectRecording = () => (
    <div className="screen select-recording-screen">
      <div className="screen-header">
        <button className="btn-icon" onClick={() => setStep('initial')}>
          <FiChevronLeft />
        </button>
        <h2>녹화 방식 선택</h2>
      </div>

      <div className="selection-options">
        <div
          className={`option-card ${recordingType === 'audio' ? 'active' : ''}`}
          onClick={() => setRecordingType('audio')}
        >
          <FiMic className="icon" />
          <h3>음성 녹화</h3>
          <p>자신의 목소리를 녹음합니다</p>
        </div>

        <div
          className={`option-card ${recordingType === 'video' ? 'active' : ''}`}
          onClick={() => setRecordingType('video')}
        >
          <FiVideo className="icon" />
          <h3>영상 녹화</h3>
          <p>표정과 제스처까지 녹화합니다</p>
        </div>
      </div>

      {recordingType && (
        <button
          className="btn btn-primary"
          onClick={() => setStep('recording')}
        >
          녹화 시작
        </button>
      )}
    </div>
  );

  const renderRecordingScreen = () => (
    <div className="screen recording-screen">
      <div className="screen-header">
        <button className="btn-icon" onClick={() => setStep('selectRecording')}>
          <FiChevronLeft />
        </button>
        <h2>{recordingType === 'audio' ? '음성 녹화 중' : '영상 녹화 중'}</h2>
      </div>

      <div className="recording-preview">
        {recordingType === 'video' && (
          <video
            className="preview-video"
            style={{
              backgroundColor: '#000',
              display: isRecording ? 'block' : 'none',
            }}
          />
        )}
        {!isRecording && recordedBlob && (
          <div className="recorded-preview">
            <p>녹화 완료</p>
          </div>
        )}
        {isRecording && (
          <div className="recording-indicator">
            <div className="pulse" />
            <span>녹화 중...</span>
          </div>
        )}
      </div>

      <div className="recording-time">{formatTime(recordingTime)}</div>

      <div className="button-group">
        {!isRecording && !recordedBlob && (
          <button className="btn btn-primary" onClick={startRecording}>
            녹화 시작
          </button>
        )}

        {isRecording && (
          <button className="btn btn-danger" onClick={stopRecording}>
            정지
          </button>
        )}

        {recordedBlob && (
          <>
            <button className="btn btn-primary" onClick={() => setStep('review')}>
              다음: 재생
            </button>
            <button className="btn btn-secondary" onClick={resetRecording}>
              다시 녹화
            </button>
          </>
        )}
      </div>
    </div>
  );

  const renderReviewScreen = () => (
    <div className="screen review-screen">
      <div className="screen-header">
        <button className="btn-icon" onClick={() => setStep('recording')}>
          <FiChevronLeft />
        </button>
        <h2>재생</h2>
      </div>

      <div className="media-player">
        {recordingType === 'audio' && recordedBlob && (
          <audio controls className="audio-player">
            <source src={URL.createObjectURL(recordedBlob)} />
          </audio>
        )}

        {recordingType === 'video' && recordedBlob && (
          <video controls className="video-player">
            <source src={URL.createObjectURL(recordedBlob)} />
          </video>
        )}
      </div>

      <div className="button-group">
        <button className="btn btn-primary" onClick={() => setStep('evaluation')}>
          다음: 셀프 평가
        </button>
        <button
          className="btn btn-outline"
          onClick={downloadRecording}
          title="녹화 파일 다운로드"
        >
          <FiDownload /> 다운로드
        </button>
      </div>
    </div>
  );

  const renderEvaluationScreen = () => (
    <div className="screen evaluation-screen">
      <div className="screen-header">
        <button className="btn-icon" onClick={() => setStep('review')}>
          <FiChevronLeft />
        </button>
        <h2>셀프 평가</h2>
      </div>

      <div className="evaluation-container">
        <div className="media-review">
          {recordingType === 'audio' && recordedBlob && (
            <audio controls className="audio-player" style={{ width: '100%' }}>
              <source src={URL.createObjectURL(recordedBlob)} />
            </audio>
          )}

          {recordingType === 'video' && recordedBlob && (
            <video controls className="video-player" style={{ width: '100%' }}>
              <source src={URL.createObjectURL(recordedBlob)} />
            </video>
          )}
        </div>

        <div className="evaluation-form">
          <div className="evaluation-section">
            <h3>1. 내용 구성 (5점)</h3>
            <p className="description">
              주제에 맞는 내용 선정, 논리적 조직, 핵심 메시지 제시, 일관성
            </p>
            <div className="score-input">
              <input
                type="range"
                min="0"
                max="5"
                value={evaluationScores.contentComposition}
                onChange={(e) =>
                  handleEvaluationChange('contentComposition', parseInt(e.target.value))
                }
              />
              <span className="score-display">
                {evaluationScores.contentComposition}/5
              </span>
            </div>
          </div>

          <div className="evaluation-section">
            <h3>2. 표현 및 전달 (10점)</h3>
            <p className="description">
              발음의 명확성, 어휘와 문장, 음성 크기/억양, 표정/시선, 자신감
            </p>
            <div className="score-input">
              <input
                type="range"
                min="0"
                max="10"
                value={evaluationScores.expressionDelivery}
                onChange={(e) =>
                  handleEvaluationChange('expressionDelivery', parseInt(e.target.value))
                }
              />
              <span className="score-display">
                {evaluationScores.expressionDelivery}/10
              </span>
            </div>
          </div>

          <div className="evaluation-section">
            <h3>3. 청중과 상호작용 (5점)</h3>
            <p className="description">청중 주의 유도, 청중 반응 수용, 소통성</p>
            <div className="score-input">
              <input
                type="range"
                min="0"
                max="5"
                value={evaluationScores.audienceInteraction}
                onChange={(e) =>
                  handleEvaluationChange('audienceInteraction', parseInt(e.target.value))
                }
              />
              <span className="score-display">
                {evaluationScores.audienceInteraction}/5
              </span>
            </div>
          </div>

          <div className="total-score">
            <h3>총점</h3>
            <div className="score-badge">{getTotalScore()}/20</div>
          </div>

          <button
            className="btn btn-primary"
            onClick={handleGetFeedback}
            disabled={isLoadingFeedback}
          >
            {isLoadingFeedback ? '피드백 생성 중...' : 'AI 피드백 받기'}
          </button>

          {feedback && (
            <div className="feedback-section">
              <h3>AI 피드백</h3>
              <div className="feedback-content">{feedback}</div>
            </div>
          )}

          <div className="button-group">
            <button className="btn btn-primary" onClick={handleSaveEvaluation}>
              평가 저장
            </button>
            <button className="btn btn-secondary" onClick={() => setStep('selectRecording')}>
              다른 녹화 시작
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  const renderEvaluationHistory = () => (
    <div className="modal-overlay" onClick={() => setShowEvaluationHistory(false)}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>평가 이력</h2>
          <button
            className="btn-close"
            onClick={() => setShowEvaluationHistory(false)}
          >
            ✕
          </button>
        </div>

        <div className="history-list">
          {evaluations.length === 0 ? (
            <p className="empty-message">저장된 평가가 없습니다.</p>
          ) : (
            evaluations.map((evaluation) => (
              <div key={evaluation.id} className="history-item">
                <div className="item-header">
                  <span className="date">{evaluation.date}</span>
                  <span className="type">
                    {evaluation.presentationType === 'interview' ? '면접' : '발표'}
                  </span>
                  <span className="recording-type">
                    {evaluation.recordingType === 'audio' ? '음성' : '영상'}
                  </span>
                </div>
                <div className="scores">
                  <div className="score-item">
                    <span>내용 구성:</span> {evaluation.scores.contentComposition}/5
                  </div>
                  <div className="score-item">
                    <span>표현 및 전달:</span> {evaluation.scores.expressionDelivery}/10
                  </div>
                  <div className="score-item">
                    <span>청중과 상호작용:</span> {evaluation.scores.audienceInteraction}/5
                  </div>
                </div>
                <div className="total">{evaluation.totalScore}/20</div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );

  const renderChartScreen = () => {
    const chartData = evaluations
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      .map((evaluation, index) => ({
        date: `${index + 1}번째`,
        totalScore: evaluation.totalScore,
        contentComposition: evaluation.scores.contentComposition,
        expressionDelivery: evaluation.scores.expressionDelivery,
        audienceInteraction: evaluation.scores.audienceInteraction,
      }));

    return (
      <div className="modal-overlay" onClick={() => setShowChart(false)}>
        <div
          className="modal-content chart-modal"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="modal-header">
            <h2>평가 추이 분석</h2>
            <button
              className="btn-close"
              onClick={() => setShowChart(false)}
            >
              ✕
            </button>
          </div>

          {chartData.length === 0 ? (
            <p className="empty-message">평가 데이터가 없습니다.</p>
          ) : (
            <div className="chart-container">
              <ResponsiveContainer width="100%" height={400}>
                <LineChart
                  data={chartData}
                  margin={{ top: 5, right: 30, left: 0, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" />
                  <YAxis domain={[0, 20]} />
                  <Tooltip />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="totalScore"
                    stroke="#667eea"
                    name="총점"
                    strokeWidth={2}
                  />
                  <Line
                    type="monotone"
                    dataKey="contentComposition"
                    stroke="#ff6b6b"
                    name="내용 구성"
                    strokeWidth={1}
                    strokeDasharray="5 5"
                  />
                  <Line
                    type="monotone"
                    dataKey="expressionDelivery"
                    stroke="#51cf66"
                    name="표현 및 전달"
                    strokeWidth={1}
                    strokeDasharray="5 5"
                  />
                  <Line
                    type="monotone"
                    dataKey="audienceInteraction"
                    stroke="#ffa500"
                    name="청중과 상호작용"
                    strokeWidth={1}
                    strokeDasharray="5 5"
                  />
                </LineChart>
              </ResponsiveContainer>

              <div className="chart-stats">
                <div className="stat-item">
                  <span>평가 횟수</span>
                  <strong>{evaluations.length}</strong>
                </div>
                <div className="stat-item">
                  <span>평균 총점</span>
                  <strong>
                    {(evaluations.reduce((sum, e) => sum + e.totalScore, 0) /
                      evaluations.length).toFixed(1)}/20
                  </strong>
                </div>
                <div className="stat-item">
                  <span>최고 총점</span>
                  <strong>
                    {Math.max(...evaluations.map((e) => e.totalScore))}/20
                  </strong>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="chatbot">
      {step === 'initial' && renderInitialScreen()}
      {step === 'selectRecording' && renderSelectRecording()}
      {step === 'recording' && renderRecordingScreen()}
      {step === 'review' && renderReviewScreen()}
      {step === 'evaluation' && renderEvaluationScreen()}
      {showEvaluationHistory && renderEvaluationHistory()}
      {showChart && renderChartScreen()}
    </div>
  );
};

export default Chatbot;
