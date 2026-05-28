import type { VercelRequest, VercelResponse } from '@vercel/node';

interface ChatRequestBody {
  message: string;
  presentationType: 'interview' | 'presentation';
  context?: string;
}

const SYSTEM_PROMPTS = {
  interview: `당신은 면접 준비를 돕는 전문 코치입니다. 사용자의 면접 답변을 분석하고 개선 방향을 제시해주세요.
  
평가 기준:
1. 내용 구성(5점): 주제에 맞는 내용 선정, 논리적 조직, 핵심 메시지 제시, 일관성
2. 표현 및 전달(10점): 발음의 명확성, 어휘와 문장 사용, 음성 크기/억양/강세/속도, 표정/시선/자세, 자신감
3. 청중과 상호작용(5점): 청중 주의 유도, 청중 반응 수용, 소통성, 반응 조절

사용자의 녹음을 이미 들었다고 가정하고, 긍정적이고 건설적인 피드백을 한국어로 제공하세요.`,
  
  presentation: `당신은 발표 스킬을 향상시키는 전문 코치입니다. 사용자의 발표를 분석하고 개선 방향을 제시해주세요.

평가 기준:
1. 내용 구성(5점): 주제에 맞는 내용 선정, 논리적 조직, 핵심 메시지 제시, 일관성
2. 표현 및 전달(10점): 발음의 명확성, 어휘와 문장 사용, 음성 크기/억양/강세/속도, 표정/시선/자세, 자신감
3. 청중과 상호작용(5점): 청중 주의 유도, 청중 반응 수용, 소통성, 반응 조절

사용자의 발표를 이미 봤다고 가정하고, 긍정적이고 건설적인 피드백을 한국어로 제공하세요.`,
};

export default async function handler(
  req: VercelRequest,
  res: VercelResponse
) {
  // CORS 설정
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { message, presentationType, context } = req.body as ChatRequestBody;

    if (!message || !presentationType) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      console.error('OPENAI_API_KEY is not set');
      return res.status(500).json({ error: 'API key not configured' });
    }

    const systemPrompt = SYSTEM_PROMPTS[presentationType];

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-3.5-turbo',
        messages: [
          {
            role: 'system',
            content: systemPrompt,
          },
          {
            role: 'user',
            content: context ? `${context}\n\n${message}` : message,
          },
        ],
        temperature: 0.7,
        max_tokens: 1000,
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      console.error('OpenAI API error:', error);
      return res.status(response.status).json({
        error: error.error?.message || 'OpenAI API error',
      });
    }

    const data = await response.json();
    const reply = data.choices[0]?.message?.content || '';

    return res.status(200).json({
      reply,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Chat API error:', error);
    return res.status(500).json({
      error: error instanceof Error ? error.message : 'Internal server error',
    });
  }
}
