import type { ChatRequest, ChatResponse } from '../types';

const API_URL = import.meta.env.DEV
  ? 'http://localhost:5173/api/chat'
  : '/api/chat';

export async function sendChatMessage(
  message: string,
  presentationType: 'interview' | 'presentation',
  context?: string
): Promise<ChatResponse> {
  try {
    const requestBody: ChatRequest = {
      message,
      presentationType,
      context,
    };

    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'API request failed');
    }

    const data = await response.json();
    return data;
  } catch (error) {
    console.error('Chat API error:', error);
    throw error;
  }
}
